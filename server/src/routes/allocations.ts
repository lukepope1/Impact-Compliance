import { Router, type Request, type Response } from "express";
import { z } from "zod";
import type { CommitmentMetric, RoleCode } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import {
  ALL_METRIC_FIELDS,
  COMMITMENT_DEFINITION,
  SUBSTANTIALLY_ALL_THRESHOLD,
  commitmentPosition,
  compliancePeriod,
  creditSchedule,
  plannedCommitmentGuidance,
  qeiChecklist,
  reinvestmentWindow,
  shortfall,
  substantiallyAllPercent,
  testDates,
  type DealForCommitments,
} from "../lib/allocationMetrics";
import { compliancePeriodEnd } from "../lib/qeiCloseout";

/**
 * Allocations, sub-CDEs, QEIs, substantially-all tests and the QLICI payment ledger.
 *
 * Access is by organization, not by deal: an allocation belongs to its allocatee, and a CDE
 * sees and edits only its own. Impact staff see every allocation, since they run the
 * platform as a managed service for CDEs.
 */
export const allocationsRouter = Router();

const IMPACT_READ: RoleCode[] = ["impact_super_admin", "impact_compliance_manager", "impact_analyst"];
const IMPACT_WRITE: RoleCode[] = ["impact_super_admin", "impact_compliance_manager"];
// Both CDE roles may edit their own allocation records, matching the trust already given to
// cde_reviewer for the CDE's own participation and the TLR.
const CDE_WRITE: RoleCode[] = ["cde_admin", "cde_reviewer"];

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

function canRead(req: Request, allocateeOrgId: string) {
  const m = req.user!.memberships;
  return m.some((x) => IMPACT_READ.includes(x.roleCode)) || m.some((x) => x.organizationId === allocateeOrgId);
}

function canWrite(req: Request, allocateeOrgId: string) {
  const m = req.user!.memberships;
  return (
    m.some((x) => IMPACT_WRITE.includes(x.roleCode)) ||
    m.some((x) => x.organizationId === allocateeOrgId && CDE_WRITE.includes(x.roleCode))
  );
}

/** Loads an allocation and checks the caller may write to it, answering the request if not. */
async function allocationForWrite(req: Request, res: Response, allocationId: string) {
  const allocation = await prisma.allocation.findUnique({ where: { id: allocationId } });
  if (!allocation || !canRead(req, allocation.allocateeOrganizationId)) {
    res.status(404).json({ error: "Allocation not found" });
    return null;
  }
  if (!canWrite(req, allocation.allocateeOrganizationId)) {
    res.status(403).json({ error: "You can't change this allocation" });
    return null;
  }
  return allocation;
}

async function subCdeForWrite(req: Request, res: Response, subCdeId: string) {
  const sub = await prisma.subCde.findUnique({ where: { id: subCdeId }, include: { allocation: true } });
  if (!sub || !canRead(req, sub.allocation.allocateeOrganizationId)) {
    res.status(404).json({ error: "Sub-CDE not found" });
    return null;
  }
  if (!canWrite(req, sub.allocation.allocateeOrganizationId)) {
    res.status(403).json({ error: "You can't change this sub-CDE" });
    return null;
  }
  return sub;
}

const SUB_CDE_INCLUDE = {
  qeis: { orderBy: { qeiDate: "asc" as const }, include: { closeout: { select: { certifiedInAmisAt: true } } } },
  tests: { orderBy: { testDate: "asc" as const } },
  checklist: true,
  cdeParticipation: {
    include: {
      deal: { select: { id: true, dealCode: true, legalName: true, projectName: true } },
      qlicis: { include: { payments: { orderBy: { paymentDate: "asc" as const } } } },
    },
  },
};

/**
 * Latest saved value of each commitment flag per deal. A note-level flag counts as YES if
 * any of the deal's notes says YES.
 */
async function commitmentFlags(dealIds: string[], asOf?: Date) {
  const rows = await prisma.structuredValue.findMany({
    where: {
      dealId: { in: dealIds },
      fieldDefinition: { fieldCode: { in: ALL_METRIC_FIELDS } },
      // As of a date: only filings for periods ending on or before it.
      ...(asOf ? { reportingPeriodEnd: { lte: asOf } } : {}),
    },
    select: { dealId: true, valueBoolean: true, reportingPeriodEnd: true, fieldDefinition: { select: { fieldCode: true } } },
    orderBy: { reportingPeriodEnd: "desc" },
  });
  const latestYear = new Map<string, number>();
  const flags = new Map<string, Map<string, boolean | undefined>>();
  for (const r of rows) {
    const k = `${r.dealId}::${r.fieldDefinition.fieldCode}`;
    const year = r.reportingPeriodEnd?.getUTCFullYear() ?? 0;
    // Only the most recent filing of each field counts.
    if (latestYear.has(k) && latestYear.get(k)! > year) continue;
    latestYear.set(k, year);
    if (!flags.has(r.dealId)) flags.set(r.dealId, new Map());
    const m = flags.get(r.dealId)!;
    const prev = m.get(r.fieldDefinition.fieldCode);
    m.set(r.fieldDefinition.fieldCode, prev === true ? true : r.valueBoolean ?? prev);
  }
  return flags;
}

