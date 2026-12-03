import { Router, type Request } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { buildXlsx } from "../lib/xlsx";
import { ILR_SECTIONS, SOURCE_DOCUMENT, carryForward, cleanAnswers, progress, totalFtes, validateIlr, worksheetRows, type IlrAnswers } from "../lib/ilrCatalog";
import { canRead, canWrite, visibleCdes } from "./cdeObligations";

/**
 * Institution Level Report preparation, one record per CDE and fiscal year.
 *
 * The ILR is keyed into AMIS by hand; this prepares the answers against the catalog, checks
 * them against the rules in the CDFI Fund guidance, offers what the platform already knows
 * (closed QEIs, sub-CDEs) as suggestions, and exports a worksheet to key from. Access follows
 * CDE obligations.
 */
export const ilrRouter = Router();

const DAY = 86_400_000;

function fiscalPeriod(fiscalYear: number, month: number, day: number) {
  const end = new Date(Date.UTC(fiscalYear, month - 1, day));
  const start = new Date(Date.UTC(fiscalYear - 1, month - 1, day) + DAY);
  return { start, end };
}

/** What the platform's own records say, offered beside the questions. Never written into answers. */
async function suggestions(orgId: string, period: { start: Date; end: Date }) {
  const allocations = await prisma.allocation.findMany({
    where: { allocateeOrganizationId: orgId },
    include: { subCdes: { include: { qeis: true } } },
    orderBy: { round: "asc" },
  });
  const qeisInYear = allocations.flatMap((a) =>
    a.subCdes.flatMap((s) =>
      s.qeis
        .filter((q) => !q.isPlanned && q.qeiDate >= period.start && q.qeiDate <= period.end)
        .map((q) => ({ round: a.round, subCde: s.code, date: q.qeiDate, amount: Number(q.amount), investor: q.investorName, form8874aSentAt: q.form8874aSentAt }))
    )
  );
  // IRS 2: did closed QEIs ever exceed the allocation? Cumulative to the fiscal year end.
  const overAllocation = allocations
    .map((a) => {
      const issued = a.subCdes.flatMap((s) => s.qeis).filter((q) => !q.isPlanned && q.qeiDate <= period.end).reduce((s, q) => s + Number(q.amount), 0);
      return { round: a.round, allocation: Number(a.amount), issued, excess: Math.max(0, issued - Number(a.amount)) };
    });
  const activeSubCdes = allocations.flatMap((a) =>
    a.subCdes.filter((s) => s.status !== "planned" && s.qeis.some((q) => !q.isPlanned && q.qeiDate <= period.end)).map((s) => `${s.code} (${a.round})`)
  );
  return {
    qeisInYear,
    overAllocation,
    activeSubCdes,
    // IRS 1: every QEI received in the year has its Form 8874-A recorded as sent.
    form8874aMissing: qeisInYear.filter((q) => !q.form8874aSentAt).length,
  };
}

ilrRouter.get("/catalog", (_req, res) => {
  res.json({ source: SOURCE_DOCUMENT, sections: ILR_SECTIONS });
});

/** Status of every visible CDE's ILR for a fiscal year (for the AMIS tab and Overview). */
ilrRouter.get("/", async (req, res) => {
  const fiscalYear = Number(req.query.year) || new Date().getFullYear();
  const orgs = await visibleCdes(req);
  const reports = await prisma.ilrReport.findMany({ where: { fiscalYear, organizationId: { in: orgs.map((o) => o.id) } } });
  res.json({
    fiscalYear,
    reports: orgs.map((o) => {
      const r = reports.find((x) => x.organizationId === o.id);
      const answers = (r?.answers ?? {}) as IlrAnswers;
      const issues = r ? validateIlr(answers) : [];
      const period = fiscalPeriod(fiscalYear, o.fiscalYearEndMonth, o.fiscalYearEndDay);
      return {
        organization: { id: o.id, name: o.legalName },
        periodStart: period.start,
        periodEnd: period.end,
        started: !!r,
        progress: progress(answers),
        errors: issues.filter((i) => i.level === "error").length,
        certifiedOn: r?.certifiedOn ?? null,
        updatedAt: r?.updatedAt ?? null,
        canEdit: canWrite(req, o.id),
      };
    }),
  });
});

