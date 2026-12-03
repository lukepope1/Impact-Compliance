import { Router, type Request, type Response } from "express";
import { z } from "zod";
import type { RoleCode } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { STANDARD_OBLIGATIONS, occurrences, timingLabel } from "../lib/cdeObligations";

/**
 * CDE-level obligations: rules, their calculated occurrences, and completions.
 *
 * Access follows allocations: a CDE reads and writes its own; Impact reads every CDE and its
 * two admin roles can write. QALICBs have no access — these are the CDE's own obligations.
 */
export const cdeObligationsRouter = Router();

const IMPACT_READ: RoleCode[] = ["impact_super_admin", "impact_compliance_manager", "impact_analyst"];
const IMPACT_WRITE: RoleCode[] = ["impact_super_admin", "impact_compliance_manager"];
const CDE_WRITE: RoleCode[] = ["cde_admin", "cde_reviewer"];
const DAY = 86_400_000;

export const isImpact = (req: Request) => req.user!.memberships.some((m) => IMPACT_READ.includes(m.roleCode));
export const canRead = (req: Request, orgId: string) => isImpact(req) || req.user!.memberships.some((m) => m.organizationId === orgId);
export const canWrite = (req: Request, orgId: string) =>
  req.user!.memberships.some((m) => IMPACT_WRITE.includes(m.roleCode)) ||
  req.user!.memberships.some((m) => m.organizationId === orgId && CDE_WRITE.includes(m.roleCode));

export async function visibleCdes(req: Request) {
  return prisma.organization.findMany({
    where: {
      organizationType: "cde",
      ...(isImpact(req) ? {} : { id: { in: req.user!.memberships.map((m) => m.organizationId) } }),
    },
    select: { id: true, legalName: true, fiscalYearEndMonth: true, fiscalYearEndDay: true },
    orderBy: { legalName: "asc" },
  });
}

/**
 * Every obligation's occurrences up to `until`, with completion state. Occurrences due
 * before `from` are only included while still open, so a missed obligation stays visible
 * rather than scrolling out of the window.
 */
export async function obligationOccurrences(req: Request, from: Date, until: Date, now = new Date()) {
  const orgs = await visibleCdes(req);
  const rules = await prisma.cdeObligation.findMany({
    where: { organizationId: { in: orgs.map((o) => o.id) }, active: true },
    include: { completions: true, allocation: { select: { id: true, round: true } } },
    orderBy: [{ organizationId: "asc" }, { kind: "asc" }],
  });
  const orgOf = new Map(orgs.map((o) => [o.id, o]));

  return rules.map((r) => {
    const org = orgOf.get(r.organizationId)!;
    const done = new Map(r.completions.map((c) => [c.periodEnd.toISOString().slice(0, 10), c]));
    const occ = occurrences(r, org.fiscalYearEndMonth, org.fiscalYearEndDay, until)
      .map((o) => {
        const c = done.get(o.periodEnd.toISOString().slice(0, 10));
        return {
          periodStart: o.periodStart,
          periodEnd: o.periodEnd,
          dueDate: o.dueDate,
          status: c ? "complete" : o.dueDate < now ? "overdue" : "due",
          completedOn: c?.completedOn ?? null,
          note: c?.note ?? null,
        };
      })
      .filter((o) => o.dueDate >= from || o.status === "overdue");
    return {
      id: r.id,
      organization: { id: org.id, name: org.legalName },
      allocation: r.allocation,
      kind: r.kind,
      title: r.title,
      frequencyMonths: r.frequencyMonths,
      dueOffsetDays: r.dueOffsetDays,
      timing: timingLabel(r.frequencyMonths, r.dueOffsetDays),
      startDate: r.startDate,
      ownerLabel: r.ownerLabel,
      basis: r.basis,
      level: r.allocationId ? ("allocation" as const) : ("cde" as const),
      occurrences: occ,
    };
  });
}

cdeObligationsRouter.get("/", async (req, res) => {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 365 * DAY);
  const until = req.query.to ? new Date(String(req.query.to)) : new Date(Date.now() + 365 * DAY);
  if (Number.isNaN(from.getTime()) || Number.isNaN(until.getTime())) return res.status(400).json({ error: "Invalid date range" });
  const orgs = await visibleCdes(req);
  res.json({
    organizations: orgs.map((o) => ({ ...o, canEdit: canWrite(req, o.id) })),
    obligations: await obligationOccurrences(req, from, until),
  });
});

const fyeSchema = z.object({ month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) });

