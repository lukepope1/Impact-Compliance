import crypto from "crypto";
import type { Request } from "express";
import { prisma } from "./prisma";
import { sendEmail, type EmailResult } from "./email";

/** How long an invite link works. A resend issues a fresh one. */
export const INVITE_DAYS = 7;
/** How long a password reset link works: short, since it can take over an existing account. */
export const RESET_HOURS = 1;
/** Minimum length for a password set from an invite or reset link. */
export const MIN_PASSWORD_LENGTH = 12;

export type LinkPurpose = "invite" | "password_reset";

export const hashInviteToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/**
 * Where links point. APP_URL when set (a deployment); otherwise the browser origin the
 * request came from, which is the client's own address both locally and when the server
 * serves the built client; CLIENT_ORIGIN as the last resort.
 */
function appBaseUrl(req: Request) {
  const base = process.env.APP_URL ?? req.get("origin") ?? process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
  return base.replace(/\/+$/, "");
}

/** Creates a one-time link for a user, revoking any earlier unused link for the same purpose. */
async function issueLink(req: Request, userId: string, purpose: LinkPurpose, expiresAt: Date) {
  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.userInvite.updateMany({ where: { userId, purpose, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  const link = await prisma.userInvite.create({
    data: { userId, purpose, tokenHash: hashInviteToken(token), expiresAt, createdById: req.user?.id ?? null },
  });
  const path = purpose === "invite" ? "accept-invite" : "reset-password";
  return { link, url: `${appBaseUrl(req)}/${path}?token=${encodeURIComponent(token)}` };
}

/**
 * Issues a new invite link for a user and emails it. The link is also returned so the
 * inviting admin can pass it along when email isn't configured.
 */
export async function issueInvite(req: Request, user: { id: string; email: string; firstName: string | null }, organizationName: string, invitedBy = "Impact Marketplace") {
  const { link, url } = await issueLink(req, user.id, "invite", new Date(Date.now() + INVITE_DAYS * 86_400_000));
  const email: EmailResult = await sendEmail({
    to: user.email,
    subject: `You're invited to the NMTC Compliance platform for ${organizationName}`,
    body: [
      `Hello${user.firstName ? ` ${user.firstName}` : ""},`,
      "",
      `${invitedBy} has invited you to the NMTC Compliance platform as part of ${organizationName}.`,
      `Set your password here (the link works for ${INVITE_DAYS} days and only once):`,
      url,
    ].join("\n"),
  });
  return { inviteId: link.id, inviteUrl: url, expiresAt: link.expiresAt, emailStatus: email.status };
}

/**
 * Issues a password reset link and emails it. Returns the link too, but only an admin-issued
 * reset may show it to the requester: a self-service request must never reveal it.
 */
export async function issuePasswordReset(req: Request, user: { id: string; email: string; firstName: string | null }, requestedBy: "self" | "admin") {
  const { link, url } = await issueLink(req, user.id, "password_reset", new Date(Date.now() + RESET_HOURS * 3_600_000));
  const email: EmailResult = await sendEmail({
    to: user.email,
    subject: "Reset your NMTC Compliance password",
    body: [
      `Hello${user.firstName ? ` ${user.firstName}` : ""},`,
      "",
      requestedBy === "admin"
        ? "Impact Marketplace sent you a link to reset your NMTC Compliance password."
        : "Someone asked to reset the password for this NMTC Compliance account. If it wasn't you, ignore this email and your password stays the same.",
      `Choose a new password here (the link works for ${RESET_HOURS} hour and only once):`,
      url,
    ].join("\n"),
  });
  return { resetId: link.id, resetUrl: url, expiresAt: link.expiresAt, emailStatus: email.status };
}

/** The pending link a raw token belongs to, if it can still be used for that purpose. */
export async function findUsableInvite(token: string, purpose: LinkPurpose = "invite") {
  const invite = await prisma.userInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { user: { include: { memberships: { where: { status: "active" }, include: { organization: true } } } } },
  });
  if (!invite || invite.purpose !== purpose || invite.usedAt || invite.revokedAt || invite.expiresAt < new Date() || invite.user.status === "disabled") return null;
  // A reset is for an account that has been set up; an invite is how one gets set up.
  if (purpose === "password_reset" && invite.user.status !== "active") return null;
  return invite;
}

/**
 * Sets a new password from a link: stores the hash, marks the link used, revokes the user's
 * other outstanding links, activates an invited user, and records the change time so
 * sessions signed before it stop working.
 */
export async function setPasswordFromLink(inviteId: string, userId: string, passwordHash: string) {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash, status: "active", passwordChangedAt: now } }),
    prisma.userInvite.update({ where: { id: inviteId }, data: { usedAt: now } }),
    prisma.userInvite.updateMany({ where: { userId, id: { not: inviteId }, usedAt: null, revokedAt: null }, data: { revokedAt: now } }),
  ]);
}

/** Whether a session token was signed before the user's last password change. */
export function sessionPredatesPasswordChange(issuedAtSeconds: number | undefined, passwordChangedAt: Date | null) {
  if (!passwordChangedAt || issuedAtSeconds === undefined) return false;
  return issuedAtSeconds < Math.floor(passwordChangedAt.getTime() / 1000);
}