type LoadedSubCde = NonNullable<Awaited<ReturnType<typeof loadAllocation>>>["subCdes"][number];

function describeSubCde(s: LoadedSubCde, now: Date) {
  const closedQeis = s.qeis.filter((q) => !q.isPlanned);
  const firstQei = closedQeis[0] ?? null;
  const qeiAmount = closedQeis.reduce((sum, q) => sum + num(q.amount), 0);
  const qlicis = s.cdeParticipation?.qlicis ?? [];
  const original = qlicis.reduce((sum, q) => sum + num(q.originalPrincipal), 0);
  const repaid = qlicis.flatMap((q) => q.payments).reduce((sum, p) => sum + num(p.principal), 0);
  const outstanding = original - repaid;
  const period = compliancePeriod(firstQei?.qeiDate ?? null, now);
  const credits = closedQeis.flatMap((q) => creditSchedule(q.qeiDate, num(q.amount), now));
  const splits = qlicis.map((q) => ({ id: q.id, code: q.qliciCode, noteClass: q.noteClass, amount: num(q.originalPrincipal) }));
  const repayments = qlicis
    .flatMap((q) => q.payments.filter((p) => num(p.principal) > 0).map((p) => ({ qliciCode: q.qliciCode, ...p })))
    .map((p) => ({ qliciCode: p.qliciCode, ...reinvestmentWindow(p.paymentDate, num(p.principal), firstQei?.qeiDate ?? null, now) }));
  const dueTests = firstQei ? testDates(firstQei.qeiDate, now) : [];

  // The checklist follows the planned QEI, or the first closed QEI until its Form 8874-A is
  // sent — after that there is nothing left on it, so it is not shown.
  const plannedQei = s.qeis.find((q) => q.isPlanned) ?? null;
  const checklistQei = plannedQei ?? (firstQei && !firstQei.form8874aSentAt ? firstQei : null);
  const checklist = checklistQei
    ? qeiChecklist(
        {
          legalName: s.legalName,
          certificationDate: s.certificationDate,
          cdeParticipationId: s.cdeParticipationId,
          manual: s.checklist.map((c) => ({ step: c.step, completedOn: c.completedOn, note: c.note })),
          qei: { qeiDate: checklistQei.qeiDate, isPlanned: checklistQei.isPlanned, form8874aSentAt: checklistQei.form8874aSentAt },
        },
        now
      )
    : null;
  const recorded = new Set(s.tests.map((t) => t.testDate.toISOString().slice(0, 10)));

  return {
    id: s.id,
    code: s.code,
    legalName: s.legalName,
    status: s.status,
    investorName: s.investorName ?? firstQei?.investorName ?? null,
    certificationDate: s.certificationDate,
    notes: s.notes,
    deal: s.cdeParticipation?.deal ?? null,
    cdeParticipationId: s.cdeParticipationId,
    qeis: s.qeis.map((q) => ({ ...q, amount: num(q.amount) })),
    qeiDate: firstQei?.qeiDate ?? s.qeis[0]?.qeiDate ?? null,
    qeiAmount: qeiAmount || num(s.qeis[0]?.amount),
    planned: closedQeis.length === 0,
    qliciOriginal: original,
    qliciOutstanding: outstanding,
    qliciSplits: splits,
    substantiallyAll: substantiallyAllPercent(outstanding, qeiAmount),
    complianceYear: period.year,
    periodEnd: period.end,
    periodComplete: period.complete,
    credits,
    tests: s.tests.map((t) => ({ ...t, qliciAmount: num(t.qliciAmount), qeiAmount: num(t.qeiAmount), percent: num(t.percent) })),
    testsMissing: dueTests.filter((d) => !recorded.has(d.toISOString().slice(0, 10))).map((d) => d.toISOString().slice(0, 10)),
    repayments,
    form8874aOutstanding: closedQeis.filter((q) => !q.form8874aSentAt).map((q) => ({ qeiId: q.id, qeiDate: q.qeiDate })),
    checklist,
    checklistQeiId: checklistQei?.id ?? null,
    plannedQeiId: plannedQei?.id ?? null,
    dissolution: dissolutionStatus(s, now),
  };
}

/**
 * Whether the Sub-CDE can be dissolved in AMIS (Sub-CDE Dissolution guide, February 2022, p.1):
 * every QEI beyond its seven-year compliance period, and the Allocation Agreement Compliant.
 * The platform can tell the first; the second is AMIS's compliance status, so it's shown as
 * something to confirm there. QEI Closeout Reports are a separate requirement for each QEI,
 * shown alongside because they fall due at the same point.
 */
