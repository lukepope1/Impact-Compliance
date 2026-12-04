import type { Deal, RequirementDefinition } from "@prisma/client";
import { prisma } from "./prisma";
import { generatePeriods, computeIsOverdue, computeDisplayStatus, type DueRule } from "./deadlineEngine";

/**
 * Creates the instances a published requirement definition calls for across the deal's
 * compliance period, one per responsible party (or one deal-level instance when it names
 * no party roles). Idempotent: existing instances are matched on (definition, party,
 * period, due date) and left alone. `dueOnOrAfter` skips periods already due before that date. Throws if the cadence and due rule can't produce periods.
 */
export async function generateInstancesFor(def: RequirementDefinition, deal: Deal, opts: { dueOnOrAfter?: Date } = {}) {
  const periods = generatePeriods(def.cadence, def.dueRule as unknown as DueRule, deal.complianceStartDate!, deal.complianceEndDate!).filter(
    (p) => !opts.dueOnOrAfter || p.dueDate.getTime() >= opts.dueOnOrAfter.getTime()
  );
  const responsibleParties = def.appliesToPartyRoles.length
    ? await prisma.dealParty.findMany({ where: { dealId: deal.id, partyRole: { in: def.appliesToPartyRoles as never[] } } })
    : [null]; // no party-role restriction — a single deal-level instance

  // Prisma's compound-unique where input rejects `null` for a nullable column (Postgres
  // unique indexes don't treat NULLs as equal, so Prisma won't let you query by one) —
  // upsert() can't express "match responsiblePartyId IS NULL", so find-then-create by hand.
  let created = 0;
  for (const party of responsibleParties) {
    for (const period of periods) {
      const existing = await prisma.requirementInstance.findFirst({
        where: {
          requirementDefinitionId: def.id,
          responsiblePartyId: party?.id ?? null,
          reportingPeriodStart: period.periodStart,
          reportingPeriodEnd: period.periodEnd,
          dueDate: period.dueDate,
        },
      });
      if (existing) continue;
      await prisma.requirementInstance.create({
        data: {
          dealId: deal.id,
          requirementDefinitionId: def.id,
          definitionVersion: def.version,
          responsiblePartyId: party?.id,
          reportingPeriodStart: period.periodStart,
          reportingPeriodEnd: period.periodEnd,
          dueDate: period.dueDate,
          dueDateBasis: { generatedFrom: def.dueRule, at: new Date().toISOString() },
          status: computeDisplayStatus("not_due", period.dueDate, new Date()) as never,
          isOverdue: computeIsOverdue(period.dueDate, "not_due", new Date()),
        },
      });
      created++;
    }
  }
  return { periodsConsidered: periods.length, partiesConsidered: responsibleParties.length, created };
}
