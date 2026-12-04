import { Router, type Request, type Response } from "express";
import { CLOSEOUT_COMMENTS, CLOSEOUT_STATUS } from "../lib/qalicbQuestions";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { canRead, canWrite, visibleCdes } from "./cdeObligations";
import {
  GUIDE,
  LIMITS,
  OPTIONS,
  compliancePeriodEnd,
  fiscalYearOf,
  projectProblems,
  qeiDetailProblems,
  questionsFor,
  transactionProblems,
  type TransactionAnswers,
} from "../lib/qeiCloseout";

/**
 * QEI Closeout Reports: one per closed QEI, prepared here and certified in AMIS.
 *
 * QEI → Sub-CDE → its CDE participation → that participation's QLICIs (the transactions) and
 * their deals (the projects). Each note's questions follow its Loan Status and Purpose in the
 * most recent TLR the platform holds, as AMIS pre-fills them from the last certified TLR.
 * Access follows the allocatee CDE, as for CDE obligations.
 */
export const qeiCloseoutsRouter = Router();

const num = (d: unknown) => (d === null || d === undefined ? null : Number(d));

/** Latest TLR Loan Status and Purpose per QLICI. */
async function tlrStatusFor(qliciIds: string[]) {
  const rows = await prisma.structuredValue.findMany({
    where: { qliciId: { in: qliciIds }, fieldDefinition: { fieldCode: { in: ["tlr_note.loan_status", "tlr_note.purpose"] } } },
    select: { qliciId: true, valueText: true, isDemo: true, reportingPeriodEnd: true, fieldDefinition: { select: { fieldCode: true } } },
    orderBy: { reportingPeriodEnd: "desc" },
  });
  const out = new Map<string, { loanStatus: string | null; purpose: string | null; tlrYear: number | null; tlrDemo: boolean }>();
  for (const id of qliciIds) out.set(id, { loanStatus: null, purpose: null, tlrYear: null, tlrDemo: false });
  for (const r of rows) {
    const o = out.get(r.qliciId!)!;
    const year = r.reportingPeriodEnd ? r.reportingPeriodEnd.getUTCFullYear() : null;
    if (r.fieldDefinition.fieldCode === "tlr_note.loan_status" && o.loanStatus === null && r.valueText) {
      o.loanStatus = r.valueText;
      o.tlrYear = year;
      o.tlrDemo ||= r.isDemo;
    }
    if (r.fieldDefinition.fieldCode === "tlr_note.purpose" && o.purpose === null && r.valueText) {
      o.purpose = r.valueText;
      o.tlrDemo ||= r.isDemo;
    }
  }
  return out;
}

const QEI_INCLUDE = {
  subCde: { include: { allocation: { include: { allocateeOrganization: true } } } },
  closeout: { include: { projects: true, transactions: true } },
} as const;

async function loadQei(qeiId: string) {
  return prisma.qei.findUnique({ where: { id: qeiId }, include: QEI_INCLUDE });
}
type LoadedQei = NonNullable<Awaited<ReturnType<typeof loadQei>>>;