async function loadFor(req: Request, orgId: string, fiscalYear: number) {
  if (!canRead(req, orgId)) return null;
  const org = await prisma.organization.findFirst({ where: { id: orgId, organizationType: "cde" } });
  if (!org) return null;
  const report = await prisma.ilrReport.findUnique({ where: { organizationId_fiscalYear: { organizationId: orgId, fiscalYear } } });
  return { org, report, period: fiscalPeriod(fiscalYear, org.fiscalYearEndMonth, org.fiscalYearEndDay) };
}

ilrRouter.get("/:orgId/:year", async (req, res) => {
  const fiscalYear = Number(req.params.year);
  const found = await loadFor(req, req.params.orgId, fiscalYear);
  if (!found) return res.status(404).json({ error: "ILR not found" });
  const answers = (found.report?.answers ?? {}) as IlrAnswers;
  const prior = await prisma.ilrReport.findUnique({ where: { organizationId_fiscalYear: { organizationId: found.org.id, fiscalYear: fiscalYear - 1 } } });
  res.json({
    organization: { id: found.org.id, name: found.org.legalName },
    priorYear: prior
      ? { fiscalYear: fiscalYear - 1, certifiedOn: prior.certifiedOn, carryable: carryForward(prior.answers as IlrAnswers, answers).keys.length }
      : null,
    carriedFromYear: found.report?.carriedFromYear ?? null,
    carriedKeys: found.report?.carriedKeys ?? [],
    fiscalYear,
    periodStart: found.period.start,
    periodEnd: found.period.end,
    answers,
    totalFtes: totalFtes(answers),
    issues: validateIlr(answers),
    progress: progress(answers),
    certifiedOn: found.report?.certifiedOn ?? null,
    updatedAt: found.report?.updatedAt ?? null,
    canEdit: canWrite(req, found.org.id),
    suggestions: await suggestions(found.org.id, found.period),
  });
});

const answersSchema = z.object({ answers: z.record(z.unknown()), carriedKeys: z.array(z.string()).optional() });

ilrRouter.put("/:orgId/:year", async (req, res) => {
  const fiscalYear = Number(req.params.year);
  if (!Number.isInteger(fiscalYear) || fiscalYear < 2000 || fiscalYear > 2100) return res.status(400).json({ error: "Invalid fiscal year." });
  const found = await loadFor(req, req.params.orgId, fiscalYear);
  if (!found) return res.status(404).json({ error: "ILR not found" });
  if (!canWrite(req, found.org.id)) return res.status(403).json({ error: "You can't edit this CDE's ILR." });
  const parsed = answersSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Answers must be an object." });
  if (found.report?.certifiedOn) return res.status(409).json({ error: "This ILR is recorded as certified in AMIS. Clear the certified date before changing answers." });

  const answers = cleanAnswers(parsed.data.answers) as Prisma.InputJsonValue;
  // The client sends which carried answers are still unconfirmed; it can only shrink the list.
  const carriedKeys = (found.report?.carriedKeys ?? []).filter((k) => !parsed.data.carriedKeys || parsed.data.carriedKeys.includes(k));
  const saved = await prisma.ilrReport.upsert({
    where: { organizationId_fiscalYear: { organizationId: found.org.id, fiscalYear } },
    create: { organizationId: found.org.id, fiscalYear, answers, updatedById: req.user!.id },
    update: { answers, carriedKeys, updatedById: req.user!.id },
  });
  await recordAuditEvent(req, { objectType: "ilr_report", objectId: saved.id, action: "ilr.saved", afterData: { fiscalYear } });
  const a = saved.answers as IlrAnswers;
  res.json({ ok: true, issues: validateIlr(a), progress: progress(a), totalFtes: totalFtes(a), updatedAt: saved.updatedAt, carriedKeys: saved.carriedKeys });
});

/**
 * Fill this year's empty answers from last year's ILR, for questions about the organization
 * rather than the year (see `carry` in the catalog). Never overwrites an answer; each carried
 * answer stays flagged until someone confirms or changes it.
 */