cdeObligationsRouter.put("/organizations/:orgId/fiscal-year-end", async (req, res) => {
  const org = await prisma.organization.findUnique({ where: { id: req.params.orgId } });
  if (!org || org.organizationType !== "cde" || !canRead(req, org.id)) return res.status(404).json({ error: "CDE not found" });
  if (!canWrite(req, org.id)) return res.status(403).json({ error: "You can't change this CDE's fiscal year end" });
  const parsed = fyeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  // 30 February would silently roll into March, so the day is checked against the month.
  const maxDay = new Date(Date.UTC(2023, parsed.data.month, 0)).getUTCDate();
  if (parsed.data.day > maxDay) return res.status(400).json({ error: `That month has ${maxDay} days.` });
  const updated = await prisma.organization.update({
    where: { id: org.id },
    data: { fiscalYearEndMonth: parsed.data.month, fiscalYearEndDay: parsed.data.day },
  });
  await recordAuditEvent(req, {
    objectType: "organization",
    objectId: org.id,
    action: "set_fiscal_year_end",
    beforeData: { month: org.fiscalYearEndMonth, day: org.fiscalYearEndDay },
    afterData: parsed.data,
  });
  res.json({ id: updated.id, fiscalYearEndMonth: updated.fiscalYearEndMonth, fiscalYearEndDay: updated.fiscalYearEndDay });
});

const dateish = z.string().refine((s) => !Number.isNaN(new Date(s).getTime()), "Invalid date");
const ruleSchema = z.object({
  organizationId: z.string().uuid(),
  allocationId: z.string().uuid().nullish(),
  kind: z.enum(["advisory_board", "annual_amis_report", "financial_audit", "investor_reporting", "certification", "other"]),
  title: z.string().trim().min(3).max(200),
  frequencyMonths: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)]),
  dueOffsetDays: z.number().int().min(0).max(730),
  startDate: dateish,
  endDate: dateish.nullish(),
  ownerLabel: z.string().trim().max(120).nullish(),
  basis: z.string().trim().max(300).nullish(),
});

/** An allocation-level obligation must belong to an allocation held by the same CDE. */
async function checkAllocation(allocationId: string | null | undefined, orgId: string) {
  if (!allocationId) return null;
  const a = await prisma.allocation.findUnique({ where: { id: allocationId } });
  return a && a.allocateeOrganizationId === orgId ? null : "That allocation belongs to a different CDE";
}

cdeObligationsRouter.post("/", async (req, res) => {
  const parsed = ruleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  if (!canWrite(req, d.organizationId)) return res.status(403).json({ error: "You can't add obligations for that CDE" });
  const problem = await checkAllocation(d.allocationId, d.organizationId);
  if (problem) return res.status(400).json({ error: problem });
  const created = await prisma.cdeObligation.create({
    data: {
      organizationId: d.organizationId,
      allocationId: d.allocationId ?? null,
      kind: d.kind,
      title: d.title,
      frequencyMonths: d.frequencyMonths,
      dueOffsetDays: d.dueOffsetDays,
      startDate: new Date(d.startDate),
      endDate: d.endDate ? new Date(d.endDate) : null,
      ownerLabel: d.ownerLabel ?? null,
      basis: d.basis ?? null,
    },
  });
  await recordAuditEvent(req, { objectType: "cde_obligation", objectId: created.id, action: "create", afterData: { title: d.title, kind: d.kind } });
  res.status(201).json(created);
});

async function ruleForWrite(req: Request, res: Response, id: string) {
  const rule = await prisma.cdeObligation.findUnique({ where: { id } });
  if (!rule || !canRead(req, rule.organizationId)) {
    res.status(404).json({ error: "Obligation not found" });
    return null;
  }
  if (!canWrite(req, rule.organizationId)) {
    res.status(403).json({ error: "You can't change this obligation" });
    return null;
  }
  return rule;
}

