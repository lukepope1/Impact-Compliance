import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { requireDealAccess, requireRoleOnDealOrg } from "../middleware/auth";
import { canAccessDocument, orgTypeMap } from "../lib/documentAccess";
import { generatePeriods, computeIsOverdue, computeDisplayStatus, type DueRule } from "../lib/deadlineEngine";
import { recomputeDealDeadlines } from "../lib/deadlineSweep";
import { generateInstancesFor } from "../lib/requirementGeneration";
import { submissionsRouter } from "./submissions";
import { reviewsRouter } from "./reviews";
import { commentsRouter } from "./comments";

export const requirementInstancesRouter = Router({ mergeParams: true });

requirementInstancesRouter.use("/:instanceId/submissions", submissionsRouter);
requirementInstancesRouter.use("/:instanceId/review", reviewsRouter);
requirementInstancesRouter.use("/:instanceId/comments", commentsRouter);

/**
 * Applies the overdue/upcoming recompute for this deal (also run on a real interval
 * sweep across every deal — see lib/deadlineSweep.ts and the scheduler wired up in
 * index.ts) and returns the fresh rows. Running it here too means a page load always
 * shows current status even mid-interval, not just after the next sweep tick.
 */
requirementInstancesRouter.get("/", requireDealAccess, async (req, res) => {
  await recomputeDealDeadlines(req.params.dealId);

  const instances = await prisma.requirementInstance.findMany({
    where: { dealId: req.params.dealId },
    include: {
      requirementDefinition: { select: { title: true, category: true, severity: true } },
      responsibleParty: { select: { legalName: true, partyRole: true } },
    },
    orderBy: [{ dueDate: "asc" }],
  });

  res.json(instances);
});

const REVIEW_QUEUE_STATUS: Record<string, string> = { impact: "submitted", cde: "impact_approved" };

/** Pending-review worklist for either stage — I-01/C-03 in the wireframes. */
requirementInstancesRouter.get("/review-queue", requireDealAccess, async (req, res) => {
  const stage = req.query.stage === "cde" ? "cde" : "impact";
  const instances = await prisma.requirementInstance.findMany({
    where: { dealId: req.params.dealId, status: REVIEW_QUEUE_STATUS[stage] as never },
    include: {
      requirementDefinition: { select: { title: true, category: true, severity: true } },
      responsibleParty: { select: { legalName: true, partyRole: true } },
    },
    orderBy: [{ dueDate: "asc" }],
  });
  res.json(instances);
});

requirementInstancesRouter.get("/:instanceId", requireDealAccess, async (req, res) => {
  const instance = await prisma.requirementInstance.findUnique({
    where: { id: req.params.instanceId },
    include: {
      requirementDefinition: { include: { sources: { include: { sourceDocument: true } } } },
      responsibleParty: { select: { legalName: true, partyRole: true } },
      submissions: {
        orderBy: { submissionVersion: "desc" },
        include: { documents: { include: { document: { include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } } } } } },
      },
    },
  });
  if (!instance || instance.dealId !== req.params.dealId) return res.status(404).json({ error: "Requirement instance not found" });
  // A source's document is named for everyone, but linked only for users who may open it.
  const orgIds = req.user!.memberships.map((m) => m.organizationId);
  const types = await orgTypeMap(orgIds);
  const sources = [];
  for (const s of instance.requirementDefinition.sources) {
    const doc = s.sourceDocument;
    const visible = doc && doc.status !== "deleted" && (await canAccessDocument(doc, orgIds, types));
    sources.push({ ...s, sourceDocument: visible ? { id: doc.id, title: doc.title, documentType: doc.documentType, currentVersion: doc.currentVersion } : null });
  }
  res.json({ ...instance, requirementDefinition: { ...instance.requirementDefinition, sources } });
});

/**
 * Generates requirement_instances for a published requirement definition across the
 * deal's compliance window. Idempotent — the DB's unique constraint on
 * (requirement_definition_id, responsible_party_id, reporting_period_start,
 * reporting_period_end, due_date) means re-running this after periods change just fills
 * in new ones, it never duplicates existing instances.
 */
requirementInstancesRouter.post(
  "/generate/:requirementDefinitionId",
  requireRoleOnDealOrg("impact_super_admin", "impact_compliance_manager"),
  async (req, res) => {
    const def = await prisma.requirementDefinition.findUnique({ where: { id: req.params.requirementDefinitionId } });
    if (!def || def.dealId !== req.params.dealId) return res.status(404).json({ error: "Requirement definition not found" });
    if (def.status !== "published") return res.status(409).json({ error: "Only published requirement definitions generate instances" });

    const deal = await prisma.deal.findUnique({ where: { id: req.params.dealId } });
    if (!deal) return res.status(404).json({ error: "Deal not found" });
    if (!deal.complianceStartDate || !deal.complianceEndDate) {
      return res.status(422).json({ error: "Deal is missing compliance start/end dates — set them before generating instances" });
    }

    let result;
    try {
      result = await generateInstancesFor(def, deal);
    } catch (e) {
      return res.status(422).json({ error: (e as Error).message });
    }
    const { periodsConsidered, partiesConsidered, created } = result;

    await recordAuditEvent(req, {
      dealId: deal.id,
      objectType: "requirement_definition",
      objectId: def.id,
      action: "generate_instances",
      afterData: { periodsConsidered, partiesConsidered, created },
    });

    res.status(201).json({ periodsConsidered, created });
  }
);

const requestSchema = z.object({ responseDays: z.number().int().positive().default(5) });

/** on_request requirements have no scheduled due date — this creates the instance the moment it's actually asked for. */
requirementInstancesRouter.post(
  "/request/:requirementDefinitionId",
  requireRoleOnDealOrg("impact_super_admin", "impact_compliance_manager", "impact_analyst"),
  async (req, res) => {
    const def = await prisma.requirementDefinition.findUnique({ where: { id: req.params.requirementDefinitionId } });
    if (!def || def.dealId !== req.params.dealId) return res.status(404).json({ error: "Requirement definition not found" });
    if (def.cadence !== "on_request") return res.status(409).json({ error: "This requirement is not on_request cadence" });

    const parsed = requestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const requestedAt = new Date();
    const dueDate = new Date(requestedAt);
    dueDate.setUTCDate(dueDate.getUTCDate() + parsed.data.responseDays);

    const instance = await prisma.requirementInstance.create({
      data: {
        dealId: req.params.dealId,
        requirementDefinitionId: def.id,
        definitionVersion: def.version,
        requestedAt,
        dueDate,
        dueDateBasis: { responseDays: parsed.data.responseDays },
        status: "upcoming",
      },
    });

    await recordAuditEvent(req, {
      dealId: req.params.dealId,
      objectType: "requirement_instance",
      objectId: instance.id,
      action: "request",
      afterData: instance,
    });

    res.status(201).json(instance);
  }
);
