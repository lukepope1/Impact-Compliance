import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { requireDealAccess, requireRoleOnDealOrg } from "../middleware/auth";
import { generateInstancesFor } from "../lib/requirementGeneration";
import { recomputeDealDeadlines } from "../lib/deadlineSweep";
import {
  CLOSEOUT_COMMENTS,
  CLOSEOUT_STATUS,
  QALICB_TLR_FIELDS,
  QALICB_TLR_FIELD_SET,
  STATUS_NEEDS_COMMENTS,
  QUESTIONS_TASK_CODE,
  QUESTIONS_TASK_DEFAULT_DAYS,
  ensureQuestionsTask,
  closeoutQeis,
  normaliseFact,
  tlrQuestion,
  type QalicbQuestion,
} from "../lib/qalicbQuestions";

/**
 * The QALICB's questions page: facts for the CDE's TLR and QEI Closeout Report. The QALICB
 * (and Impact) answer; everyone with access to the deal can read. Answers are suggestions
 * that the CDE reviews and saves in its own reports.
 */
export const qalicbQuestionsRouter = Router({ mergeParams: true });

const ANSWER_ROLES = ["impact_super_admin", "impact_compliance_manager", "impact_analyst", "qalicb_admin", "qalicb_contributor"] as const;
const yearSchema = z.coerce.number().int().min(2000).max(2100);

function closeoutQuestions(options: Record<string, string>): QalicbQuestion[] {
  return [
    { fieldCode: CLOSEOUT_STATUS, label: "Status of the business at the end of the seven-year compliance period", kind: "choice", options, help: [], page: 10 },
    {
      fieldCode: CLOSEOUT_COMMENTS,
      label: "If not placed into service or no longer in existence: the legal name of the business(es) and their state",
      kind: "text",
      help: [],
      page: 10,
    },
  ];
}

qalicbQuestionsRouter.get("/", requireDealAccess, async (req, res) => {
  const parsed = yearSchema.safeParse(req.query.year);
  if (!parsed.success) return res.status(400).json({ error: "Invalid year" });
  const year = parsed.data;
  const dealId = req.params.dealId;
  // This year's reminder task, if the deal has one: the questions page completes it.
  await recomputeDealDeadlines(dealId);
  const task = await prisma.requirementInstance.findFirst({
    where: { dealId, requirementDefinition: { requirementCode: QUESTIONS_TASK_CODE }, reportingPeriodEnd: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) } },
    orderBy: { dueDate: "desc" },
    select: { id: true, status: true, dueDate: true, isOverdue: true },
  });
  const [facts, qeis] = await Promise.all([
    prisma.qalicbFact.findMany({ where: { dealId, year: { in: [year, year - 1] } }, include: { answeredBy: { select: { firstName: true, lastName: true, email: true } } } }),
    closeoutQeis(dealId, year),
  ]);
  const answer = (y: number, fieldCode: string, scope = "") => facts.find((f) => f.year === y && f.fieldCode === fieldCode && f.scope === scope);
  const withAnswers = (q: QalicbQuestion, scope = "") => {
    const a = answer(year, q.fieldCode, scope);
    const prior = answer(year - 1, q.fieldCode, scope);
    return { ...q, value: a?.value ?? null, answeredBy: a?.answeredBy ? [a.answeredBy.firstName, a.answeredBy.lastName].filter(Boolean).join(" ") || a.answeredBy.email : null, answeredAt: a?.updatedAt ?? null, lastYear: prior?.value ?? null };
  };
  res.json({
    year,
    task,
    tlrSource: { title: "NMTC TLR Reporting Instructions for AMIS (May 2026, updated June 2026)" },
    sections: QALICB_TLR_FIELDS.map((s) => ({ section: s.section, questions: s.fieldCodes.map((c) => withAnswers(tlrQuestion(c))) })),
    closeouts: qeis.map((q) => ({ ...q, questions: closeoutQuestions(q.options).map((c) => withAnswers(c, q.qeiId)) })),
  });
});

const putSchema = z.object({
  year: yearSchema,
  answers: z.array(z.object({ fieldCode: z.string(), scope: z.string().default(""), value: z.unknown() })).min(1).max(100),
});