cdeObligationsRouter.patch("/:id", async (req, res) => {
  const rule = await ruleForWrite(req, res, req.params.id);
  if (!rule) return;
  const parsed = ruleSchema.omit({ organizationId: true, allocationId: true }).partial().extend({ active: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const updated = await prisma.cdeObligation.update({
    where: { id: rule.id },
    data: {
      kind: d.kind,
      title: d.title,
      frequencyMonths: d.frequencyMonths,
      dueOffsetDays: d.dueOffsetDays,
      startDate: d.startDate ? new Date(d.startDate) : undefined,
      endDate: d.endDate === undefined ? undefined : d.endDate ? new Date(d.endDate) : null,
      ownerLabel: d.ownerLabel,
      basis: d.basis,
      active: d.active,
    },
  });
  await recordAuditEvent(req, { objectType: "cde_obligation", objectId: rule.id, action: "update", beforeData: rule, afterData: updated });
  res.json(updated);
});

/**
 * Adds the standard templates a CDE doesn't already have (one per kind, and investor
 * reporting once per allocation). Starts from the beginning of the current fiscal year, so a
 * new CDE isn't greeted with years of "overdue" history it never tracked here.
 */
cdeObligationsRouter.post("/standard", async (req, res) => {
  const parsed = z.object({ organizationId: z.string().uuid() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const orgId = parsed.data.organizationId;
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org || org.organizationType !== "cde" || !canRead(req, orgId)) return res.status(404).json({ error: "CDE not found" });
  if (!canWrite(req, orgId)) return res.status(403).json({ error: "You can't add obligations for that CDE" });

  const now = new Date();
  const fyeThisYear = new Date(Date.UTC(now.getUTCFullYear(), org.fiscalYearEndMonth - 1, org.fiscalYearEndDay));
  const lastFye = fyeThisYear < now ? fyeThisYear : new Date(Date.UTC(now.getUTCFullYear() - 1, org.fiscalYearEndMonth - 1, org.fiscalYearEndDay));
  const startDate = new Date(lastFye.getTime() + DAY);

  const [existing, allocations] = await Promise.all([
    prisma.cdeObligation.findMany({ where: { organizationId: orgId } }),
    prisma.allocation.findMany({ where: { allocateeOrganizationId: orgId }, select: { id: true, round: true } }),
  ]);
  const created: string[] = [];
  for (const t of STANDARD_OBLIGATIONS) {
    const targets = t.perAllocation ? allocations.map((a) => ({ allocationId: a.id, suffix: ` · ${a.round}` })) : [{ allocationId: null, suffix: "" }];
    for (const target of targets) {
      if (existing.some((e) => e.kind === t.kind && e.allocationId === target.allocationId)) continue;
      const row = await prisma.cdeObligation.create({
        data: {
          organizationId: orgId,
          allocationId: target.allocationId,
          kind: t.kind,
          title: t.title + target.suffix,
          frequencyMonths: t.frequencyMonths,
          dueOffsetDays: t.dueOffsetDays,
          startDate,
          ownerLabel: t.ownerLabel,
          basis: t.basis,
        },
      });
      created.push(row.title);
    }
  }
  await recordAuditEvent(req, { objectType: "cde_obligation", objectId: orgId, action: "add_standard", afterData: { created } });
  res.status(201).json({ created });
});

const completeSchema = z.object({
  done: z.boolean(),
  completedOn: dateish.optional(),
  note: z.string().max(1000).nullish(),
});

/** Records an occurrence as done, or reopens it. Identified by its period end date. */
cdeObligationsRouter.put("/:id/occurrences/:periodEnd", async (req, res) => {
  const rule = await ruleForWrite(req, res, req.params.id);
  if (!rule) return;
  const periodEnd = new Date(req.params.periodEnd);
  if (Number.isNaN(periodEnd.getTime())) return res.status(400).json({ error: "Invalid period" });
  const parsed = completeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  // Only real occurrences of this rule can be completed — a mistyped date must not create a
  // completion for a period that doesn't exist.
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: rule.organizationId } });
  const valid = occurrences(rule, org.fiscalYearEndMonth, org.fiscalYearEndDay, new Date(Date.now() + 3 * 365 * DAY)).some(
    (o) => o.periodEnd.getTime() === periodEnd.getTime()
  );
  if (!valid) return res.status(400).json({ error: "That isn't one of this obligation's periods." });

  if (!parsed.data.done) {
    await prisma.cdeObligationCompletion.deleteMany({ where: { obligationId: rule.id, periodEnd } });
  } else {
    const completedOn = parsed.data.completedOn ? new Date(parsed.data.completedOn) : new Date();
    await prisma.cdeObligationCompletion.upsert({
      where: { obligationId_periodEnd: { obligationId: rule.id, periodEnd } },
      create: { obligationId: rule.id, periodEnd, completedOn, completedById: req.user!.id, note: parsed.data.note ?? null },
      update: { completedOn, completedById: req.user!.id, note: parsed.data.note ?? null },
    });
  }
  await recordAuditEvent(req, {
    objectType: "cde_obligation",
    objectId: rule.id,
    action: parsed.data.done ? "complete" : "reopen",
    afterData: { title: rule.title, periodEnd: req.params.periodEnd, note: parsed.data.note ?? null },
  });
  res.json({ ok: true });
});
