import { Router, type NextFunction, type Request, type Response } from "express";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { recordAuditEvent } from "../lib/audit";
import { requireRole } from "../middleware/auth";
import { issueInvite, issuePasswordReset } from "../lib/invites";

const ADMIN_ROLES = ["impact_super_admin", "impact_compliance_manager"] as const;
/** Organization types Impact can create here, and the roles their people can hold. */
const ROLES_BY_TYPE: Record<string, string[]> = {
  cde: ["cde_admin", "cde_reviewer", "cde_viewer"],
  qalicb: ["qalicb_admin", "qalicb_contributor"],
  impact_marketplace: ["impact_super_admin", "impact_compliance_manager", "impact_analyst"],
};

export const organizationsRouter = Router();

/**
 * Impact admins manage any organization's people. A CDE admin manages their own CDE's
 * people: invite, resend, password reset and remove. Disabling an account stays with
 * Impact, since an account can belong to more than one organization.
 */
function requireOrgAdmin(...alsoImpactRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ms = req.user?.memberships ?? [];
    if (ms.some((m) => (ADMIN_ROLES as readonly string[]).includes(m.roleCode) || alsoImpactRoles.includes(m.roleCode))) return next();
    if (ms.some((m) => m.roleCode === "cde_admin" && m.organizationId === req.params.organizationId)) return next();
    return res.status(403).json({ error: "Insufficient role" });
  };
}
const isImpactAdmin = (req: Request) => Boolean(req.user?.memberships.some((m) => (ADMIN_ROLES as readonly string[]).includes(m.roleCode)));

/**
 * Lightweight lookup list for pickers (deal setup wizard's CDE/party selectors). This
 * returns every active organization regardless of deal — appropriate for the Impact
 * admins who use it to build out a deal's party list, but a cross-tenant directory
 * leak for anyone else (a QALICB or CDE user could otherwise enumerate every other
 * organization on the platform, including competitors). Restricted to the Impact roles
 * that actually drive the pickers this feeds.
 */
organizationsRouter.get(
  "/",
  requireRole("impact_super_admin", "impact_compliance_manager", "impact_analyst"),
  async (req, res) => {
    const type = typeof req.query.type === "string" ? req.query.type : undefined;
    const organizations = await prisma.organization.findMany({
      where: { status: "active", ...(type ? { organizationType: type as never } : {}) },
      orderBy: { legalName: "asc" },
    });
    res.json(organizations);
  }
);

const renameSchema = z.object({
  legalName: z.string().trim().min(2).max(200),
  displayName: z.string().trim().max(200).optional().nullable(),
});

/**
 * Renames an organization.
 *
 * Unlike almost everything else in this app, this is not deal-scoped: an organization's
 * legal name is one row shared by every deal it appears on, so a correction here changes
 * how that CDE reads everywhere at once. That is usually the point — a misspelled or
 * since-renamed CDE should be fixed once, not per deal — but it makes this a heavier action
 * than the per-deal fields beside it, so it is limited to Impact's two admin roles rather
 * than every Impact user, and the audit entry records both names.
 *
 * Deliberately does not touch organizationType or status: changing what an organization
 * *is*, or retiring it, are different operations with different consequences for the deals
 * referencing it.
 */
organizationsRouter.patch(
  "/:organizationId",
  requireRole("impact_super_admin", "impact_compliance_manager"),
  async (req, res) => {
    const parsed = renameSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const existing = await prisma.organization.findUnique({ where: { id: req.params.organizationId } });
    if (!existing) return res.status(404).json({ error: "Organization not found" });

    const updated = await prisma.organization.update({
      where: { id: existing.id },
      data: {
        legalName: parsed.data.legalName,
        ...(parsed.data.displayName === undefined ? {} : { displayName: parsed.data.displayName || null }),
      },
    });

    await recordAuditEvent(req, {
      objectType: "organization",
      objectId: updated.id,
      action: "rename",
      beforeData: { legalName: existing.legalName, displayName: existing.displayName },
      afterData: { legalName: updated.legalName, displayName: updated.displayName },
    });

    res.json(updated);
  }
);

