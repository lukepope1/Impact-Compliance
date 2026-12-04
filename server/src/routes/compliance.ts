import { qliciScopeFor } from "../lib/qliciScope";
import { Router, type Request } from "express";
import type { RequirementInstanceStatus } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { validateTlr } from "../lib/tlrValidation";
import { carriedFromPrior } from "../lib/tlrCarried";
import { signOffStatus } from "../lib/tlrSignOff";
import { PROJECT_NUMBER_FIELD } from "../lib/tlrScope";
import { creditSchedule, reinvestmentWindow, testDates } from "../lib/allocationMetrics";
import { obligationOccurrences } from "./cdeObligations";

/**
 * Portfolio-level data for the Compliance area (Overview, Projects, AMIS Reporting,
 * Calendar, Documents tabs).
 *
 * Everything here is derived from records the platform already holds: deals, QLICIs,
 * requirement instances, issues, documents, saved TLR values and export batches. The
 * concept also has allocation-, sub-CDE- and QEI-level data (commitments,
 * substantially-all tests, credit schedules). None of that is modelled yet, so none of it is
 * returned — the client shows those panels as not yet available rather than inventing
 * figures for them.
 *
 * Scoped exactly like GET /deals: only deals the user's organizations hold access rows for.
 */
export const complianceRouter = Router();

const DAY = 86_400_000;
const COMPLIANCE_YEARS = 7;

const SETTLED: RequirementInstanceStatus[] = ["cde_approved", "amis_ready", "exported_filed", "closed", "waived"];
const IN_REVIEW: RequirementInstanceStatus[] = ["impact_review", "impact_approved", "cde_review"];
const SUBMITTED: RequirementInstanceStatus[] = ["draft_submitted", "submitted"];

/** Report status, ordered from least to most advanced. */
export type ReportStatus = "overdue" | "drafting" | "submitted" | "in_review" | "approved" | "exported" | "none";

function yearOf(req: Request) {
  const y = Number(req.query.year);
  return Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : new Date().getUTCFullYear();
}

async function scopedDeals(req: Request) {
  const orgIds = req.user!.memberships.map((m) => m.organizationId);
  return prisma.deal.findMany({
    where: { organizationAccess: { some: { organizationId: { in: orgIds } } }, status: { notIn: ["archived"] } },
    select: {
      id: true,
      dealCode: true,
      legalName: true,
      projectName: true,
      status: true,
      closingDate: true,
      complianceStartDate: true,
      complianceEndDate: true,
      projectAddresses: { where: { addressType: "primary" }, select: { city: true, stateCode: true }, take: 1 },
    },
    orderBy: { legalName: "asc" },
  });
}

/**
 * Where a deal sits in its 7-year compliance period. Counted from the compliance start
 * date when one is recorded, otherwise from closing — the QLICI closing is what starts the
 * clock, and on a one-QEI, one-project deal the two coincide.
 */
function compliancePosition(d: { closingDate: Date | null; complianceStartDate: Date | null; complianceEndDate: Date | null }, now: Date) {
  const start = d.complianceStartDate ?? d.closingDate;
  if (!start) return { start: null, end: null, year: null, complete: false };
  const end = d.complianceEndDate ?? new Date(Date.UTC(start.getUTCFullYear() + COMPLIANCE_YEARS, start.getUTCMonth(), start.getUTCDate()));
  if (now >= end) return { start, end, year: null, complete: true };
  const months = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + (now.getUTCMonth() - start.getUTCMonth());
  const year = Math.min(COMPLIANCE_YEARS, Math.max(1, Math.floor(months / 12) + 1));
  return { start, end, year, complete: false };
}

/**
 * One status per deal for the reporting year, taken from the least advanced of that year's
 * requirement instances — a report is only as far along as its slowest part. An exported
 * TLR workbook for the year outranks everything, since that is the finished artifact.
 */
function reportStatus(
  instances: { status: RequirementInstanceStatus; isOverdue: boolean }[],
  exported: boolean
): ReportStatus {
  if (exported) return "exported";
  if (instances.length === 0) return "none";
  if (instances.some((i) => i.isOverdue && !SETTLED.includes(i.status))) return "overdue";
  if (instances.some((i) => !SETTLED.includes(i.status) && !IN_REVIEW.includes(i.status) && !SUBMITTED.includes(i.status))) return "drafting";
  if (instances.some((i) => SUBMITTED.includes(i.status))) return "submitted";
  if (instances.some((i) => IN_REVIEW.includes(i.status))) return "in_review";
  return "approved";
}

