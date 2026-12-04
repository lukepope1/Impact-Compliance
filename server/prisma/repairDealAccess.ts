import type { PrismaClient } from "@prisma/client";

/**
 * Deals created through the app before creation granted Impact access have no access row
 * for Impact, so Impact staff get "No access to this deal" on a deal they made. Gives each
 * such deal, when its creator belongs to an Impact organization, that organization's
 * impact_manager access. Idempotent: deals that already have it are left alone.
 */
export async function repairImpactDealAccess(prisma: PrismaClient) {
  const deals = await prisma.deal.findMany({
    where: { organizationAccess: { none: { dealRole: "impact_manager" } }, createdById: { not: null } },
    select: { id: true, dealCode: true, createdBy: { select: { memberships: { select: { organization: { select: { id: true, organizationType: true } } } } } } },
  });
  const repaired: string[] = [];
  for (const d of deals) {
    const org = d.createdBy?.memberships.map((m) => m.organization).find((o) => o.organizationType === "impact_marketplace");
    if (!org) continue;
    await prisma.dealOrganizationAccess.create({
      data: { dealId: d.id, organizationId: org.id, dealRole: "impact_manager", canViewSharedEvidence: true, canSubmit: true, canReview: true, canApprove: true, canExport: true },
    });
    repaired.push(d.dealCode);
  }
  return { repaired };
}
