import crypto from "crypto";
import type { Request } from "express";
import { prisma } from "./prisma";
import { sendEmail, type EmailResult } from "./email";

/** How long an invite link works. A resend issues a fresh one. */
export const INVITE_DAYS = 7;
/** Minimum length for a password set from an invite. */
export const MIN_PASSWORD_LENGTH = 12;

export const hashInviteToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/**
 * Where invite links point. APP_URL when set (a deployment); otherwise the browser origin
 * the inviting admin is using, which is the client's own address both locally and when the
 * server serves the built client; CLIENT_ORIGIN as the last resort.
 */
function appBaseUrl(req: Request) {
  const base = process.env.APP_URL ?? req.get("origin") ?? process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
  return base.replace(/\/+$/, "");
}

/**
 * Issues a new invite link for a user, revoking any earlier unused one, and emails it. The
 * link is also returned so the inviting admin can pass it along when email isn't configured.
 */
export async function issueInvite(req: Request, user: { id: string; email: string; firstName: string | null }, organizationName: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.userInvite.updateMany({ where: { userId: user.id, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  const invite = await prisma.userInvite.create({
    data: {
      userId: user.id,
      tokenHash: hashInviteToken(token),
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      createdById: req.user!.id,
    },
  });
  const inviteUrl = `${appBaseUrl(req)}/accept-invite?token=${encodeURIComponent(token)}`;
  const email: EmailResult = await sendEmail({
    to: user.email,
    subject: `You're invited to the NMTC Compliance platform for ${organizationName}`,
    body: [
      `Hello${user.firstName ? ` ${user.firstName}` : ""},`,
      "",
      `Impact Marketplace has invited you to the NMTC Compliance platform as part of ${organizationName}.`,
      `Set your password here (the link works for ${INVITE_DAYS} days and only once):`,
      inviteUrl,
    ].join("\n"),
  });
  return { inviteId: invite.id, inviteUrl, expiresAt: invite.expiresAt, emailStatus: email.status };
}

/** The pending invite a raw token belongs to, if it can still be used. */
export async function findUsableInvite(token: string) {
  const invite = await prisma.userInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { user: { include: { memberships: { where: { status: "active" }, include: { organization: true } } } } },
  });
  if (!invite || invite.usedAt || invite.revokedAt || invite.expiresAt < new Date() || invite.user.status === "disabled") return null;
  return invite;
}