complianceRouter.get("/projects", async (req, res) => {
  const year = yearOf(req);
  const now = new Date();
  const deals = await scopedDeals(req);
  const dealIds = deals.map((d) => d.id);
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31));

  const [qlicis, instances, issues, exports, tlrStarted] = await Promise.all([
    prisma.qlici.findMany({ where: { dealId: { in: dealIds }, ...qliciScopeFor(req.user!) }, select: { dealId: true, originalPrincipal: true, currentPrincipal: true } }),
    prisma.requirementInstance.findMany({
      where: { dealId: { in: dealIds } },
      select: {
        id: true,
        dealId: true,
        status: true,
        isOverdue: true,
        dueDate: true,
        reportingPeriodEnd: true,
        requirementDefinition: { select: { title: true } },
      },
    }),
    prisma.issue.findMany({
      where: { dealId: { in: dealIds }, status: { notIn: ["resolved", "closed"] } },
      select: { dealId: true, severity: true, title: true },
    }),
    prisma.exportBatch.findMany({
      where: { dealId: { in: dealIds }, exportType: { in: ["amis_tlr_xlsx", "amis_xml"] }, reportingPeriodEnd: yearEnd },
      select: { dealId: true },
    }),
    prisma.structuredValue.findMany({
      where: { dealId: { in: dealIds }, reportingPeriodEnd: yearEnd, fieldDefinition: { fieldCode: PROJECT_NUMBER_FIELD } },
      select: { dealId: true },
    }),
  ]);

  const exportedDeals = new Set(exports.map((e) => e.dealId).filter(Boolean));
  const tlrStartedDeals = new Set(tlrStarted.map((v) => v.dealId));

  const rows = deals.map((d) => {
    const pos = compliancePosition(d, now);
    const mineQ = qlicis.filter((q) => q.dealId === d.id);
    const mineI = instances.filter((i) => i.dealId === d.id);
    const thisYear = mineI.filter((i) => i.reportingPeriodEnd && i.reportingPeriodEnd >= yearStart && i.reportingPeriodEnd <= yearEnd);
    const open = mineI.filter((i) => !SETTLED.includes(i.status) && i.dueDate);
    const overdueItems = open.filter((i) => i.isOverdue).sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime());
    const upcoming = open.filter((i) => !i.isOverdue && i.dueDate! >= now).sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime());
    const next = overdueItems[0] ?? upcoming[0] ?? null;
    const addr = d.projectAddresses[0];

    return {
      id: d.id,
      dealCode: d.dealCode,
      name: d.projectName ?? d.legalName,
      legalName: d.legalName,
      location: addr ? `${addr.city}, ${addr.stateCode}` : null,
      closingDate: d.closingDate,
      complianceStart: pos.start,
      complianceEnd: pos.end,
      complianceYear: pos.year,
      complianceComplete: pos.complete,
      qliciTotal: mineQ.reduce((s, q) => s + Number(q.originalPrincipal ?? 0), 0),
      qliciOutstanding: mineQ.reduce((s, q) => s + Number(q.currentPrincipal ?? q.originalPrincipal ?? 0), 0),
      noteCount: mineQ.length,
      reportStatus: reportStatus(thisYear, exportedDeals.has(d.id)),
      tlrStarted: tlrStartedDeals.has(d.id),
      openIssues: issues.filter((i) => i.dealId === d.id).length,
      awaitingImpactReview: mineI.filter((i) => i.status === "impact_review").length,
      awaitingCdeReview: mineI.filter((i) => i.status === "cde_review").length,
      overdueCount: overdueItems.length,
      nextItem: next
        ? { title: next.requirementDefinition.title, dueDate: next.dueDate, overdue: next.isOverdue, instanceId: next.id }
        : null,
      exitsWithin12Months: Boolean(pos.end && !pos.complete && pos.end.getTime() - now.getTime() <= 365 * DAY),
    };
  });

  res.json({ year, projects: rows });
});