function dissolutionStatus(s: LoadedSubCde, now: Date) {
  const closed = s.qeis.filter((q) => !q.isPlanned);
  const ends = closed.map((q) => compliancePeriodEnd(q.qeiDate));
  const eligibleFrom = ends.length ? new Date(Math.max(...ends.map((d) => d.getTime()))) : null;
  const inPeriod = closed.filter((q, i) => ends[i].getTime() > now.getTime()).map((q, i) => ({ qeiId: q.id, qeiDate: q.qeiDate, periodEnd: compliancePeriodEnd(q.qeiDate) }));
  const closeoutsCertified = closed.filter((q) => q.closeout?.certifiedInAmisAt).length;
  let status: "dissolved" | "no_qeis" | "planned_qei" | "in_period" | "eligible";
  if (s.dissolvedOn) status = "dissolved";
  else if (closed.length === 0) status = "no_qeis";
  else if (s.qeis.some((q) => q.isPlanned)) status = "planned_qei";
  else if (inPeriod.length) status = "in_period";
  else status = "eligible";
  return {
    status,
    eligibleFrom,
    qeis: closed.length,
    qeisInPeriod: inPeriod,
    closeoutsCertified,
    dissolvedOn: s.dissolvedOn,
    reason: s.dissolutionReason,
  };
}

async function loadAllocation(id: string) {
  return prisma.allocation.findUnique({
    where: { id },
    include: {
      allocateeOrganization: { select: { id: true, legalName: true } },
      commitments: true,
      subCdes: { include: SUB_CDE_INCLUDE, orderBy: { code: "asc" } },
    },
  });
}

async function describeAllocation(a: NonNullable<Awaited<ReturnType<typeof loadAllocation>>>, now = new Date()) {
  const d = await describeAllocationBase(a, now);
  const issued = d.subCdes.filter((s) => !s.planned).reduce((sum, s) => sum + s.qeiAmount, 0);
  const closedQlici = d.subCdes.filter((s) => !s.planned).reduce((sum, s) => sum + s.qliciOriginal, 0);
  return withGuidance(d, issued > 0 ? closedQlici / issued : null);
}

async function describeAllocationBase(a: NonNullable<Awaited<ReturnType<typeof loadAllocation>>>, now = new Date()) {
  const subCdes = a.subCdes.map((s) => describeSubCde(s, now));
  const dealIds = subCdes.map((s) => s.deal?.id).filter((x): x is string => Boolean(x));
  const flags = await commitmentFlags(dealIds);
  const base: DealForCommitments[] = subCdes
    .filter((s) => s.deal)
    .map((s) => ({ dealId: s.deal!.id, qliciDollars: s.qliciOriginal, flags: flags.get(s.deal!.id) ?? new Map() }));

  const issued = subCdes.filter((s) => !s.planned).reduce((sum, s) => sum + s.qeiAmount, 0);
  const plannedAmount = subCdes.filter((s) => s.planned).reduce((sum, s) => sum + s.qeiAmount, 0);
  const credits = subCdes.flatMap((s) => s.credits);

  return {
    id: a.id,
    round: a.round,
    amount: num(a.amount),
    controlNumber: a.controlNumber,
    agreementEffectiveDate: a.agreementEffectiveDate,
    qeiIssuanceDeadline: a.qeiIssuanceDeadline,
    serviceArea: a.serviceArea,
    status: a.status,
    notes: a.notes,
    allocatee: a.allocateeOrganization,
    issued,
    plannedAmount,
    remaining: Math.max(0, num(a.amount) - issued),
    qliciOutstanding: subCdes.reduce((sum, s) => sum + s.qliciOutstanding, 0),
    investors: [...new Set(subCdes.map((s) => s.investorName).filter(Boolean))].length,
    creditsAllowed: credits.filter((c) => c.allowed).reduce((sum, c) => sum + c.amount, 0),
    creditsTotal: credits.reduce((sum, c) => sum + c.amount, 0),
    upcomingCredits: credits
      .filter((c) => !c.allowed)
      .sort((x, y) => x.date.getTime() - y.date.getTime())
      .slice(0, 6),
    // Filled in below, once the commitment positions are known.
    guidance: {} as Record<string, ReturnType<typeof plannedCommitmentGuidance>>,
    commitments: a.commitments.map((c) => {
      const target = num(c.targetPercent);
      const pos = commitmentPosition(c.metric, base);
      return {
        id: c.id,
        metric: c.metric,
        label: COMMITMENT_DEFINITION[c.metric].label,
        targetPercent: target,
        sourceNote: c.sourceNote,
        ...pos,
        met: pos.percent !== null && pos.percent >= target,
        shortfall: shortfall(target, pos.qualifyingDollars, pos.totalDollars),
      };
    }),
    subCdes,
    threshold: SUBSTANTIALLY_ALL_THRESHOLD,
  };
}

/** Adds, to each planned sub-CDE, what its project must look like for lagging commitments to be met. */
function withGuidance<T extends Awaited<ReturnType<typeof describeAllocationBase>>>(d: T, qliciRatio: number | null): T {
  for (const s of d.subCdes.filter((x) => x.planned)) {
    d.guidance[s.id] = plannedCommitmentGuidance(d.commitments, s.qeiAmount, qliciRatio);
  }
  return d;
}

