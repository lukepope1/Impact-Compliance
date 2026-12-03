import { Router, type Request } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { canRead, canWrite, visibleCdes } from "./cdeObligations";
import { commitmentPositionsFor } from "./allocations";

/**
 * Compliance questions: the CDE's annual answer on each Allocation Agreement commitment.
 *
 * The platform doesn't hold the CDFI Fund's question wording. What it does hold is each
 * allocation's commitments (entered from the Allocation Agreement) and the position calculated
 * from the deals. So each commitment is one question, pre-filled with that position: the CDE
 * confirms it, and a commitment that falls short can't be confirmed without a written
 * explanation. A year that has ended is measured at its fiscal year end; an open year on
 * today's position. Access follows CDE obligations.
 */
export const complianceQuestionsRouter = Router();

type Positions = Awaited<ReturnType<typeof commitmentPositionsFor>>;
type Commitment = Positions[number]["commitments"][number];

interface Snapshot {
  percent: number | null;
  targetPercent: number;
  met: boolean;
  unknownDeals: number;
}

const snapshotOf = (c: Commitment): Snapshot => ({ percent: c.percent, targetPercent: c.targetPercent, met: c.met, unknownDeals: c.unknownDeals });

/** One question's state. "changed" means the position moved after it was confirmed. */
function questionState(c: Commitment, answer: { explanation: string | null; confirmedAt: Date | null; snapshot: Prisma.JsonValue } | undefined) {
  const needsExplanation = !c.met;
  const explained = !!answer?.explanation?.trim();
  const snap = (answer?.snapshot ?? null) as Snapshot | null;
  const changed = !!answer?.confirmedAt && !!snap && (snap.percent !== c.percent || snap.targetPercent !== c.targetPercent || snap.met !== c.met);
  let state: "open" | "needs_explanation" | "confirmed" | "changed";
  if (answer?.confirmedAt) state = changed ? "changed" : "confirmed";
  else state = needsExplanation && !explained ? "needs_explanation" : "open";
  return { needsExplanation, explained, changed, state, snapshot: snap };
}

function summarize(allocations: Positions, answers: { commitmentId: string; explanation: string | null; confirmedAt: Date | null; snapshot: Prisma.JsonValue }[]) {
  const all = allocations.flatMap((a) => a.commitments);
  const states = all.map((c) => questionState(c, answers.find((x) => x.commitmentId === c.id)).state);
  const confirmed = states.filter((s) => s === "confirmed").length;
  const status = all.length === 0 ? "no_commitments" : confirmed === all.length ? "complete" : answers.length ? "in_progress" : "not_started";
  return {
    status,
    questions: all.length,
    confirmed,
    shortfalls: all.filter((c) => !c.met).length,
    unexplained: all.filter((c, i) => !c.met && states[i] !== "confirmed" && !answers.find((x) => x.commitmentId === c.id)?.explanation?.trim()).length,
    changed: states.filter((s) => s === "changed").length,
  };
}

/**
 * Which position the year's questions are measured on. Once the fiscal year has ended, it's
 * the position at its year end; while it's open, today's position (and it says so).
 */
function basisFor(fiscalYear: number, month: number, day: number, now = new Date()) {
  const yearEnd = new Date(Date.UTC(fiscalYear, month - 1, day));
  const ended = yearEnd.getTime() < now.getTime();
  return { yearEnd, basis: ended ? ("fiscal_year_end" as const) : ("today" as const), asOf: ended ? yearEnd : undefined };
}

async function answersFor(commitmentIds: string[], fiscalYear: number) {
  return prisma.commitmentAnswer.findMany({ where: { fiscalYear, commitmentId: { in: commitmentIds } } });
}

/** Status for every visible CDE (AMIS tab, Overview). */
complianceQuestionsRouter.get("/", async (req, res) => {
  const fiscalYear = Number(req.query.year) || new Date().getFullYear();
  const orgs = await visibleCdes(req);
  const out = [];
  for (const o of orgs) {
    const b = basisFor(fiscalYear, o.fiscalYearEndMonth, o.fiscalYearEndDay);
    const allocations = await commitmentPositionsFor(o.id, b.asOf);
    const answers = await answersFor(allocations.flatMap((a) => a.commitments.map((c) => c.id)), fiscalYear);
    out.push({ organization: { id: o.id, name: o.legalName }, basis: b.basis, yearEnd: b.yearEnd, canEdit: canWrite(req, o.id), ...summarize(allocations, answers) });
  }
  res.json({ fiscalYear, organizations: out });
});