/**
 * Every dated obligation across the user's deals in a window. Today these are all
 * project-level — requirement deadlines, issue due dates and the end of each compliance
 * period. CDE-, allocation- and sub-CDE-level deadlines (Form 8874-A, substantially-all
 * tests, credit allowance dates) need allocation and QEI records, which are not modelled.
 */
complianceRouter.get("/calendar", async (req, res) => {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 31 * DAY);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date(Date.now() + 120 * DAY);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
    return res.status(400).json({ error: "Invalid date range" });
  }
  const now = new Date();
  const deals = await scopedDeals(req);
  const dealIds = deals.map((d) => d.id);
  const nameOf = new Map(deals.map((d) => [d.id, d.projectName ?? d.legalName]));

  const [instances, issues] = await Promise.all([
    prisma.requirementInstance.findMany({
      where: { dealId: { in: dealIds }, dueDate: { gte: from, lte: to } },
      select: {
        id: true,
        dealId: true,
        dueDate: true,
        status: true,
        isOverdue: true,
        responsibleParty: { select: { legalName: true, partyRole: true } },
        requirementDefinition: { select: { title: true, cadence: true, category: true, dueRule: true } },
      },
    }),
    prisma.issue.findMany({
      where: { dealId: { in: dealIds }, dueDate: { gte: from, lte: to }, status: { notIn: ["resolved", "closed"] } },
      select: { id: true, dealId: true, dueDate: true, title: true, severity: true },
    }),
  ]);

  const events = [
    ...instances.map((i) => ({
      id: `req:${i.id}`,
      kind: "requirement" as const,
      level: "project" as const,
      date: i.dueDate,
      title: i.requirementDefinition.title,
      dealId: i.dealId,
      dealName: nameOf.get(i.dealId),
      status: SETTLED.includes(i.status) ? "complete" : i.isOverdue ? "overdue" : "due",
      owner: i.responsibleParty ? `${i.responsibleParty.legalName}` : "Deal-level",
      rule: { cadence: i.requirementDefinition.cadence, category: i.requirementDefinition.category, dueRule: i.requirementDefinition.dueRule },
      instanceId: i.id,
    })),
    ...issues.map((i) => ({
      id: `issue:${i.id}`,
      kind: "issue" as const,
      level: "project" as const,
      date: i.dueDate,
      title: i.title,
      dealId: i.dealId,
      dealName: nameOf.get(i.dealId),
      status: i.dueDate && i.dueDate < now ? "overdue" : "due",
      owner: null,
      rule: null,
      instanceId: null,
    })),
    ...deals.flatMap((d) => {
      const pos = compliancePosition(d, now);
      if (!pos.end || pos.end < from || pos.end > to) return [];
      return [
        {
          id: `exit:${d.id}`,
          kind: "compliance_end" as const,
          level: "project" as const,
          date: pos.end,
          title: "7-year compliance period ends",
          dealId: d.id,
          dealName: d.projectName ?? d.legalName,
          status: pos.complete ? "complete" : "due",
          owner: null,
          rule: null,
          instanceId: null,
        },
      ];
    }),
    ...(await allocationEvents(req, from, to, now)),
    ...(await obligationEvents(req, from, to, now)),
  ].sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));

  res.json({ from, to, events });
});

/**
 * Deadlines generated from allocation records: credit allowance dates, six-monthly
 * substantially-all tests and reinvestment deadlines per sub-CDE, and Form 8874-A and
 * planned QEIs per allocation. Scoped like GET /allocations — a CDE sees its own.
 */