const createSchema = z.object({
  organizationType: z.enum(["cde", "qalicb"]),
  legalName: z.string().trim().min(2).max(200),
  displayName: z.string().trim().max(200).optional().nullable(),
  fiscalYearEndMonth: z.number().int().min(1).max(12).default(12),
  fiscalYearEndDay: z.number().int().min(1).max(31).default(31),
});

/**
 * Creates a CDE (or QALICB) organization so it can be added to deals. Impact's two admin
 * roles only, like renaming. A name that matches an existing organization of the same type,
 * ignoring case, is refused so the pickers don't fill with duplicates.
 */
organizationsRouter.post("/", requireRole(...ADMIN_ROLES), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const d = parsed.data;
  const daysInMonth = new Date(Date.UTC(2001, d.fiscalYearEndMonth, 0)).getUTCDate();
  if (d.fiscalYearEndDay > daysInMonth) return res.status(400).json({ error: "That fiscal year end isn't a real date" });

  const duplicate = await prisma.organization.findFirst({
    where: { organizationType: d.organizationType, legalName: { equals: d.legalName, mode: "insensitive" } },
  });
  if (duplicate) return res.status(409).json({ error: `${duplicate.legalName} already exists`, organizationId: duplicate.id });

  const org = await prisma.organization.create({
    data: {
      organizationType: d.organizationType,
      legalName: d.legalName,
      displayName: d.displayName || null,
      fiscalYearEndMonth: d.fiscalYearEndMonth,
      fiscalYearEndDay: d.fiscalYearEndDay,
    },
  });
  await recordAuditEvent(req, { objectType: "organization", objectId: org.id, action: "create", afterData: org });
  res.status(201).json(org);
});

/** The organization and its people, with each person's invite state. */
organizationsRouter.get("/:organizationId/members", requireOrgAdmin("impact_analyst"), async (req, res) => {
  const org = await prisma.organization.findUnique({ where: { id: req.params.organizationId } });
  if (!org) return res.status(404).json({ error: "Organization not found" });
  const memberships = await prisma.organizationMembership.findMany({
    where: { organizationId: org.id, status: "active" },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          status: true,
          lastLoginAt: true,
          invites: { orderBy: { createdAt: "desc" }, take: 1, select: { expiresAt: true, usedAt: true, revokedAt: true, createdAt: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  res.json({
    organization: org,
    allowedRoles: ROLES_BY_TYPE[org.organizationType] ?? [],
    members: memberships.map((m) => {
      const inv = m.user.invites[0];
      return {
        membershipId: m.id,
        roleCode: m.roleCode,
        membershipStatus: m.status,
        userId: m.user.id,
        email: m.user.email,
        firstName: m.user.firstName,
        lastName: m.user.lastName,
        userStatus: m.user.status,
        lastLoginAt: m.user.lastLoginAt,
        invite: inv ? { sentAt: inv.createdAt, expiresAt: inv.expiresAt, accepted: !!inv.usedAt, revoked: !!inv.revokedAt } : null,
      };
    }),
  });
});

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  roleCode: z.string(),
});

/**
 * Invites a person into the organization. A new email becomes an invited user with no
 * password and gets a one-time link to set one. An email that already has an account just
 * gains the membership; it keeps its existing password and gets no link.
 */
organizationsRouter.post("/:organizationId/invites", requireOrgAdmin(), async (req, res) => {
  const parsed = inviteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const org = await prisma.organization.findUnique({ where: { id: req.params.organizationId } });
  if (!org) return res.status(404).json({ error: "Organization not found" });
  const allowed = ROLES_BY_TYPE[org.organizationType];
  if (!allowed) return res.status(422).json({ error: "People can't be invited to this kind of organization here" });
  if (!allowed.includes(parsed.data.roleCode)) return res.status(400).json({ error: `Role must be one of: ${allowed.join(", ")}` });
  if (parsed.data.roleCode === "impact_super_admin" && !req.user?.memberships.some((m) => m.roleCode === "impact_super_admin")) {
    return res.status(403).json({ error: "Only a super admin can make someone a super admin" });
  }
  const { email, firstName, lastName, roleCode } = parsed.data;

  const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, include: { memberships: true } });
  if (existing) {
    if (existing.status === "disabled") return res.status(409).json({ error: `${existing.email}'s account is disabled. Re-enable it first.` });
    existing.memberships = existing.memberships.filter((m) => m.status === "active");
    if (existing.memberships.some((m) => m.organizationId === org.id && m.roleCode === roleCode)) {
      return res.status(409).json({ error: `${existing.email} already has that role at ${org.legalName}` });
    }
    // One portal per user: the portal a user lands in comes from their roles, so mixing
    // an Impact or QALICB account with CDE roles would split it across portals.
    const prefix = roleCode.split("_")[0];
    if (existing.memberships.some((m) => !m.roleCode.startsWith(prefix + "_"))) {
      return res.status(409).json({ error: `${existing.email} already has an account in another portal. Use a different email.` });
    }
    const membership = await prisma.organizationMembership.upsert({
      where: { organizationId_userId_roleCode: { organizationId: org.id, userId: existing.id, roleCode: roleCode as never } },
      create: { organizationId: org.id, userId: existing.id, roleCode: roleCode as never },
      update: { status: "active" },
    });
    await recordAuditEvent(req, { objectType: "organization_membership", objectId: membership.id, action: "add_existing_user", afterData: { organizationId: org.id, userId: existing.id, roleCode } });
    // An invited user who never finished gets a fresh link; an active user signs in as usual.
    const invite = existing.status === "invited" ? await issueInvite(req, existing, org.legalName, isImpactAdmin(req) ? undefined : `A colleague at ${org.legalName}`) : null;
    return res.status(201).json({ userId: existing.id, addedExistingUser: true, ...(invite ?? {}) });
  }

  const user = await prisma.user.create({
    data: {
      externalAuthSubject: `local|${crypto.randomUUID()}`,
      email,
      firstName,
      lastName,
      status: "invited",
      memberships: { create: { organizationId: org.id, roleCode: roleCode as never } },
    },
  });
  const invite = await issueInvite(req, user, org.legalName, isImpactAdmin(req) ? undefined : `A colleague at ${org.legalName}`);
  await recordAuditEvent(req, {
    objectType: "user",
    objectId: user.id,
    action: "invite",
    afterData: { email, firstName, lastName, organizationId: org.id, roleCode, expiresAt: invite.expiresAt, emailStatus: invite.emailStatus },
  });
  res.status(201).json({ userId: user.id, addedExistingUser: false, ...invite });
});

