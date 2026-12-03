import type { PrismaClient } from "@prisma/client";
import { STANDARD_OBLIGATIONS, occurrences } from "../src/lib/cdeObligations";

/**
 * Demo CDE-level obligations for the review environment: the standard templates for the
 * demo CDE, with completions recorded for most past periods and the latest advisory board
 * meeting left missing, so the Overview's risk watch has a real example (as in the concept).
 *
 * Invented demo data. No-ops once any CDE obligation exists, so it never touches real rules.
 */
export async function seedDemoObligations(prisma: PrismaClient) {
  if ((await prisma.cdeObligation.count()) > 0) return { skipped: "obligations already exist" };
  const cde = await prisma.organization.findFirst({ where: { organizationType: "cde", legalName: { startsWith: "Enterprise Financial" } } });
  if (!cde) return { skipped: "demo CDE not found" };
  const allocations = await prisma.allocation.findMany({ where: { allocateeOrganizationId: cde.id } });

  const startDate = new Date("2025-01-01");
  const now = new Date();
  let rules = 0;
  let completions = 0;
  for (const t of STANDARD_OBLIGATIONS) {
    const targets = t.perAllocation ? allocations.map((a) => ({ id: a.id, suffix: ` · ${a.round}` })) : [{ id: null as string | null, suffix: "" }];
    for (const target of targets) {
      const rule = await prisma.cdeObligation.create({
        data: {
          organizationId: cde.id,
          allocationId: target.id,
          kind: t.kind,
          title: t.title + target.suffix,
          frequencyMonths: t.frequencyMonths,
          dueOffsetDays: t.dueOffsetDays,
          startDate,
          ownerLabel: t.ownerLabel,
          basis: t.basis,
        },
      });
      rules++;
      const past = occurrences(rule, cde.fiscalYearEndMonth, cde.fiscalYearEndDay, now);
      for (const [i, o] of past.entries()) {
        // Leave the most recent advisory board meeting unrecorded: the concept's
        // "no minutes on file" example.
        if (t.kind === "advisory_board" && i === past.length - 1) continue;
        await prisma.cdeObligationCompletion.create({
          data: {
            obligationId: rule.id,
            periodEnd: o.periodEnd,
            completedOn: new Date(Math.min(o.dueDate.getTime(), now.getTime()) - 7 * 86_400_000),
            note: "Demo completion",
          },
        });
        completions++;
      }
    }
  }
  return { rules, completions };
}