async function allocationEvents(req: Request, from: Date, to: Date, now: Date) {
  const isImpact = req.user!.memberships.some((m) => ["impact_super_admin", "impact_compliance_manager", "impact_analyst"].includes(m.roleCode));
  const orgIds = req.user!.memberships.map((m) => m.organizationId);
  const subCdes = await prisma.subCde.findMany({
    where: { allocation: isImpact ? {} : { allocateeOrganizationId: { in: orgIds } } },
    include: {
      allocation: { select: { round: true } },
      qeis: true,
      tests: { select: { testDate: true } },
      cdeParticipation: {
        include: {
          deal: { select: { id: true, legalName: true, projectName: true } },
          qlicis: { include: { payments: true } },
        },
      },
    },
  });

  const events: {
    id: string;
    kind: "requirement" | "issue" | "compliance_end" | "allocation";
    level: "project" | "sub_cde" | "allocation" | "cde";
    date: Date;
    title: string;
    dealId: string | null;
    dealName: string;
    status: string;
    owner: string | null;
    rule: { cadence: string; category: string; dueRule: Record<string, unknown> } | null;
    instanceId: string | null;
  }[] = [];
  const inRange = (d: Date) => d >= from && d <= to;
  const ruleOf = (cadence: string, category: string) => ({ cadence, category, dueRule: {} });

  for (const s of subCdes) {
    const deal = s.cdeParticipation?.deal ?? null;
    const label = `Sub-CDE ${s.code}${deal ? ` · ${deal.projectName ?? deal.legalName}` : ""}`;
    const closed = s.qeis.filter((q) => !q.isPlanned);
    const first = closed.sort((a, b) => a.qeiDate.getTime() - b.qeiDate.getTime())[0];
    const base = { dealId: deal?.id ?? null, dealName: label, owner: null, instanceId: null };

    for (const q of closed) {
      creditSchedule(q.qeiDate, Number(q.amount), now).forEach((c) => {
        if (inRange(c.date))
          events.push({ ...base, id: `credit:${q.id}:${c.year}`, kind: "allocation", level: "sub_cde", date: c.date, title: `Credit allowance date (year ${c.year}, ${c.percent}%)`, status: c.allowed ? "complete" : "due", rule: ruleOf("annual", "QEI anniversary") });
      });
      const form = new Date(q.qeiDate.getTime() + 60 * DAY);
      if (inRange(form))
        events.push({ ...base, id: `8874a:${q.id}`, kind: "allocation", level: "allocation", date: form, title: `Form 8874-A to investor (${s.allocation.round})`, status: q.form8874aSentAt ? "complete" : form < now ? "overdue" : "due", rule: ruleOf("per QEI", "Within 60 days of QEI") });
    }
    for (const q of s.qeis.filter((x) => x.isPlanned)) {
      if (inRange(q.qeiDate))
        events.push({ ...base, id: `qei:${q.id}`, kind: "allocation", level: "allocation", date: q.qeiDate, title: `Planned QEI · ${s.allocation.round}`, status: "due", rule: ruleOf("one-time", "Planned QEI") });
    }
    if (first) {
      const recorded = new Set(s.tests.map((t) => t.testDate.toISOString().slice(0, 10)));
      for (const t of testDates(first.qeiDate, addDays(to, 1))) {
        if (!inRange(t)) continue;
        const done = recorded.has(t.toISOString().slice(0, 10));
        events.push({ ...base, id: `test:${s.id}:${t.toISOString().slice(0, 10)}`, kind: "allocation", level: "sub_cde", date: t, title: "Substantially-all test", status: done ? "complete" : t < now ? "overdue" : "due", rule: ruleOf("semiannual", "06/30 and 12/31") });
      }
      for (const qlici of s.cdeParticipation?.qlicis ?? []) {
        for (const p of qlici.payments.filter((x) => Number(x.principal) > 0)) {
          const w = reinvestmentWindow(p.paymentDate, Number(p.principal), first.qeiDate, now);
          if (!w.exempt && inRange(w.deadline))
            events.push({ ...base, id: `reinvest:${p.id}`, kind: "allocation", level: "sub_cde", date: w.deadline, title: "Reinvestment deadline", status: w.daysLeft < 0 ? "overdue" : "due", rule: ruleOf("12 months after repayment", "Reinvestment") });
        }
      }
    }
  }
  return events;
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);

/** CDE- and allocation-level obligation occurrences falling in the window. */
async function obligationEvents(req: Request, from: Date, to: Date, now: Date) {
  const rules = await obligationOccurrences(req, from, to, now);
  return rules.flatMap((r) =>
    r.occurrences
      .filter((o) => o.dueDate >= from && o.dueDate <= to)
      .map((o) => ({
        id: `oblig:${r.id}:${o.periodEnd.toISOString().slice(0, 10)}`,
        kind: "obligation" as const,
        level: r.level,
        date: o.dueDate,
        title: r.title,
        dealId: null as string | null,
        dealName: r.organization.name,
        status: o.status,
        owner: r.ownerLabel,
        rule: { cadence: r.timing, category: r.basis ?? "CDE obligation", dueRule: {} },
        instanceId: null as string | null,
        obligationId: r.id,
        periodEnd: o.periodEnd,
      }))
  );
}