ilrRouter.post("/:orgId/:year/carry-forward", async (req, res) => {
  const fiscalYear = Number(req.params.year);
  const found = await loadFor(req, req.params.orgId, fiscalYear);
  if (!found) return res.status(404).json({ error: "ILR not found" });
  if (!canWrite(req, found.org.id)) return res.status(403).json({ error: "You can't edit this CDE's ILR." });
  if (found.report?.certifiedOn) return res.status(409).json({ error: "This ILR is recorded as certified in AMIS." });
  const prior = await prisma.ilrReport.findUnique({ where: { organizationId_fiscalYear: { organizationId: found.org.id, fiscalYear: fiscalYear - 1 } } });
  if (!prior) return res.status(404).json({ error: `There's no FY${fiscalYear - 1} ILR for this CDE to carry from.` });

  const { answers, keys } = carryForward(prior.answers as IlrAnswers, (found.report?.answers ?? {}) as IlrAnswers);
  if (keys.length === 0) return res.json({ carried: [] });
  const carriedKeys = [...new Set([...(found.report?.carriedKeys ?? []), ...keys])];
  const saved = await prisma.ilrReport.upsert({
    where: { organizationId_fiscalYear: { organizationId: found.org.id, fiscalYear } },
    create: { organizationId: found.org.id, fiscalYear, answers: answers as Prisma.InputJsonValue, carriedFromYear: fiscalYear - 1, carriedKeys, updatedById: req.user!.id },
    update: { answers: answers as Prisma.InputJsonValue, carriedFromYear: fiscalYear - 1, carriedKeys, updatedById: req.user!.id },
  });
  await recordAuditEvent(req, { objectType: "ilr_report", objectId: saved.id, action: "ilr.carried_forward", afterData: { fiscalYear, fromYear: fiscalYear - 1, keys } });
  res.json({ carried: keys });
});

/** Record (or clear) that the ILR was certified and submitted in AMIS. Refused while errors remain. */
ilrRouter.put("/:orgId/:year/certified", async (req, res) => {
  const fiscalYear = Number(req.params.year);
  const found = await loadFor(req, req.params.orgId, fiscalYear);
  if (!found || !found.report) return res.status(404).json({ error: "Save the ILR before recording certification." });
  if (!canWrite(req, found.org.id)) return res.status(403).json({ error: "You can't edit this CDE's ILR." });
  const body = z.object({ certifiedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "certifiedOn must be a date or null." });
  if (body.data.certifiedOn) {
    const errors = validateIlr(found.report.answers as IlrAnswers).filter((i) => i.level === "error");
    if (errors.length) return res.status(422).json({ error: `${errors.length} ${errors.length === 1 ? "error remains" : "errors remain"}. Clear them first.`, blockers: errors.slice(0, 10).map((e) => e.message) });
    if (new Date(body.data.certifiedOn) < found.period.end) return res.status(400).json({ error: "The certified date can't be before the fiscal year ends." });
  }
  await prisma.ilrReport.update({
    where: { id: found.report.id },
    data: { certifiedOn: body.data.certifiedOn ? new Date(body.data.certifiedOn) : null, certifiedById: body.data.certifiedOn ? req.user!.id : null },
  });
  await recordAuditEvent(req, { objectType: "ilr_report", objectId: found.report.id, action: body.data.certifiedOn ? "ilr.certified_recorded" : "ilr.certified_cleared", afterData: { fiscalYear } });
  res.json({ ok: true });
});

/** The keying worksheet: every question with its answer, plus one sheet per table. */
ilrRouter.get("/:orgId/:year/worksheet.xlsx", async (req, res) => {
  const fiscalYear = Number(req.params.year);
  const found = await loadFor(req, req.params.orgId, fiscalYear);
  if (!found || !found.report) return res.status(404).json({ error: "Nothing saved for this ILR yet." });
  const { answers, tables } = worksheetRows(found.report.answers as IlrAnswers);
  const issues = validateIlr(found.report.answers as IlrAnswers);
  const about: (string | number | null)[][] = [
    ["Institution Level Report worksheet"],
    ["Organization", found.org.legalName],
    ["Fiscal year", fiscalYear],
    ["Period", `${found.period.start.toISOString().slice(0, 10)} to ${found.period.end.toISOString().slice(0, 10)}`],
    ["Open errors", issues.filter((i) => i.level === "error").length],
    ["Purpose", "Key these answers into the ILR in AMIS. AMIS has no ILR upload; this is not a submission file."],
    ["Question source", SOURCE_DOCUMENT],
  ];
  const buf = buildXlsx([{ name: "About", rows: about }, { name: "Answers", rows: answers }, ...tables]);
  await recordAuditEvent(req, { objectType: "ilr_report", objectId: found.report.id, action: "ilr.worksheet_exported", afterData: { fiscalYear } });
  const safe = found.org.legalName.replace(/[^A-Za-z0-9]+/g, "_").slice(0, 40);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="ILR_${safe}_FY${fiscalYear}.xlsx"`);
  res.send(buf);
});
