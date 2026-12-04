import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type InviteResult, type Organization, type OrganizationMembers } from "../../api/client";
import { humanize } from "../../utils/format";
import { useAuth } from "../../auth/AuthContext";

const ROLE_HELP: Record<string, string> = {
  cde_admin: "Reviews and approves, edits the CDE's own deal data and records",
  cde_reviewer: "Reviews and approves submissions, enters TLR data",
  cde_viewer: "Read-only",
  qalicb_admin: "Submits evidence and answers for the business",
  qalicb_contributor: "Prepares evidence and answers",
  impact_super_admin: "Everything, including making other super admins",
  impact_compliance_manager: "Runs deals and compliance; manages organizations and people",
  impact_analyst: "Works deals and compliance; no admin access",
};

/** CDE and QALICB organizations, and the people in each: create one, invite people, resend invites. */
export default function Organizations() {
  const { orgId } = useParams();
  const navigate = useNavigate();
  const [orgs, setOrgs] = useState<Organization[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function loadOrgs() {
    Promise.all([api.listOrganizations("cde"), api.listOrganizations("qalicb")])
      .then(([c, q]) => setOrgs([...c, ...q]))
      .catch((e) => setError(String(e.message ?? e)));
  }
  useEffect(loadOrgs, []);

  return (
    <main>
      <p className="muted">CDEs and QALICBs on the platform. Add a CDE here or from a deal&apos;s setup, then invite its people. Each person gets a one-time link to set a password.</p>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="d-grid cols-2 gap-12 items-start">
        <div>
          <NewOrganizationForm
            onCreated={(o) => {
              loadOrgs();
              navigate(`/impact/admin/organizations/${o.id}`);
            }}
          />
          <div className="card">
            <h2 className="mt-0">Organizations</h2>
            {!orgs && <p className="muted is-loading">Loading…</p>}
            {(["cde", "qalicb"] as const).map((type) => (
              <div key={type}>
                <h3>{type === "cde" ? "CDEs" : "QALICBs"}</h3>
                <ul className="m-0">
                  {orgs?.filter((o) => o.organizationType === type).map((o) => (
                    <li key={o.id}>
                      {o.id === orgId ? <strong>{o.legalName}</strong> : <Link to={`/impact/admin/organizations/${o.id}`}>{o.legalName}</Link>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div>{orgId ? <OrganizationPeople key={orgId} orgId={orgId} /> : <p className="muted card">Choose an organization to see and invite its people.</p>}</div>
      </div>
    </main>
  );
}

/** Creates a CDE or QALICB organization. Also used inline in deal setup's Add CDE row. */
export function NewOrganizationForm({ onCreated, fixedType, compact }: { onCreated: (o: Organization) => void; fixedType?: "cde" | "qalicb"; compact?: boolean }) {
  const [form, setForm] = useState<{ organizationType: "cde" | "qalicb"; legalName: string; displayName: string; fyeMonth: string; fyeDay: string }>({ organizationType: fixedType ?? "cde", legalName: "", displayName: "", fyeMonth: "12", fyeDay: "31" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.legalName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const o = await api.createOrganization({
        organizationType: form.organizationType as "cde" | "qalicb",
        legalName: form.legalName.trim(),
        displayName: form.displayName.trim() || null,
        fiscalYearEndMonth: Number(form.fyeMonth),
        fiscalYearEndDay: Number(form.fyeDay),
      });
      setForm({ ...form, legalName: "", displayName: "" });
      onCreated(o);
    } catch (err) {
      setError(String((err as Error).message ?? err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={compact ? "d-flex gap-8 items-end flex-wrap mt-12" : "card form-stack"} onSubmit={submit}>
      {!compact && <h2 className="mt-0">New organization</h2>}
      {error && <div className="alert alert-error basis-full">{error}</div>}
      {!fixedType && (
        <label>
          Type
          <select value={form.organizationType} onChange={(e) => setForm({ ...form, organizationType: e.target.value as "cde" | "qalicb" })}>
            <option value="cde">CDE</option>
            <option value="qalicb">QALICB</option>
          </select>
        </label>
      )}
      <label>
        Legal name
        <input required minLength={2} value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} placeholder="e.g. Locus Impact Investing" />
      </label>
      <label>
        Short name (optional)
        <input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} placeholder="e.g. Locus" />
      </label>
      <label>
        Fiscal year end
        <span className="d-flex gap-8">
          <select aria-label="Fiscal year end month" value={form.fyeMonth} onChange={(e) => setForm({ ...form, fyeMonth: e.target.value })}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i + 1}>{new Date(Date.UTC(2001, i, 1)).toLocaleString(undefined, { month: "short", timeZone: "UTC" })}</option>
            ))}
          </select>
          <input aria-label="Fiscal year end day" type="number" min={1} max={31} value={form.fyeDay} onChange={(e) => setForm({ ...form, fyeDay: e.target.value })} style={{ width: 70 }} />
        </span>
      </label>
      <button type="submit" disabled={busy}>{busy ? "Creating…" : fixedType === "cde" ? "Create CDE" : "Create organization"}</button>
    </form>
  );
}

export function OrganizationPeople({ orgId, canDisable = true }: { orgId: string; canDisable?: boolean }) {
  const { user: me } = useAuth();
  const [data, setData] = useState<OrganizationMembers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", roleCode: "" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<{ email: string; r: InviteResult; kind?: "invite" | "reset" } | null>(null);

  function load() {
    api
      .getOrganizationMembers(orgId)
      .then((d) => {
        setData(d);
        setForm((f) => ({ ...f, roleCode: f.roleCode || (d.allowedRoles.includes("impact_analyst") ? "impact_analyst" : d.allowedRoles[1] || d.allowedRoles[0] || "") }));
      })
      .catch((e) => setError(String(e.message ?? e)));
  }
  useEffect(load, [orgId]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await api.inviteToOrganization(orgId, form);
      setResult({ email: form.email, r });
      setForm({ ...form, firstName: "", lastName: "", email: "" });
      load();
    } catch (err) {
      setError(String((err as Error).message ?? err));
    } finally {
      setBusy(false);
    }
  }
  async function sendReset(userId: string, email: string) {
    setError(null);
    try {
      const r = await api.sendPasswordReset(orgId, userId);
      setResult({ email, kind: "reset", r: { inviteUrl: r.resetUrl, expiresAt: r.expiresAt, emailStatus: r.emailStatus } });
    } catch (err) {
      setError(String((err as Error).message ?? err));
    }
  }
  async function act(label: string, question: string, run: () => Promise<unknown>) {
    if (!window.confirm(question)) return;
    setError(null);
    setResult(null);
    try {
      await run();
      setNotice(label);
      load();
    } catch (err) {
      setError(String((err as Error).message ?? err));
    }
  }
  async function resend(userId: string, email: string) {
    setError(null);
    try {
      setResult({ email, r: await api.resendInvite(orgId, userId) });
      load();
    } catch (err) {
      setError(String((err as Error).message ?? err));
    }
  }

  if (!data) return error ? <div className="alert alert-error">{error}</div> : <p className="muted is-loading card">Loading…</p>;
  const fmt = (s: string | null) => (s ? new Date(s).toLocaleDateString() : "—");
  return (
    <>
      <div className="card">
        <h2 className="mt-0">{data.organization.legalName}</h2>
        <p className="muted text-sm">
          {data.organization.organizationType === "cde" ? "CDE" : data.organization.organizationType === "qalicb" ? "QALICB" : "Impact Marketplace"} · fiscal year ends {data.organization.fiscalYearEndMonth}/{data.organization.fiscalYearEndDay}
        </p>
        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}
        {result && <InviteResultNotice email={result.email} r={result.r} kind={result.kind} />}
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Person</th><th>Role</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.membershipId}>
                  <td>{[m.firstName, m.lastName].filter(Boolean).join(" ") || "—"}<div className="muted text-sm">{m.email}</div></td>
                  <td>{humanize(m.roleCode)}</td>
                  <td>
                    {m.userStatus === "active"
                      ? `Active${m.lastLoginAt ? ` · last sign-in ${fmt(m.lastLoginAt)}` : ""}`
                      : m.userStatus === "invited"
                        ? m.invite && new Date(m.invite.expiresAt) > new Date() && !m.invite.revoked
                          ? `Invited ${fmt(m.invite.sentAt)} · link expires ${fmt(m.invite.expiresAt)}`
                          : "Invite expired"
                        : humanize(m.userStatus)}
                  </td>
                  <td>
                    {m.userStatus === "invited" && <button type="button" onClick={() => resend(m.userId, m.email)}>Resend invite</button>}
                    {m.userStatus === "active" && <button type="button" onClick={() => sendReset(m.userId, m.email)}>Send password reset</button>}
                    {m.userId !== me?.id && <span className="d-flex gap-8 flex-wrap mt-4">
                      {!canDisable ? null : m.userStatus === "disabled" ? (
                        <button type="button" className="btn-secondary" onClick={() => act(`Re-enabled ${m.email}.`, `Re-enable ${m.email}? They can sign in again.`, () => api.enableMember(orgId, m.userId))}>Re-enable</button>
                      ) : (
                        <button type="button" className="btn-secondary" onClick={() => act(`Disabled ${m.email}.`, `Disable ${m.email}? They are signed out at once and can't sign in to any organization until re-enabled.`, () => api.disableMember(orgId, m.userId))}>Disable</button>
                      )}
                      <button type="button" className="btn-secondary" onClick={() => act(`Removed ${m.email} from ${data.organization.legalName}.`, `Remove ${m.email} from ${data.organization.legalName}? They lose access to its deals. Inviting them again restores it.`, () => api.removeMember(orgId, m.userId))}>Remove</button>
                    </span>}
                  </td>
                </tr>
              ))}
              {data.members.length === 0 && <tr><td className="state-cell" colSpan={4}>No one yet. Invite the first person below.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {data.allowedRoles.length > 0 && (
        <form className="card form-stack" onSubmit={invite}>
          <h2 className="mt-0">Invite a person</h2>
          <div className="d-flex gap-8 flex-wrap">
            <label>First name<input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></label>
            <label>Last name<input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></label>
          </div>
          <label>Email<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>
            Role
            <select value={form.roleCode} onChange={(e) => setForm({ ...form, roleCode: e.target.value })}>
              {data.allowedRoles.map((r) => <option key={r} value={r}>{humanize(r)} — {ROLE_HELP[r] ?? ""}</option>)}
            </select>
          </label>
          <button type="submit" disabled={busy}>{busy ? "Inviting…" : "Send invite"}</button>
          <p className="text-sm muted m-0">They get an email with a link to set a password, valid for 7 days and usable once. Every invite is recorded in the audit log.</p>
        </form>
      )}
    </>
  );
}