/**
 * The document checklist: one row per deal, one column per requirement, for a reporting
 * year. Columns come from the requirements actually configured on these deals rather than a
 * fixed list, so the grid shows what each deal is genuinely obliged to provide.
 */
complianceRouter.get("/documents", async (req, res) => {
  const year = yearOf(req);
  const deals = await scopedDeals(req);
  const dealIds = deals.map((d) => d.id);
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31));
  const priorStart = new Date(Date.UTC(year - 1, 0, 1));
  const priorEnd = new Date(Date.UTC(year - 1, 11, 31));

  const [instances, prior, docCounts] = await Promise.all([
    prisma.requirementInstance.findMany({
      where: { dealId: { in: dealIds }, reportingPeriodEnd: { gte: yearStart, lte: yearEnd } },
      select: { id: true, dealId: true, status: true, isOverdue: true, dueDate: true, requirementDefinition: { select: { title: true } } },
    }),
    prisma.requirementInstance.findMany({
      where: { dealId: { in: dealIds }, reportingPeriodEnd: { gte: priorStart, lte: priorEnd }, status: { notIn: SETTLED } },
      select: { dealId: true, requirementDefinition: { select: { title: true } } },
    }),
    prisma.document.groupBy({ by: ["dealId"], where: { dealId: { in: dealIds }, status: "active" }, _count: true }),
  ]);

  type Cell = "verified" | "awaiting_review" | "missing" | "not_due" | "not_required";
  // Worst state wins when a requirement recurs within the year (quarterly financials, say).
  const rank: Record<Cell, number> = { missing: 0, awaiting_review: 1, not_due: 2, verified: 3, not_required: 4 };
  const cellOf = (s: RequirementInstanceStatus, overdue: boolean): Cell => {
    if (SETTLED.includes(s)) return "verified";
    if (overdue || s === "returned") return "missing";
    if (SUBMITTED.includes(s) || IN_REVIEW.includes(s)) return "awaiting_review";
    return "not_due";
  };

  const columns = [...new Set(instances.map((i) => i.requirementDefinition.title))].sort();
  const countOf = new Map(docCounts.filter((c) => c.dealId).map((c) => [c.dealId as string, c._count]));

  const rows = deals.map((d) => {
    const cells: Record<string, Cell> = {};
    for (const col of columns) {
      const mine = instances.filter((i) => i.dealId === d.id && i.requirementDefinition.title === col);
      cells[col] = mine.length === 0 ? "not_required" : mine.map((i) => cellOf(i.status, i.isOverdue)).sort((a, b) => rank[a] - rank[b])[0];
    }
    return { id: d.id, dealCode: d.dealCode, name: d.projectName ?? d.legalName, documentCount: countOf.get(d.id) ?? 0, cells };
  });

  const all = rows.flatMap((r) => Object.values(r.cells)).filter((c) => c !== "not_required");
  res.json({
    year,
    columns,
    rows,
    totals: {
      required: all.length,
      verified: all.filter((c) => c === "verified").length,
      missing: all.filter((c) => c === "missing").length,
      awaitingReview: all.filter((c) => c === "awaiting_review").length,
    },
    priorYearOpen: prior.map((p) => ({ dealId: p.dealId, dealName: deals.find((d) => d.id === p.dealId)?.legalName, title: p.requirementDefinition.title })),
  });
});

/**
 * AMIS reporting status for a year: how many deals have TLR data, validation results across
 * all of them, and which have produced a workbook.
 */