allocationsRouter.get("/", async (req, res) => {
  const isImpact = req.user!.memberships.some((m) => IMPACT_READ.includes(m.roleCode));
  const orgIds = req.user!.memberships.map((m) => m.organizationId);
  const ids = await prisma.allocation.findMany({
    where: isImpact ? {} : { allocateeOrganizationId: { in: orgIds } },
    select: { id: true },
    orderBy: { round: "desc" },
  });
  const now = new Date();
  const out = [];
  for (const { id } of ids) {
    const a = await loadAllocation(id);
    if (a) out.push(await describeAllocation(a, now));
  }
  res.json(out);
});

allocationsRouter.get("/:id", async (req, res) => {
  const a = await loadAllocation(req.params.id);
  if (!a || !canRead(req, a.allocateeOrganizationId)) return res.status(404).json({ error: "Allocation not found" });
  res.json(await describeAllocation(a));
});

const dateish = z.string().refine((s) => !Number.isNaN(new Date(s).getTime()), "Invalid date");
const money = z.number().nonnegative();

const allocationSchema = z.object({
  allocateeOrganizationId: z.string().uuid(),
  round: z.string().trim().min(2).max(20),
  amount: money,
  controlNumber: z.string().trim().max(60).nullish(),
  agreementEffectiveDate: dateish.nullish(),
  qeiIssuanceDeadline: dateish.nullish(),
  serviceArea: z.string().trim().max(120).nullish(),
  status: z.enum(["active", "fully_issued", "closed"]).optional(),
  notes: z.string().max(2000).nullish(),
});

const toDate = (s: string | null | undefined) => (s ? new Date(s) : s === null ? null : undefined);

allocationsRouter.post("/", async (req, res) => {
  const parsed = allocationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  if (!canWrite(req, d.allocateeOrganizationId)) return res.status(403).json({ error: "You can't add allocations for that organization" });
  const org = await prisma.organization.findUnique({ where: { id: d.allocateeOrganizationId } });
  if (!org || org.organizationType !== "cde") return res.status(400).json({ error: "The allocatee must be a CDE organization" });

  const exists = await prisma.allocation.findUnique({
    where: { allocateeOrganizationId_round: { allocateeOrganizationId: d.allocateeOrganizationId, round: d.round } },
  });
  if (exists) return res.status(409).json({ error: `${org.legalName} already has a ${d.round} allocation` });

  const created = await prisma.allocation.create({
    data: {
      allocateeOrganizationId: d.allocateeOrganizationId,
      round: d.round,
      amount: d.amount,
      controlNumber: d.controlNumber ?? null,
      agreementEffectiveDate: toDate(d.agreementEffectiveDate) ?? null,
      qeiIssuanceDeadline: toDate(d.qeiIssuanceDeadline) ?? null,
      serviceArea: d.serviceArea ?? null,
      status: d.status,
      notes: d.notes ?? null,
    },
  });
  await recordAuditEvent(req, { objectType: "allocation", objectId: created.id, action: "create", afterData: { round: created.round, amount: d.amount } });
  res.status(201).json(created);
});

allocationsRouter.patch("/:id", async (req, res) => {
  const existing = await allocationForWrite(req, res, req.params.id);
  if (!existing) return;
  const parsed = allocationSchema.omit({ allocateeOrganizationId: true }).partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const updated = await prisma.allocation.update({
    where: { id: existing.id },
    data: {
      round: d.round,
      amount: d.amount,
      controlNumber: d.controlNumber,
      agreementEffectiveDate: toDate(d.agreementEffectiveDate),
      qeiIssuanceDeadline: toDate(d.qeiIssuanceDeadline),
      serviceArea: d.serviceArea,
      status: d.status,
      notes: d.notes,
    },
  });
  await recordAuditEvent(req, { objectType: "allocation", objectId: updated.id, action: "update", beforeData: existing, afterData: updated });
  res.json(updated);
});

const commitmentsSchema = z.object({
  commitments: z.array(
    z.object({
      metric: z.enum(["areas_of_higher_distress", "non_metropolitan", "flexible_terms", "unrelated_qalicbs"]),
      // null removes the commitment: an allocation with no target on a measure is different
      // from one with a target of zero.
      targetPercent: z.number().min(0).max(100).nullable(),
      sourceNote: z.string().max(300).nullish(),
    })
  ),
});