/** The full closeout for one QEI: QEI detail, projects, transactions, and what's outstanding. */
async function buildCloseout(q: LoadedQei, now = new Date()) {
  const org = q.subCde.allocation.allocateeOrganization;
  const qeiAmount = Number(q.amount);
  const periodEnd = compliancePeriodEnd(q.qeiDate);
  const fiscalYear = fiscalYearOf(periodEnd, org.fiscalYearEndMonth, org.fiscalYearEndDay);
  const c = q.closeout;

  const notes = q.subCde.cdeParticipationId
    ? await prisma.qlici.findMany({
        where: { cdeParticipationId: q.subCde.cdeParticipationId },
        include: { deal: { select: { id: true, dealCode: true, projectName: true } } },
        orderBy: { qliciCode: "asc" },
      })
    : [];
  const tlr = await tlrStatusFor(notes.map((n) => n.id));

  const detail = {
    loanLossReserves: num(c?.loanLossReserves),
    llrUsage: c?.llrUsage ?? null,
    llrUsageOther: c?.llrUsageOther ?? null,
  };
  const deals = [...new Map(notes.map((n) => [n.deal.id, n.deal])).values()];
  const projects = deals.map((d) => {
    const p = c?.projects.find((x) => x.dealId === d.id);
    const description = p?.businessDescriptionExpanded ?? null;
    return { dealId: d.id, dealCode: d.dealCode, projectName: d.projectName, businessDescriptionExpanded: description, problems: projectProblems(description) };
  });
  // The QALICB's own answer to the status question, from its questions page (latest year).
  const facts = await prisma.qalicbFact.findMany({
    where: { scope: q.id, fieldCode: { in: [CLOSEOUT_STATUS, CLOSEOUT_COMMENTS] } },
    orderBy: { year: "desc" },
    include: { answeredBy: { select: { firstName: true, lastName: true, email: true } } },
  });
  const qalicbAnswerFor = (dealId: string) => {
    const status = facts.find((f) => f.dealId === dealId && f.fieldCode === CLOSEOUT_STATUS);
    if (!status) return null;
    const comments = facts.find((f) => f.dealId === dealId && f.fieldCode === CLOSEOUT_COMMENTS && f.year === status.year);
    const by = status.answeredBy;
    return {
      qalicbStatus: String(status.value),
      qalicbStatusComments: comments ? String(comments.value) : null,
      answeredBy: by ? [by.firstName, by.lastName].filter(Boolean).join(" ") || by.email : null,
      answeredAt: status.updatedAt,
    };
  };
  const transactions = notes.map((n) => {
    const t = c?.transactions.find((x) => x.qliciId === n.id);
    const answers: TransactionAnswers = {
      performance: t?.performance ?? null,
      refinancedOrSold: t?.refinancedOrSold ?? null,
      refinanceSource: t?.refinanceSource ?? null,
      refinanceSourceOther: t?.refinanceSourceOther ?? null,
      convertedToEquity: t?.convertedToEquity ?? null,
      chargeOffReason: t?.chargeOffReason ?? null,
      packageIntendedResidual: t?.packageIntendedResidual ?? null,
      noteStructuredResidual: t?.noteStructuredResidual ?? null,
      valueAcquiredByQalicb: num(t?.valueAcquiredByQalicb),
      qalicbStatus: t?.qalicbStatus ?? null,
      qalicbStatusComments: t?.qalicbStatusComments ?? null,
    };
    const s = tlr.get(n.id)!;
    return {
      qliciId: n.id,
      qliciCode: n.qliciCode,
      dealId: n.deal.id,
      dealCode: n.deal.dealCode,
      loanStatus: s.loanStatus,
      purpose: s.purpose,
      tlrDemo: s.tlrDemo,
      tlrYear: s.tlrYear,
      qalicbAnswer: qalicbAnswerFor(n.deal.id),
      answers,
      questions: questionsFor(s.loanStatus, s.purpose, answers),
      problems: transactionProblems(s.loanStatus, s.purpose, answers, qeiAmount),
    };
  });
  const detailProblems = qeiDetailProblems(detail, qeiAmount);
  const errors =
    detailProblems.filter((p) => p.level === "error").length +
    projects.reduce((n, p) => n + p.problems.filter((x) => x.level === "error").length, 0) +
    transactions.reduce((n, t) => n + t.problems.filter((x) => x.level === "error").length, 0);
  const noTransactions = transactions.length === 0;

  let status: "not_due" | "waived" | "not_started" | "in_progress" | "ready" | "certified";
  if (c?.certifiedInAmisAt) status = "certified";
  else if (fiscalYear < 2017) status = "waived"; // FY2015–16 waived; AMIS starts at FY2017 (p.4)
  else if (periodEnd.getTime() > now.getTime()) status = "not_due"; // answers can still be prepared
  else if (!c) status = "not_started";
  else status = errors === 0 && !noTransactions ? "ready" : "in_progress";

  return {
    qeiId: q.id,
    organizationId: org.id,
    organizationName: org.legalName,
    allocationRound: q.subCde.allocation.round,
    subCdeCode: q.subCde.code,
    subCdeName: q.subCde.legalName,
    qeiDate: q.qeiDate,
    qeiAmount,
    investorName: q.investorName ?? q.subCde.investorName,
    periodEnd,
    fiscalYear,
    status,
    errors,
    noTransactions,
    certifiedInAmisAt: c?.certifiedInAmisAt ?? null,
    detail: { ...detail, problems: detailProblems },
    projects,
    transactions,
  };
}

