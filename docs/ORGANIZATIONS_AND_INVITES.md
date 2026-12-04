# Setting up CDEs and inviting people

Impact's super admins and compliance managers set up new CDEs (and QALICBs) and invite their people in the app.

## Creating a CDE

There are two places to create one:

- **Organizations** (Impact sidebar) → New organization. Pick the type (CDE or QALICB), then enter the legal name, an optional short name and the fiscal year end. CDE deadlines, such as the annual AMIS report 180 days after fiscal year end, are measured from that date.
- **Deal setup** → Parties & CDEs → "CDE not listed? Create it". This creates the CDE and selects it in the Add CDE picker, so it can be added to the deal at once.

A name matching an existing organization of the same type is refused, ignoring case. Each creation is audited.

## Inviting people

Go to Organizations → the CDE → Invite a person. Enter their name and email and pick a role:

| Role | Can |
|---|---|
| CDE admin | Review and approve, edit the CDE's own deal data and CDE-level records |
| CDE reviewer | Review and approve submissions, enter TLR data |
| CDE viewer | Read only |

QALICB organizations offer QALICB admin and QALICB contributor.

What happens next depends on whether the email already has an account:

- **New email:** the person is created with the status "invited" and no password. They're emailed a one-time link to set a password. The link works for 7 days and only once. They can't sign in until they've set a password. After that they land in their own portal.
- **Email with an account in the same portal:** the person is just added to the organization. They keep their password, and no link is sent.
- **Email with an account in another portal** (e.g. an Impact user being added to a CDE): refused. A user's portal comes from their roles, so one account can't span portals.

**When email isn't configured** (no SMTP settings, as in local development), the invite isn't emailed. Impact sees the link on screen with a Copy button and passes it on. Anyone with the link can set that account's password, so send it only to the person invited.

**Resend invite** issues a new link and cancels the old one. It's only available until the person has set a password. The organization's people list shows each person's status: active with their last sign-in, invited with the link's expiry, or invite expired.

Only a SHA-256 hash of each invite token is stored (`user_invites`). Invite creation, resends and membership additions are audited. The invite lookup and accept endpoints share the login rate limit.

Passwords set from an invite must be at least 12 characters.

## Configuration

`APP_URL` sets the address invite links point to, e.g. `https://compliance.example.com`. Without it, links use the address the inviting admin's browser is on, then `CLIENT_ORIGIN`.

## Admin tab

The Impact sidebar has an **Admin** tab, shown only to super admins and compliance managers (analysts don’t see it).

- **Organizations & people** (`/impact/admin/organizations`): CDEs and QALICBs and their people. Old `/impact/organizations` links redirect here.
- **Impact team** (`/impact/admin/team`): Impact Marketplace’s own staff. Invite colleagues as analyst, compliance manager or super admin. Only a super admin can make someone a super admin. The demo Impact account (`compliance@impactmarketplace.com`) is a demo super admin as well as compliance manager.

## Disabling and removing people

Each person on an organization’s list has **Disable** (or **Re-enable**) and **Remove**. Both ask for confirmation and are written to the audit log. Both take effect at once: the person’s open sessions stop working.

- **Disable** locks the whole account, in every organization. They can’t sign in and their open links are cancelled. **Re-enable** restores it (someone who never set a password goes back to invited).
- **Remove** takes the person out of this organization only. The membership is kept as inactive for history, and the person drops off the list. With no organization left they can’t sign in. Inviting them again restores the membership; their password is unchanged.
- Guards: you can’t disable or remove yourself; only a super admin can disable or remove a super admin; the last active super admin can’t be disabled or removed. A disabled account must be re-enabled before it can be invited again.

## CDE admins manage their own team

A CDE admin (`cde_admin`) gets a **Team** page in the CDE portal (`/cde/team`) for each CDE they administer. There they can invite colleagues as CDE admin, reviewer or viewer, resend invites, send password resets and remove people from their CDE. The invite email says a colleague at that CDE invited them.

Limits, enforced on the server (`requireOrgAdmin` in `server/src/routes/organizations.ts`):

- only their own CDE; any other organization is refused (403);
- CDE roles only;
- no disabling or re-enabling accounts, and no creating organizations; those stay with Impact, since an account can belong to more than one organization;
- reviewers and viewers can’t see or manage the team.

## Password reset

- **Self-service:** "Forgot password?" on the sign-in page asks for an email. The reply is the same whether or not the email has an account, so it cannot be used to find out who is on the platform. The link goes only to that inbox.
- **Sent by Impact:** on Organizations, an admin clicks "Send password reset" next to an active person. The link is emailed and also shown on screen, for when email is not set up.
- A reset link works once, for one hour. Sending a new one cancels the old one. Someone who has not accepted their invite gets "Resend invite" instead.
- Setting a new password signs the account out of every other session.
- Requests, admin sends and completed resets are written to the audit log.

## Not yet built

- a real identity provider in place of the local password login