allocationsRouter.put("/:id/commitments", async (req, res) => {
  const allocation = await allocationForWrite(req, res, req.params.id);
  if (!allocation) return;
  const parsed = commitmentsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  await prisma.$transaction(
    parsed.data.commitments.map((c) =>
      c.targetPercent === null
        ? prisma.allocationCommitment.deleteMany({ where: { allocationId: allocation.id, metric: c.metric as CommitmentMetric } })
        : prisma.allocationCommitment.upsert({
            where: { allocationId_metric: { allocationId: allocation.id, metric: c.metric as CommitmentMetric } },
            create: { allocationId: allocation.id, metric: c.metric as CommitmentMetric, targetPercent: c.targetPercent, sourceNote: c.sourceNote ?? null },
            // A note left out of the request is kept, not cleared: editing a target should not
            // silently erase where that target came from.
            update: { targetPercent: c.targetPercent, ...(c.sourceNote !== undefined ? { sourceNote: c.sourceNote } : {}) },
          })
    )
  );
  await recordAuditEvent(req, { objectType: "allocation", objectId: allocation.id, action: "set_commitments", afterData: parsed.data });
  const a = await loadAllocation(allocation.id);
  res.json(await describeAllocation(a!));
});

const subCdeSchema = z.object({
  code: z.string().trim().min(1).max(30),
  legalName: z.string().trim().max(200).nullish(),
  status: z.enum(["planned", "active", "unwinding", "ended"]).optional(),
  investorName: z.string().trim().max(200).nullish(),
  certificationDate: dateish.nullish(),
  cdeParticipationId: z.string().uuid().nullish(),
  notes: z.string().max(2000).nullish(),
});

/**
 * A sub-CDE may only be linked to a participation held by the allocation's own CDE (as the
 * CDE or as its allocatee). Without this check a sub-CDE, and the credits and tests computed
 * from it, could be attached to another CDE's investment.
 */
async function checkParticipation(participationId: string | null | undefined, allocateeOrgId: string, excludeSubCdeId?: string) {
  if (!participationId) return null;
  const p = await prisma.cdeParticipation.findUnique({ where: { id: participationId }, include: { subCde: true } });
  if (!p) return "That deal participation does not exist";
  if (p.cdeOrganizationId !== allocateeOrgId && p.allocateeOrganizationId !== allocateeOrgId) {
    return "That deal participation belongs to a different CDE";
  }
  if (p.subCde && p.subCde.id !== excludeSubCdeId) return `That deal is already linked to sub-CDE ${p.subCde.code}`;
  return null;
}

allocationsRouter.post("/:id/sub-cdes", async (req, res) => {
  const allocation = await allocationForWrite(req, res, req.params.id);
  if (!allocation) return;
  const parsed = subCdeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const problem = await checkParticipation(d.cdeParticipationId, allocation.allocateeOrganizationId);
  if (problem) return res.status(400).json({ error: problem });
  const dup = await prisma.subCde.findUnique({ where: { allocationId_code: { allocationId: allocation.id, code: d.code } } });
  if (dup) return res.status(409).json({ error: `Sub-CDE ${d.code} already exists on this allocation` });

  const created = await prisma.subCde.create({
    data: {
      allocationId: allocation.id,
      code: d.code,
      legalName: d.legalName ?? null,
      status: d.status,
      investorName: d.investorName ?? null,
      certificationDate: toDate(d.certificationDate) ?? null,
      cdeParticipationId: d.cdeParticipationId ?? null,
      notes: d.notes ?? null,
    },
  });
  await recordAuditEvent(req, { objectType: "sub_cde", objectId: created.id, action: "create", afterData: { code: created.code, allocationId: allocation.id } });
  res.status(201).json(created);
});

allocationsRouter.patch("/sub-cdes/:subCdeId", async (req, res) => {
  const sub = await subCdeForWrite(req, res, req.params.subCdeId);
  if (!sub) return;
  const parsed = subCdeSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const problem = await checkParticipation(d.cdeParticipationId, sub.allocation.allocateeOrganizationId, sub.id);
  if (problem) return res.status(400).json({ error: problem });
  const updated = await prisma.subCde.update({
    where: { id: sub.id },
    data: {
      code: d.code,
      legalName: d.legalName,
      status: d.status,
      investorName: d.investorName,
      certificationDate: toDate(d.certificationDate),
      cdeParticipationId: d.cdeParticipationId,
      notes: d.notes,
    },
  });
  await recordAuditEvent(req, { objectType: "sub_cde", objectId: updated.id, action: "update", beforeData: sub, afterData: updated });
  res.json(updated);
});

const qeiSchema = z.object({
  qeiDate: dateish,
  amount: money.positive(),
  investorName: z.string().trim().max(200).nullish(),
  isPlanned: z.boolean().optional(),
  form8874aSentAt: dateish.nullish(),
});

const dissolutionSchema = z.object({ dissolvedOn: dateish, reason: z.string().trim().min(1, "Give the Inactive Reason entered in AMIS").max(500) });