/** Every closed QEI of the CDEs the user can see, with its closeout status. ?dealId= keeps the QEIs funding that deal. */
qeiCloseoutsRouter.get("/", async (req, res) => {
  const orgs = await visibleCdes(req);
  const qeis = await prisma.qei.findMany({
    where: { isPlanned: false, subCde: { allocation: { allocateeOrganizationId: { in: orgs.map((o) => o.id) } } } },
    include: QEI_INCLUDE,
    orderBy: { qeiDate: "asc" },
  });
  const dealId = typeof req.query.dealId === "string" ? req.query.dealId : null;
  const closeouts = [];
  for (const q of qeis) {
    const { detail, projects, transactions, ...summary } = await buildCloseout(q);
    if (dealId && !projects.some((p) => p.dealId === dealId)) continue;
    closeouts.push({ ...summary, projects: projects.length, transactions: transactions.length, canEdit: canWrite(req, summary.organizationId) });
  }
  res.json({ guide: GUIDE, closeouts });
});

async function qeiFor(req: Request, res: Response, write: boolean) {
  const q = await loadQei(req.params.qeiId);
  const orgId = q?.subCde.allocation.allocateeOrganizationId;
  if (!q || !orgId || !canRead(req, orgId)) {
    res.status(404).json({ error: "QEI not found" });
    return null;
  }
  if (write && !canWrite(req, orgId)) {
    res.status(403).json({ error: "You can't edit this CDE's closeout reports" });
    return null;
  }
  if (write && q.closeout?.certifiedInAmisAt) {
    res.status(409).json({ error: "This closeout was certified in AMIS and can't be changed (p.13)" });
    return null;
  }
  return q;
}

qeiCloseoutsRouter.get("/:qeiId", async (req, res) => {
  const q = await qeiFor(req, res, false);
  if (!q) return;
  res.json({ guide: GUIDE, options: OPTIONS, limits: LIMITS, closeout: await buildCloseout(q), canEdit: canWrite(req, q.subCde.allocation.allocateeOrganizationId) });
});

const ensureCloseout = (qeiId: string) => prisma.qeiCloseout.upsert({ where: { qeiId }, create: { qeiId }, update: {} });
const choice = (o: Record<string, string>) => z.enum(Object.keys(o) as [string, ...string[]]).nullable().optional();
const text = (max?: number) => (max ? z.string().max(max) : z.string().max(5000)).nullable().optional();

const detailSchema = z.object({
  loanLossReserves: z.number().nonnegative().nullable().optional(),
  llrUsage: choice(OPTIONS.LLR_USAGE),
  llrUsageOther: text(),
});

qeiCloseoutsRouter.put("/:qeiId", async (req, res) => {
  const q = await qeiFor(req, res, true);
  if (!q) return;
  const parsed = detailSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid closeout" });
  const c = await ensureCloseout(q.id);
  const d = parsed.data;
  await prisma.qeiCloseout.update({
    where: { id: c.id },
    data: {
      ...(d.loanLossReserves !== undefined && { loanLossReserves: d.loanLossReserves }),
      ...(d.llrUsage !== undefined && { llrUsage: d.llrUsage }),
      ...(d.llrUsageOther !== undefined && { llrUsageOther: d.llrUsageOther?.trim() || null }),
    },
  });
  await recordAuditEvent(req, { objectType: "qei_closeout", objectId: c.id, action: "qei_closeout.detail_saved", afterData: d });
  res.json({ closeout: await buildCloseout((await loadQei(q.id))!) });
});

