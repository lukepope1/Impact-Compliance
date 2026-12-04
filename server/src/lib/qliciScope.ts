import type { Prisma } from "@prisma/client";
import type { AuthedUser } from "../types/express";

/**
 * Which QLICIs a user's loan totals should count. On a multi-CDE deal each CDE holds only its
 * own notes, so a CDE user's totals count notes made through its own participation. Impact
 * and QALICB users see the whole deal.
 */
export function qliciScopeFor(user: AuthedUser): Prisma.QliciWhereInput {
  const cdeOrgIds = user.memberships.filter((m) => m.roleCode.startsWith("cde_")).map((m) => m.organizationId);
  const seesWholeDeal = user.memberships.some((m) => !m.roleCode.startsWith("cde_"));
  if (seesWholeDeal || cdeOrgIds.length === 0) return {};
  return { cdeParticipation: { cdeOrganizationId: { in: cdeOrgIds } } };
}