/** Sends a fresh invite link to someone who hasn't set a password yet; the old link stops working. */
organizationsRouter.post("/:organizationId/invites/:userId/resend", requireOrgAdmin(), async (req, res) => {
  const membership = await prisma.organizationMembership.findFirst({
    where: { organizationId: req.params.organizationId, userId: req.params.userId },
    include: { organization: true, user: true },
  });
  if (!membership) return res.status(404).json({ error: "That person isn't in this organization" });
  if (membership.user.status !== "invited") return res.status(409).json({ error: "This person has already set a password" });
  const invite = await issueInvite(req, membership.user, membership.organization.legalName, isImpactAdmin(req) ? undefined : `A colleague at ${membership.organization.legalName}`);
  await recordAuditEvent(req, { objectType: "user", objectId: membership.user.id, action: "resend_invite", afterData: { expiresAt: invite.expiresAt, emailStatus: invite.emailStatus } });
  res.json(invite);
});

/**
 * Sends a password reset link to someone in this organization who has already set up their
 * account. The link is returned to the admin as well, for when email isn't configured.
 */
organizationsRouter.post("/:organizationId/members/:userId/password-reset", requireOrgAdmin(), async (req, res) => {
  const membership = await prisma.organizationMembership.findFirst({
    where: { organizationId: req.params.organizationId, userId: req.params.userId, status: "active" },
    include: { user: true },
  });
  if (!membership) return res.status(404).json({ error: "That person isn't in this organization" });
  if (membership.user.status === "invited") return res.status(409).json({ error: "This person hasn't set a password yet. Resend their invite instead." });
  if (membership.user.status !== "active") return res.status(409).json({ error: "This account is disabled" });
  const r = await issuePasswordReset(req, membership.user, "admin");
  await recordAuditEvent(req, { objectType: "user", objectId: membership.user.id, action: "password_reset_sent", afterData: { requestedBy: "admin", expiresAt: r.expiresAt, emailStatus: r.emailStatus } });
  res.json(r);
});