/** Record that the Sub-CDE was dissolved (reported inactive) in AMIS. */
allocationsRouter.post("/sub-cdes/:subCdeId/dissolution", async (req, res) => {
  const sub = await subCdeForWrite(req, res, req.params.subCdeId);
  if (!sub) return;
  const parsed = dissolutionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid dissolution" });
  const on = toDate(parsed.data.dissolvedOn)!;
  const qeis = await prisma.qei.findMany({ where: { subCdeId: sub.id } });
  if (qeis.some((q) => q.isPlanned)) return res.status(409).json({ error: "This Sub-CDE has a planned QEI. Remove it before recording a dissolution." });
  if (qeis.length === 0) return res.status(409).json({ error: "This Sub-CDE has no QEIs, so there's nothing to dissolve from in AMIS." });
  const open = qeis.filter((q) => compliancePeriodEnd(q.qeiDate).getTime() > on.getTime());
  if (open.length) {
    return res.status(409).json({ error: `AMIS only dissolves a Sub-CDE once every QEI is beyond its seven-year compliance period. ${open.length} ${open.length === 1 ? "QEI is" : "QEIs are"} still within it on that date.` });
  }
  const updated = await prisma.subCde.update({ where: { id: sub.id }, data: { dissolvedOn: on, dissolutionReason: parsed.data.reason, status: "ended" } });
  await recordAuditEvent(req, { objectType: "sub_cde", objectId: sub.id, action: "sub_cde.dissolved", beforeData: sub, afterData: updated });
  res.json(updated);
});

/** Undo a dissolution recorded by mistake. */
allocationsRouter.delete("/sub-cdes/:subCdeId/dissolution", async (req, res) => {
  const sub = await subCdeForWrite(req, res, req.params.subCdeId);
  if (!sub) return;
  const updated = await prisma.subCde.update({ where: { id: sub.id }, data: { dissolvedOn: null, dissolutionReason: null, status: sub.status === "ended" ? "unwinding" : sub.status } });
  await recordAuditEvent(req, { objectType: "sub_cde", objectId: sub.id, action: "sub_cde.dissolution_cleared", beforeData: sub, afterData: updated });
  res.json(updated);
});

allocationsRouter.post("/sub-cdes/:subCdeId/qeis", async (req, res) => {
  const sub = await subCdeForWrite(req, res, req.params.subCdeId);
  if (!sub) return;
  const parsed = qeiSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const created = await prisma.qei.create({
    data: {
      subCdeId: sub.id,
      qeiDate: new Date(d.qeiDate),
      amount: d.amount,
      investorName: d.investorName ?? null,
      isPlanned: d.isPlanned ?? false,
      form8874aSentAt: toDate(d.form8874aSentAt) ?? null,
    },
  });
  // Closing the first QEI is what makes a planned sub-CDE active.
  if (!created.isPlanned && sub.status === "planned") {
    await prisma.subCde.update({ where: { id: sub.id }, data: { status: "active" } });
  }
  await recordAuditEvent(req, { objectType: "qei", objectId: created.id, action: "create", afterData: { subCde: sub.code, amount: d.amount, qeiDate: d.qeiDate } });
  res.status(201).json(created);
});

allocationsRouter.patch("/qeis/:qeiId", async (req, res) => {
  const qei = await prisma.qei.findUnique({ where: { id: req.params.qeiId } });
  if (!qei) return res.status(404).json({ error: "QEI not found" });
  const sub = await subCdeForWrite(req, res, qei.subCdeId);
  if (!sub) return;
  const parsed = qeiSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const updated = await prisma.qei.update({
    where: { id: qei.id },
    data: {
      qeiDate: d.qeiDate ? new Date(d.qeiDate) : undefined,
      amount: d.amount,
      investorName: d.investorName,
      isPlanned: d.isPlanned,
      form8874aSentAt: toDate(d.form8874aSentAt),
    },
  });
  if (updated.isPlanned === false && sub.status === "planned") {
    await prisma.subCde.update({ where: { id: sub.id }, data: { status: "active" } });
  }
  await recordAuditEvent(req, { objectType: "qei", objectId: updated.id, action: "update", beforeData: qei, afterData: updated });
  res.json(updated);
});

const testSchema = z.object({
  testDate: dateish,
  note: z.string().max(500).nullish(),
});

/**
 * Records a substantially-all test for a date, from the sub-CDE's QLICIs outstanding at
 * that date (original principal less principal repaid on or before it) against its QEIs
 * closed by then. Recording rather than recomputing keeps a passed test passed even after a
 * later repayment.
 */
