import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { signAccessToken, verifyAccessToken } from "../lib/authTokens";
import { findUsableInvite, issuePasswordReset, MIN_PASSWORD_LENGTH, sessionPredatesPasswordChange, setPasswordFromLink } from "../lib/invites";
import { recordAuditEvent } from "../lib/audit";

export const authRouter = Router();

/**
 * Credential-stuffing / brute-force guard. Keyed on IP (express-rate-limit's default) so
 * it can't be used to lock a legitimate user out by hammering their email from elsewhere;
 * the login route already gives a generic error either way, so this only slows down
 * automated guessing, not a single mistyped password.
 *
 * Both numbers are configurable because the production-appropriate value (10 per 15
 * minutes) is far too tight for local development and demos: one person signing in and
 * out across the four seeded accounts trips it in a couple of minutes, and a whole team
 * behind one office IP shares a single budget — so a few people fumbling passwords locks
 * out everyone else.
 *
 * The defaults stay strict rather than keying off NODE_ENV, matching how the rest of this
 * codebase fails closed (see scanner.ts, which never silently reports "clean"): a
 * deployment that forgets to set anything gets the safe limit, and loosening it has to be
 * a deliberate act. server/.env sets a development value — see docs/LOCAL_DEV.md.
 */
const LOGIN_RATE_LIMIT = Number(process.env.LOGIN_RATE_LIMIT ?? 10);
const LOGIN_RATE_WINDOW_MINUTES = Number(process.env.LOGIN_RATE_WINDOW_MINUTES ?? 15);

const loginLimiter = rateLimit({
  windowMs: LOGIN_RATE_WINDOW_MINUTES * 60 * 1000,
  limit: LOGIN_RATE_LIMIT,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Try again in a few minutes." },
});

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

authRouter.post("/login", loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    include: { memberships: { where: { status: "active" }, include: { organization: true } } },
  });

  // Same generic error whether the email doesn't exist or the password is wrong — do not
  // let a login attempt reveal which accounts exist.
  const genericError = { error: "Invalid email or password" };

  if (!user || user.status !== "active" || !user.passwordHash || user.memberships.length === 0) {
    return res.status(401).json(genericError);
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) return res.status(401).json(genericError);

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  const token = signAccessToken({ sub: user.id, email: user.email });

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      memberships: user.memberships.map((m) => ({
        organizationId: m.organizationId,
        organizationName: m.organization.legalName,
        organizationType: m.organization.organizationType,
        roleCode: m.roleCode,
      })),
    },
  });
});

authRouter.get("/me", async (req, res) => {
  const authHeader = req.header("authorization");
  if (!authHeader?.startsWith("Bearer ")) return res.status(401).json({ error: "Not authenticated" });

  try {
    const payload = verifyAccessToken(authHeader.slice("Bearer ".length));
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { memberships: { where: { status: "active" }, include: { organization: true } } },
    });
    if (!user || user.status !== "active" || user.memberships.length === 0) return res.status(401).json({ error: "Not authenticated" });
    if (sessionPredatesPasswordChange(payload.iat, user.passwordChangedAt)) return res.status(401).json({ error: "Your password was changed. Sign in again." });

    res.json({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      memberships: user.memberships.map((m) => ({
        organizationId: m.organizationId,
        organizationName: m.organization.legalName,
        organizationType: m.organization.organizationType,
        roleCode: m.roleCode,
      })),
    });
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
});

/** What the set-password page shows. Says only whether the link works, not why it doesn't. */
authRouter.get("/invite/:token", loginLimiter, async (req, res) => {
  const invite = await findUsableInvite(req.params.token);
  if (!invite) return res.status(404).json({ error: "This invite link is invalid, expired or already used. Ask Impact Marketplace to send a new one." });
  res.json({
    email: invite.user.email,
    firstName: invite.user.firstName,
    organizations: invite.user.memberships.map((m) => m.organization.legalName),
    minPasswordLength: MIN_PASSWORD_LENGTH,
  });
});

const acceptSchema = z.object({ token: z.string().min(10), password: z.string().min(MIN_PASSWORD_LENGTH).max(200) });

/** Sets the password from an invite link, uses up the link and activates the account. */
authRouter.post("/accept-invite", loginLimiter, async (req, res) => {
  const parsed = acceptSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: `Choose a password of at least ${MIN_PASSWORD_LENGTH} characters` });
  const invite = await findUsableInvite(parsed.data.token);
  if (!invite) return res.status(404).json({ error: "This invite link is invalid, expired or already used. Ask Impact Marketplace to send a new one." });
  await setPasswordFromLink(invite.id, invite.userId, await bcrypt.hash(parsed.data.password, 10));
  res.json({ email: invite.user.email });
});

const forgotSchema = z.object({ email: z.string().trim().email() });
const FORGOT_REPLY = { message: "If that email has an account, a link to reset the password is on its way. It works for one hour." };

/**
 * Self-service reset request. Always gives the same reply, whether or not the email has an
 * account, so it can't be used to discover who is on the platform. The link goes only to the
 * account's own inbox; it is never returned here.
 */
authRouter.post("/forgot-password", loginLimiter, async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a valid email address" });
  const user = await prisma.user.findFirst({ where: { email: { equals: parsed.data.email, mode: "insensitive" } } });
  if (user && user.status === "active" && user.passwordHash) {
    const r = await issuePasswordReset(req, user, "self");
    await recordAuditEvent(req, { objectType: "user", objectId: user.id, action: "password_reset_requested", afterData: { requestedBy: "self", expiresAt: r.expiresAt, emailStatus: r.emailStatus } });
  }
  res.json(FORGOT_REPLY);
});

const LINK_GONE = "This reset link is invalid, expired or already used. Ask for a new one from the sign-in page.";

/** What the reset page shows. Says only whether the link works. */
authRouter.get("/reset/:token", loginLimiter, async (req, res) => {
  const link = await findUsableInvite(req.params.token, "password_reset");
  if (!link) return res.status(404).json({ error: LINK_GONE });
  res.json({ email: link.user.email, firstName: link.user.firstName, minPasswordLength: MIN_PASSWORD_LENGTH });
});

/** Sets a new password from a reset link. Signs the user out of every existing session. */
authRouter.post("/reset-password", loginLimiter, async (req, res) => {
  const parsed = acceptSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: `Choose a password of at least ${MIN_PASSWORD_LENGTH} characters` });
  const link = await findUsableInvite(parsed.data.token, "password_reset");
  if (!link) return res.status(404).json({ error: LINK_GONE });
  await setPasswordFromLink(link.id, link.userId, await bcrypt.hash(parsed.data.password, 10));
  await recordAuditEvent(req, { objectType: "user", objectId: link.userId, action: "password_reset_completed", afterData: { linkId: link.id } });
  res.json({ email: link.user.email });
});