/**
 * Loads a current member for a disable/enable/remove action and applies the guards: nobody
 * acts on their own account, only a super admin acts on a super admin, and the platform
 * always keeps at least one active super admin.
 */
async function memberForAction(req: Request, res: Response, opts: { dropsSuperAdmin: boolean }) {
  const { organizationId, userId } = req.params;
  const memberships = await prisma.organizationMembership.findMany({ where: { organizationId, userId, status: "active" }, include: { user: true, organization: true } });
  if (memberships.length === 0) {
    res.status(404).json({ error: "That person isn't in this organization" });
    return null;
  }
  const user = memberships[0].user;
  if (userId === req.user?.id) {
    res.status(409).json({ error: "You can't do this to your own account" });
    return null;
  }
  const targetIsSuperAdmin = await prisma.organizationMembership.count({ where: { userId, status: "active", roleCode: "impact_super_admin" } });
  if (targetIsSuperAdmin && !req.user?.memberships.some((m) => m.roleCode === "impact_super_admin")) {
    res.status(403).json({ error: "Only a super admin can change a super admin's access" });
    return null;
  }
  if (targetIsSuperAdmin && opts.dropsSuperAdmin) {
    const others = await prisma.organizationMembership.count({
      where: { roleCode: "impact_super_admin", status: "active", userId: { not: userId }, user: { status: "active" } },
    });
    if (others === 0) {
      res.status(409).json({ error: "This is the last active super admin. Make someone else a super admin first." });
      return null;
    }
  }
  return { user, memberships, organization: memberships[0].organization };
}

/** Disables the account: it can't sign in, existing sessions stop working, and open links are cancelled. Applies across every organization the person belongs to. */
organizationsRouter.post("/:organizationId/members/:userId/disable", requireRole(...ADMIN_ROLES), async (req, res) => {
  const m = await memberForAction(req, res, { dropsSuperAdmin: true });
  if (!m) return;
  if (m.user.status === "disabled") return res.status(409).json({ error: "This account is already disabled" });
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: m.user.id }, data: { status: "disabled" } }),
    prisma.userInvite.updateMany({ where: { userId: m.user.id, usedAt: null, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  await recordAuditEvent(req, { objectType: "user", objectId: m.user.id, action: "disable", beforeData: { status: m.user.status }, afterData: { status: "disabled" } });
  res.json({ userStatus: "disabled" });
});

/** Re-enables a disabled account. Someone who never set a password goes back to invited and needs a fresh invite. */
organizationsRouter.post("/:organizationId/members/:userId/enable", requireRole(...ADMIN_ROLES), async (req, res) => {
  const m = await memberForAction(req, res, { dropsSuperAdmin: false });
  if (!m) return;
  if (m.user.status !== "disabled") return res.status(409).json({ error: "This account isn't disabled" });
  const status = m.user.passwordHash ? "active" : "invited";
  await prisma.user.update({ where: { id: m.user.id }, data: { status } });
  await recordAuditEvent(req, { objectType: "user", objectId: m.user.id, action: "enable", beforeData: { status: "disabled" }, afterData: { status } });
  res.json({ userStatus: status });
});

/**
 * Removes the person from this organization (their memberships here become inactive, kept
 * for history). Their account and other organizations are untouched; with no organization
 * left they can no longer sign in. Inviting them again restores the membership.
 */
organizationsRouter.delete("/:organizationId/members/:userId", requireOrgAdmin(), async (req, res) => {
  const m = await memberForAction(req, res, { dropsSuperAdmin: true });
  if (!m) return;
  await prisma.organizationMembership.updateMany({ where: { organizationId: m.organization.id, userId: m.user.id, status: "active" }, data: { status: "inactive" } });
  const remaining = await prisma.organizationMembership.count({ where: { userId: m.user.id, status: "active" } });
  if (remaining === 0) {
    await prisma.userInvite.updateMany({ where: { userId: m.user.id, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  await recordAuditEvent(req, {
    objectType: "organization_membership",
    objectId: m.memberships[0].id,
    action: "remove",
    beforeData: { organizationId: m.organization.id, userId: m.user.id, roles: m.memberships.map((x) => x.roleCode) },
    afterData: { status: "inactive", otherOrganizations: remaining },
  });
  res.json({ removed: true, otherOrganizations: remaining });
});