allocationsRouter.post("/sub-cdes/:subCdeId/tests", async (req, res) => {
  const sub = await subCdeForWrite(req, res, req.params.subCdeId);
  if (!sub) return;
  const parsed = testSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const testDate = new Date(parsed.data.testDate);
  const full = await prisma.subCde.findUnique({ where: { id: sub.id }, include: SUB_CDE_INCLUDE });
  const qeiAmount = full!.qeis.filter((q) => !q.isPlanned && q.qeiDate <= testDate).reduce((s, q) => s + num(q.amount), 0);
  if (!qeiAmount) return res.status(400).json({ error: "No QEI had closed by that date, so there is nothing to test." });
  const qlicis = full!.cdeParticipation?.qlicis ?? [];
  const qliciAmount =
    qlicis.filter((q) => !q.qliciDate || q.qliciDate <= testDate).reduce((s, q) => s + num(q.originalPrincipal), 0) -
    qlicis.flatMap((q) => q.payments).filter((p) => p.paymentDate <= testDate).reduce((s, p) => s + num(p.principal), 0);
  const percent = substantiallyAllPercent(qliciAmount, qeiAmount) ?? 0;

  const saved = await prisma.substantiallyAllTest.upsert({
    where: { subCdeId_testDate: { subCdeId: sub.id, testDate } },
    create: { subCdeId: sub.id, testDate, qliciAmount, qeiAmount, percent, passed: percent >= SUBSTANTIALLY_ALL_THRESHOLD, note: parsed.data.note ?? null },
    update: { qliciAmount, qeiAmount, percent, passed: percent >= SUBSTANTIALLY_ALL_THRESHOLD, note: parsed.data.note ?? null },
  });
  await recordAuditEvent(req, { objectType: "substantially_all_test", objectId: saved.id, action: "record", afterData: { subCde: sub.code, testDate: parsed.data.testDate, percent } });
  res.status(201).json({ ...saved, percent: num(saved.percent) });
});

const paymentSchema = z.object({
  qliciId: z.string().uuid(),
  paymentDate: dateish,
  principal: money.default(0),
  interest: money.default(0),
  note: z.string().max(500).nullish(),
});

/** Adds a payment to a QLICI's ledger. Allowed for whoever may write to its sub-CDE. */
allocationsRouter.post("/qlici-payments", async (req, res) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const qlici = await prisma.qlici.findUnique({ where: { id: d.qliciId }, include: { cdeParticipation: { include: { subCde: true } } } });
  if (!qlici) return res.status(404).json({ error: "QLICI not found" });
  const subCde = qlici.cdeParticipation.subCde;
  if (!subCde) return res.status(400).json({ error: "Link this deal to a sub-CDE before recording payments against it." });
  const sub = await subCdeForWrite(req, res, subCde.id);
  if (!sub) return;
  if (d.principal === 0 && d.interest === 0) return res.status(400).json({ error: "A payment needs a principal or interest amount." });

  const repaid = await prisma.qliciPayment.aggregate({ where: { qliciId: qlici.id }, _sum: { principal: true } });
  if (num(repaid._sum.principal) + d.principal > num(qlici.originalPrincipal)) {
    return res.status(400).json({ error: "That would repay more principal than the QLICI's original amount." });
  }
  const created = await prisma.qliciPayment.create({
    data: { qliciId: qlici.id, paymentDate: new Date(d.paymentDate), principal: d.principal, interest: d.interest, note: d.note ?? null },
  });
  await recordAuditEvent(req, {
    dealId: qlici.dealId,
    objectType: "qlici_payment",
    objectId: created.id,
    action: "create",
    afterData: { qlici: qlici.qliciCode, principal: d.principal, interest: d.interest, paymentDate: d.paymentDate },
  });
  res.status(201).json(created);
});

/** Deal participations the allocation's CDE holds that are not yet linked to a sub-CDE. */
allocationsRouter.get("/:id/linkable-deals", async (req, res) => {
  const a = await prisma.allocation.findUnique({ where: { id: req.params.id } });
  if (!a || !canRead(req, a.allocateeOrganizationId)) return res.status(404).json({ error: "Allocation not found" });
  const rows = await prisma.cdeParticipation.findMany({
    where: {
      OR: [{ cdeOrganizationId: a.allocateeOrganizationId }, { allocateeOrganizationId: a.allocateeOrganizationId }],
      subCde: null,
    },
    include: { deal: { select: { id: true, dealCode: true, legalName: true, projectName: true } } },
  });
  res.json(rows.map((r) => ({ cdeParticipationId: r.id, deal: r.deal, subCdeName: r.subCdeName })));
});

const checklistStepSchema = z.object({
  done: z.boolean(),
  completedOn: dateish.optional(),
  note: z.string().max(500).nullish(),
});

/**
 * Ticks off, or reopens, one of the hand-tracked checklist steps. The record-backed steps
 * (certification, project match, closing, Form 8874-A) are completed by updating the record
 * itself, so they can't be ticked here and drift from it.
 */
allocationsRouter.put("/sub-cdes/:subCdeId/checklist/:step", async (req, res) => {
  const step = req.params.step;
  if (step !== "form_entity" && step !== "sub_allocation") {
    return res.status(400).json({ error: "That step is completed by updating its record, not ticked off." });
  }
  const sub = await subCdeForWrite(req, res, req.params.subCdeId);
  if (!sub) return;
  const parsed = checklistStepSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  if (!parsed.data.done) {
    await prisma.subCdeChecklistItem.deleteMany({ where: { subCdeId: sub.id, step } });
  } else {
    const completedOn = parsed.data.completedOn ? new Date(parsed.data.completedOn) : new Date();
    await prisma.subCdeChecklistItem.upsert({
      where: { subCdeId_step: { subCdeId: sub.id, step } },
      create: { subCdeId: sub.id, step, completedOn, completedById: req.user!.id, note: parsed.data.note ?? null },
      update: { completedOn, completedById: req.user!.id, note: parsed.data.note ?? null },
    });
  }
  await recordAuditEvent(req, {
    objectType: "sub_cde",
    objectId: sub.id,
    action: parsed.data.done ? "checklist_complete" : "checklist_reopen",
    afterData: { subCde: sub.code, step },
  });
  res.json({ ok: true });
});