complianceRouter.get("/amis", async (req, res) => {
  const year = yearOf(req);
  const deals = await scopedDeals(req);
  const dealIds = deals.map((d) => d.id);
  const yearEnd = new Date(Date.UTC(year, 11, 31));

  const [issues, valueCounts, exports, priorExports, carried, yearInstances, obligations] = await Promise.all([
    validateTlr(dealIds, year),
    prisma.structuredValue.groupBy({ by: ["dealId"], where: { dealId: { in: dealIds }, reportingPeriodEnd: yearEnd }, _count: true }),
    prisma.exportBatch.findMany({
      where: { dealId: { in: dealIds }, exportType: { in: ["amis_tlr_xlsx", "amis_xml"] }, reportingPeriodEnd: yearEnd },
      orderBy: { generatedAt: "desc" },
      select: { id: true, dealId: true, fileName: true, generatedAt: true, status: true },
    }),
    prisma.exportBatch.groupBy({
      by: ["reportingPeriodEnd"],
      where: { dealId: { in: dealIds }, exportType: { in: ["amis_tlr_xlsx", "amis_xml"] }, reportingPeriodEnd: { lt: yearEnd } },
      _count: true,
    }),
    carriedFromPrior(dealIds, year),
    // Project readiness: that year's requirement instances, as on the Projects tab.
    prisma.requirementInstance.findMany({
      where: { dealId: { in: dealIds }, reportingPeriodEnd: { gte: new Date(Date.UTC(year, 0, 1)), lte: yearEnd } },
      select: { dealId: true, status: true, isOverdue: true },
    }),
    // The AMIS deadline: each CDE's annual AMIS report obligation for the fiscal year ending in `year`.
    obligationOccurrences(req, new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year + 2, 0, 1))),
  ]);

  const countOf = new Map(valueCounts.map((c) => [c.dealId, c._count]));
  const latestExport = new Map<string, (typeof exports)[number]>();
  for (const e of exports) if (e.dealId && !latestExport.has(e.dealId)) latestExport.set(e.dealId, e);
  const nameOf = new Map(deals.map((d) => [d.id, d.projectName ?? d.legalName]));
  // The latest AMIS results recorded per deal for this year (the "Record AMIS IDs" step).
  const filings = await prisma.tlrAmisFiling.findMany({
    where: { dealId: { in: dealIds }, reportingYear: year },
    orderBy: { recordedAt: "desc" },
    select: { dealId: true, recordedAt: true, errorCount: true, source: true },
  });
  const latestFiling = new Map<string, (typeof filings)[number]>();
  // Prefer the latest workbook filing: AMIS's row errors come from it, and a later hand entry doesn't clear them.
  for (const f of filings) if (f.source === "workbook" && !latestFiling.has(f.dealId)) latestFiling.set(f.dealId, f);
  for (const f of filings) if (!latestFiling.has(f.dealId)) latestFiling.set(f.dealId, f);
  // Sign-off state only for deals with data; each check rebuilds that deal's workbook in memory.
  const signOffs = new Map(
    await Promise.all(
      deals.filter((d) => (countOf.get(d.id) ?? 0) > 0).map(async (d) => {
        const s = await signOffStatus(d.id, year);
        return [d.id, { state: s.state, signedAt: s.latest?.signedAt ?? null }] as const;
      })
    )
  );

  res.json({
    year,
    deals: deals.map((d) => ({
      id: d.id,
      name: d.projectName ?? d.legalName,
      valuesEntered: countOf.get(d.id) ?? 0,
      errors: issues.filter((i) => i.dealId === d.id && i.level === "error").length,
      warnings: issues.filter((i) => i.dealId === d.id && i.level === "warning").length,
      latestExport: latestExport.get(d.id) ?? null,
      signOff: signOffs.get(d.id) ?? { state: "none", signedAt: null },
      amisRecorded: latestFiling.get(d.id) ?? null,
      readiness: reportStatus(
        yearInstances.filter((i) => i.dealId === d.id),
        latestExport.has(d.id)
      ),
    })),
    due: obligations
      .filter((o) => o.kind === "annual_amis_report")
      .flatMap((o) =>
        o.occurrences
          .filter((x) => new Date(x.periodEnd).getUTCFullYear() === year)
          .map((x) => ({ organization: o.organization, title: o.title, basis: o.basis, periodEnd: x.periodEnd, dueDate: x.dueDate, status: x.status, completedOn: x.completedOn }))
      )
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
    issues: issues.map((i) => ({ ...i, dealName: nameOf.get(i.dealId) })),
    carried: {
      ...carried,
      ...Object.fromEntries(
        (["projects", "amisIds", "transactionIds", "actualJobs"] as const).map((k) => [
          k,
          Object.fromEntries(Object.entries(carried[k]).map(([f, v]) => [f, Array.isArray(v) ? v.map((x) => ({ ...x, dealName: nameOf.get(x.dealId) })) : v])),
        ])
      ),
    },
    history: priorExports
      .map((h) => ({ year: h.reportingPeriodEnd?.getUTCFullYear() ?? null, workbooks: h._count }))
      .sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
  });
});