qeiCloseoutsRouter.put("/:qeiId/projects/:dealId", async (req, res) => {
  const q = await qeiFor(req, res, true);
  if (!q) return;
  const parsed = z.object({ businessDescriptionExpanded: text(LIMITS.businessDescriptionExpanded) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: `Business Description Expanded must be ${LIMITS.businessDescriptionExpanded} characters or less` });
  const linked = q.subCde.cdeParticipationId && (await prisma.qlici.count({ where: { cdeParticipationId: q.subCde.cdeParticipationId, dealId: req.params.dealId } }));
  if (!linked) return res.status(404).json({ error: "That project isn't financed by this QEI's Sub-CDE" });
  const c = await ensureCloseout(q.id);
  const value = parsed.data.businessDescriptionExpanded?.trim() || null;
  await prisma.qeiCloseoutProject.upsert({
    where: { closeoutId_dealId: { closeoutId: c.id, dealId: req.params.dealId } },
    create: { closeoutId: c.id, dealId: req.params.dealId, businessDescriptionExpanded: value },
    update: { businessDescriptionExpanded: value },
  });
  await recordAuditEvent(req, { dealId: req.params.dealId, objectType: "qei_closeout", objectId: c.id, action: "qei_closeout.project_saved" });
  res.json({ closeout: await buildCloseout((await loadQei(q.id))!) });
});

const transactionSchema = z.object({
  performance: choice(OPTIONS.PERFORMANCE),
  refinancedOrSold: choice(OPTIONS.REFINANCED_OR_SOLD),
  refinanceSource: choice(OPTIONS.REFINANCE_SOURCE),
  refinanceSourceOther: text(LIMITS.refinanceSourceOther),
  convertedToEquity: z.boolean().nullable().optional(),
  chargeOffReason: text(),
  packageIntendedResidual: z.boolean().nullable().optional(),
  noteStructuredResidual: z.boolean().nullable().optional(),
  valueAcquiredByQalicb: z.number().nonnegative().nullable().optional(),
  qalicbStatus: choice({ ...OPTIONS.QALICB_STATUS_RE, ...OPTIONS.QALICB_STATUS_BUSINESS }),
  qalicbStatusComments: text(),
});

qeiCloseoutsRouter.put("/:qeiId/transactions/:qliciId", async (req, res) => {
  const q = await qeiFor(req, res, true);
  if (!q) return;
  const parsed = transactionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid answers" });
  const note = await prisma.qlici.findUnique({ where: { id: req.params.qliciId } });
  if (!note || !q.subCde.cdeParticipationId || note.cdeParticipationId !== q.subCde.cdeParticipationId) {
    return res.status(404).json({ error: "That note isn't financed by this QEI's Sub-CDE" });
  }
  const c = await ensureCloseout(q.id);
  const data = Object.fromEntries(
    Object.entries(parsed.data)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v])
  );
  await prisma.qeiCloseoutTransaction.upsert({
    where: { closeoutId_qliciId: { closeoutId: c.id, qliciId: note.id } },
    create: { closeoutId: c.id, qliciId: note.id, ...data },
    update: data,
  });
  await recordAuditEvent(req, { dealId: note.dealId, objectType: "qei_closeout", objectId: c.id, action: "qei_closeout.transaction_saved", afterData: data });
  res.json({ closeout: await buildCloseout((await loadQei(q.id))!) });
});

/** Record that the closeout was certified in AMIS. Only once nothing is outstanding. */
qeiCloseoutsRouter.post("/:qeiId/certified", async (req, res) => {
  const q = await qeiFor(req, res, true);
  if (!q) return;
  const parsed = z.object({ certifiedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "certifiedOn must be a date (yyyy-mm-dd)" });
  const built = await buildCloseout(q);
  if (built.errors > 0 || built.noTransactions) return res.status(409).json({ error: "Answer everything outstanding before recording certification" });
  const c = await ensureCloseout(q.id);
  await prisma.qeiCloseout.update({ where: { id: c.id }, data: { certifiedInAmisAt: new Date(`${parsed.data.certifiedOn}T00:00:00Z`), certifiedById: req.user!.id } });
  await recordAuditEvent(req, { objectType: "qei_closeout", objectId: c.id, action: "qei_closeout.certified_in_amis", afterData: parsed.data });
  res.json({ closeout: await buildCloseout((await loadQei(q.id))!) });
});