qalicbQuestionsRouter.put("/", requireRoleOnDealOrg(...ANSWER_ROLES), async (req, res) => {
  const parsed = putSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid answers" });
  const { year, answers } = parsed.data;
  const dealId = req.params.dealId;
  const qeis = answers.some((a) => a.scope) ? await closeoutQeis(dealId, year) : [];

  const writes: { fieldCode: string; scope: string; value: unknown }[] = [];
  for (const a of answers) {
    let q: QalicbQuestion | undefined;
    if (!a.scope && QALICB_TLR_FIELD_SET.has(a.fieldCode)) q = tlrQuestion(a.fieldCode);
    else if (a.scope) {
      const qei = qeis.find((x) => x.qeiId === a.scope);
      if (!qei) return res.status(400).json({ error: "That QEI's closeout questions aren't open for this deal and year" });
      if (qei.certified) return res.status(409).json({ error: "That QEI's closeout report was certified in AMIS and can't change" });
      q = closeoutQuestions(qei.options).find((c) => c.fieldCode === a.fieldCode);
    }
    if (!q) return res.status(400).json({ error: `Unknown question: ${a.fieldCode}` });
    if (a.value === null || a.value === "") {
      writes.push({ fieldCode: a.fieldCode, scope: a.scope, value: null });
      continue;
    }
    const n = normaliseFact(q, a.value);
    if ("error" in n) return res.status(400).json({ error: n.error });
    writes.push({ fieldCode: a.fieldCode, scope: a.scope, value: n.value });
  }

  await prisma.$transaction(async (tx) => {
    for (const w of writes) {
      const where = { dealId_year_fieldCode_scope: { dealId, year, fieldCode: w.fieldCode, scope: w.scope } };
      if (w.value === null) await tx.qalicbFact.deleteMany({ where: { dealId, year, fieldCode: w.fieldCode, scope: w.scope } });
      else
        await tx.qalicbFact.upsert({
          where,
          create: { dealId, year, fieldCode: w.fieldCode, scope: w.scope, value: w.value as object, answeredById: req.user!.id },
          update: { value: w.value as object, answeredById: req.user!.id },
        });
    }
  });

  // Comments are needed for the two negative statuses (closeout guidance p.10): say so
  // rather than refuse, since the QALICB may save the status first and the comments next.
  const facts = await prisma.qalicbFact.findMany({ where: { dealId, year, fieldCode: { in: [CLOSEOUT_STATUS, CLOSEOUT_COMMENTS] } } });
  const missingComments = facts
    .filter((f) => f.fieldCode === CLOSEOUT_STATUS && STATUS_NEEDS_COMMENTS.has(String(f.value)))
    .filter((f) => !facts.some((c) => c.fieldCode === CLOSEOUT_COMMENTS && c.scope === f.scope)).length;

  await recordAuditEvent(req, { dealId, objectType: "qalicb_fact", action: "qalicb_fact.answered", afterData: { year, written: writes.filter((w) => w.value !== null).length, cleared: writes.filter((w) => w.value === null).length } });
  res.json({ ok: true, missingComments });
});

const taskSchema = z.object({ dueDays: z.number().int().min(1).max(179).default(QUESTIONS_TASK_DEFAULT_DAYS) });

/** Adds the yearly reminder task to the deal (once) and creates its instances. */
qalicbQuestionsRouter.post("/task", requireRoleOnDealOrg("impact_super_admin", "impact_compliance_manager"), async (req, res) => {
  const parsed = taskSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Give the due date as 1–179 days after year end" });
  const deal = await prisma.deal.findUnique({ where: { id: req.params.dealId } });
  if (!deal) return res.status(404).json({ error: "Deal not found" });
  if (!deal.complianceStartDate || !deal.complianceEndDate) {
    return res.status(422).json({ error: "Deal is missing compliance start/end dates — set them before adding the task" });
  }
  const { def, created } = await ensureQuestionsTask(deal.id, req.user!.id, parsed.data.dueDays);
  // Only years still ahead: a task added mid-deal shouldn't open overdue for years already reported.
  const today = new Date();
  const result = await generateInstancesFor(def, deal, { dueOnOrAfter: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) });
  await recordAuditEvent(req, { dealId: deal.id, objectType: "requirement_definition", objectId: def.id, action: created ? "qalicb_questions_task.added" : "generate_instances", afterData: { ...result, dueRule: def.dueRule } });
  res.status(created ? 201 : 200).json({ definitionId: def.id, alreadyExisted: !created, ...result });
});