const closeQeiSchema = z.object({
  qeiDate: dateish,
  amount: money.positive(),
  investorName: z.string().trim().max(200).nullish(),
});

/**
 * Closes a planned QEI with what actually happened. Refused until the sub-CDE is certified
 * and matched to a project: a QEI into an uncertified sub-CDE doesn't qualify, and one with
 * no project has nowhere for the QLICI to go.
 */
allocationsRouter.post("/qeis/:qeiId/close", async (req, res) => {
  const qei = await prisma.qei.findUnique({ where: { id: req.params.qeiId } });
  if (!qei) return res.status(404).json({ error: "QEI not found" });
  if (!qei.isPlanned) return res.status(400).json({ error: "That QEI has already closed." });
  const sub = await subCdeForWrite(req, res, qei.subCdeId);
  if (!sub) return;
  const parsed = closeQeiSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const blockers: string[] = [];
  if (!sub.certificationDate) blockers.push("The sub-CDE has no CDE certification date.");
  if (!sub.cdeParticipationId) blockers.push("The sub-CDE isn't matched to a project yet.");
  if (sub.certificationDate && sub.certificationDate > new Date(parsed.data.qeiDate)) {
    blockers.push("The QEI date is before the sub-CDE's certification date.");
  }
  if (blockers.length) return res.status(422).json({ error: "The QEI can't close yet", blockers });

  const updated = await prisma.qei.update({
    where: { id: qei.id },
    data: {
      isPlanned: false,
      qeiDate: new Date(parsed.data.qeiDate),
      amount: parsed.data.amount,
      investorName: parsed.data.investorName ?? qei.investorName,
    },
  });
  if (sub.status === "planned") await prisma.subCde.update({ where: { id: sub.id }, data: { status: "active" } });
  await recordAuditEvent(req, {
    objectType: "qei",
    objectId: qei.id,
    action: "close",
    beforeData: { qeiDate: qei.qeiDate, amount: qei.amount.toString(), planned: true },
    afterData: { qeiDate: parsed.data.qeiDate, amount: parsed.data.amount, subCde: sub.code },
  });
  res.json(updated);
});

/**
 * Every allocation of one CDE with its commitment positions, for the compliance questions.
 *
 * With `asOf` (a fiscal year end that has passed) the position is rebuilt as it stood then:
 * only QLICIs with a QLICI date on or before it count, and only commitment answers filed for
 * periods ending on or before it. QLICIs with no QLICI date can't be placed in time, so they
 * are left out and counted in `undatedQlicis`. Without `asOf`, it's today's position.
 */
export async function commitmentPositionsFor(orgId: string, asOf?: Date) {
  const ids = await prisma.allocation.findMany({ where: { allocateeOrganizationId: orgId }, select: { id: true }, orderBy: { round: "asc" } });
  const now = new Date();
  const out = [];
  for (const { id } of ids) {
    const a = await loadAllocation(id);
    if (!a) continue;
    if (!asOf) {
      const d = await describeAllocation(a, now);
      out.push({ id: d.id, round: d.round, status: d.status, undatedQlicis: 0, commitments: d.commitments });
      continue;
    }
    let undated = 0;
    const withDeal = a.subCdes.filter((s) => s.cdeParticipation?.deal);
    const base: DealForCommitments[] = [];
    const flags = await commitmentFlags(withDeal.map((s) => s.cdeParticipation!.deal.id), asOf);
    for (const s of withDeal) {
      let dollars = 0;
      for (const q of s.cdeParticipation!.qlicis) {
        if (!q.qliciDate) { if (num(q.originalPrincipal) > 0) undated++; continue; }
        if (q.qliciDate <= asOf) dollars += num(q.originalPrincipal);
      }
      if (dollars > 0) base.push({ dealId: s.cdeParticipation!.deal.id, qliciDollars: dollars, flags: flags.get(s.cdeParticipation!.deal.id) ?? new Map() });
    }
    out.push({
      id: a.id,
      round: a.round,
      status: a.status,
      undatedQlicis: undated,
      commitments: a.commitments.map((c) => {
        const target = num(c.targetPercent);
        const pos = commitmentPosition(c.metric, base);
        return {
          id: c.id,
          metric: c.metric,
          label: COMMITMENT_DEFINITION[c.metric].label,
          targetPercent: target,
          sourceNote: c.sourceNote,
          ...pos,
          met: pos.percent !== null && pos.percent >= target,
          shortfall: shortfall(target, pos.qualifyingDollars, pos.totalDollars),
        };
      }),
    });
  }
  return out;
}
