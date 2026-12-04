import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, type InviteInfo } from "../api/client";
import { useAuth } from "./AuthContext";
import { portalForRole } from "./Login";

/** The page an invite link opens: set a password, then sign in. Works without being signed in. */
export default function AcceptInvite() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { login } = useAuth();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("This link is missing its invite code. Open the link from your invite email again.");
      return;
    }
    api.getInvite(token).then(setInfo).catch((e) => setError(String(e.message ?? e)));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!info) return;
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.acceptInvite(token, password);
      const user = await login(info.email, password);
      navigate(portalForRole(user.memberships[0]?.roleCode ?? ""), { replace: true });
    } catch (err) {
      setError(String((err as Error).message ?? err));
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 460, marginTop: 40 }}>
      <div className="card form-stack form-stack--narrow">
        <h1 className="mt-0">Set your password</h1>
        {error && <div className="alert alert-error">{error}</div>}
        {!info && !error && <p className="muted is-loading">Checking your invite…</p>}
        {info && (
          <form className="form-stack" onSubmit={submit}>
            <p className="m-0">
              Welcome{info.firstName ? `, ${info.firstName}` : ""}. You&apos;re joining {info.organizations.join(", ") || "the NMTC Compliance platform"} as <strong>{info.email}</strong>.
            </p>
            <label>
              Password
              <input type="password" autoComplete="new-password" required minLength={info.minPasswordLength} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label>
              Confirm password
              <input type="password" autoComplete="new-password" required minLength={info.minPasswordLength} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
            <p className="text-sm muted m-0">At least {info.minPasswordLength} characters.</p>
            <button type="submit" disabled={busy}>{busy ? "Setting password…" : "Set password and sign in"}</button>
          </form>
        )}
        <p className="text-sm m-0"><Link to="/login">Back to sign in</Link></p>
      </div>
    </main>
  );
}