async function names(ids: (string | null)[]) {
  const users = await prisma.user.findMany({ where: { id: { in: ids.filter((x): x is string => !!x) } }, select: { id: true, firstName: true, lastName: true, email: true } });
  return new Map(users.map((u) => [u.id, [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email]));
}

async function detail(req: Request, orgId: string, fiscalYear: number) {
  const org = await prisma.organization.findFirst({ where: { id: orgId, organizationType: "cde" }, select: { id: true, legalName: true, fiscalYearEndMonth: true, fiscalYearEndDay: true } });
  if (!org) return null;
  const b = basisFor(fiscalYear, org.fiscalYearEndMonth, org.fiscalYearEndDay);
  const allocations = await commitmentPositionsFor(orgId, b.asOf);
  const answers = await answersFor(allocations.flatMap((a) => a.commitments.map((c) => c.id)), fiscalYear);
  const who = await names(answers.flatMap((a) => [a.confirmedById, a.updatedById]));
  return {
    organization: { id: org.id, name: org.legalName },
    fiscalYear,
    basis: b.basis,
    yearEnd: b.yearEnd,
    canEdit: canWrite(req, orgId),
    ...summarize(allocations, answers),
    allocations: allocations.map((a) => ({
      id: a.id,
      round: a.round,
      status: a.status,
      undatedQlicis: a.undatedQlicis,
      questions: a.commitments.map((c) => {
        const ans = answers.find((x) => x.commitmentId === c.id);
        return {
          commitmentId: c.id,
          metric: c.metric,
          label: c.label,
          targetPercent: c.targetPercent,
          sourceNote: c.sourceNote,
          percent: c.percent,
          met: c.met,
          shortfall: c.shortfall,
          qualifyingDollars: c.qualifyingDollars,
          totalDollars: c.totalDollars,
          unknownDeals: c.unknownDeals,
          explanation: ans?.explanation ?? "",
          confirmedAt: ans?.confirmedAt ?? null,
          confirmedBy: ans?.confirmedById ? who.get(ans.confirmedById) ?? null : null,
          updatedAt: ans?.updatedAt ?? null,
          ...questionState(c, ans),
        };
      }),
    })),
  };
}

complianceQuestionsRouter.get("/:orgId/:year", async (req, res) => {
  const fiscalYear = Number(req.params.year);
  if (!Number.isInteger(fiscalYear) || !canRead(req, req.params.orgId)) return res.status(404).json({ error: "Not found" });
  const d = await detail(req, req.params.orgId, fiscalYear);
  if (!d) return res.status(404).json({ error: "Not found" });
  res.json(d);
});

const answerSchema = z.object({
  explanation: z.string().max(4000).optional(),
  // true confirms the calculated position; false withdraws a confirmation.
  confirm: z.boolean().optional(),
});

complianceQuestionsRouter.put("/:orgId/:year/:commitmentId", async (req, res) => {
  const { orgId, commitmentId } = req.params;
  const fiscalYear = Number(req.params.year);
  if (!Number.isInteger(fiscalYear) || !canRead(req, orgId)) return res.status(404).json({ error: "Not found" });
  if (!canWrite(req, orgId)) return res.status(403).json({ error: "You can't answer this CDE's compliance questions." });
  const body = answerSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues[0]?.message ?? "Invalid request" });

  const org = await prisma.organization.findFirst({ where: { id: orgId, organizationType: "cde" }, select: { fiscalYearEndMonth: true, fiscalYearEndDay: true } });
  if (!org) return res.status(404).json({ error: "Not found" });
  const allocations = await commitmentPositionsFor(orgId, basisFor(fiscalYear, org.fiscalYearEndMonth, org.fiscalYearEndDay).asOf);
  const c = allocations.flatMap((a) => a.commitments).find((x) => x.id === commitmentId);
  if (!c) return res.status(404).json({ error: "Commitment not found" });

  const before = await prisma.commitmentAnswer.findUnique({ where: { commitmentId_fiscalYear: { commitmentId, fiscalYear } } });
  const explanation = body.data.explanation !== undefined ? body.data.explanation.trim() || null : before?.explanation ?? null;

  let confirmedAt = before?.confirmedAt ?? null;
  let confirmedById = before?.confirmedById ?? null;
  let snapshot: Prisma.InputJsonValue | undefined = (before?.snapshot ?? undefined) as Prisma.InputJsonValue | undefined;
  if (body.data.confirm === true) {
    const blockers: string[] = [];
    if (c.percent === null) blockers.push("There are no QLICI dollars under this allocation yet, so there's no position to confirm.");
    if (!c.met && !explanation) blockers.push("This commitment is short of its target. Explain the shortfall before confirming.");
    if (blockers.length) return res.status(422).json({ error: "Can't confirm yet.", blockers });
    confirmedAt = new Date();
    confirmedById = req.user!.id;
    snapshot = snapshotOf(c) as unknown as Prisma.InputJsonValue;
  } else if (body.data.confirm === false) {
    confirmedAt = null;
    confirmedById = null;
  } else if (before?.confirmedAt && explanation !== before.explanation) {
    // Editing a confirmed answer's explanation reopens it.
    confirmedAt = null;
    confirmedById = null;
  }

  const saved = await prisma.commitmentAnswer.upsert({
    where: { commitmentId_fiscalYear: { commitmentId, fiscalYear } },
    create: { commitmentId, fiscalYear, explanation, confirmedAt, confirmedById, snapshot, updatedById: req.user!.id },
    update: { explanation, confirmedAt, confirmedById, snapshot, updatedById: req.user!.id },
  });
  await recordAuditEvent(req, {
    objectType: "commitment_answer",
    objectId: saved.id,
    action: body.data.confirm === true ? "confirm" : body.data.confirm === false ? "unconfirm" : "update",
    beforeData: before ?? undefined,
    afterData: saved,
  });
  res.json(await detail(req, orgId, fiscalYear));
});