function InviteResultNotice({ email, r, kind = "invite" }: { email: string; r: InviteResult; kind?: "invite" | "reset" }) {
  const what = kind === "reset" ? "password reset link" : "invite";
  const [copied, setCopied] = useState(false);
  if (r.addedExistingUser && !r.inviteUrl) {
    return <div className="alert alert-success">{email} already had an account, so they were added here and can sign in with their existing password.</div>;
  }
  return (
    <div className={`alert ${r.emailStatus === "sent" ? "alert-success" : "alert-warning"}`}>
      {r.emailStatus === "sent" ? <>{kind === "reset" ? "Password reset link" : "Invite"} emailed to {email}.</> : <>Email isn&apos;t set up here, so the {what} wasn&apos;t emailed. Send {email} this link yourself:</>}
      <div className="d-flex gap-8 items-center mt-8">
        <input readOnly value={r.inviteUrl ?? ""} onFocus={(e) => e.target.select()} className="flex-1" aria-label={kind === "reset" ? "Password reset link" : "Invite link"} />
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(r.inviteUrl ?? "").then(() => setCopied(true));
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <div className="text-sm mt-4">Works once, until {r.expiresAt ? (kind === "reset" ? new Date(r.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : new Date(r.expiresAt).toLocaleDateString()) : "it expires"}. Anyone with the link can set this account&apos;s password, so send it only to {email}.</div>
    </div>
  );
}
