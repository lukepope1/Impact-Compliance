import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, type ResetInfo } from "../api/client";
import { useAuth } from "./AuthContext";
import { portalForRole } from "./Login";

/** "Forgot password?": asks for an email and always gives the same reply. */
export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setReply((await api.forgotPassword(email.trim())).message);
    } catch (err) {
      setError(String((err as Error).message ?? err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 460, marginTop: 40 }}>
      <div className="card form-stack form-stack--narrow">
        <h1 className="mt-0">Reset your password</h1>
        {error && <div className="alert alert-error">{error}</div>}
        {reply ? (
          <div className="alert alert-success">{reply}</div>
        ) : (
          <form className="form-stack" onSubmit={submit}>
            <p className="m-0">Enter the email you sign in with. We&apos;ll send a link to choose a new password.</p>
            <label>
              Email
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <button type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
          </form>
        )}
        <p className="text-sm muted m-0">No email? Ask Impact Marketplace to send you a reset link.</p>
        <p className="text-sm m-0"><Link to="/login">Back to sign in</Link></p>
      </div>
    </main>
  );
}

/** The page a reset link opens: choose a new password, then sign in. */
export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { login, logout } = useAuth();
  const [info, setInfo] = useState<ResetInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("This link is missing its reset code. Open the link from your email again.");
      return;
    }
    api.getPasswordReset(token).then(setInfo).catch((e) => setError(String(e.message ?? e)));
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
      await api.resetPassword(token, password);
      // Whoever was signed in on this browser is signed out by the change; sign in fresh.
      logout();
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
        <h1 className="mt-0">Choose a new password</h1>
        {error && <div className="alert alert-error">{error}</div>}
        {!info && !error && <p className="muted is-loading">Checking your link…</p>}
        {info && (
          <form className="form-stack" onSubmit={submit}>
            <p className="m-0">For <strong>{info.email}</strong>. Setting a new password signs this account out everywhere else.</p>
            <label>
              New password
              <input type="password" autoComplete="new-password" required minLength={info.minPasswordLength} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label>
              Confirm new password
              <input type="password" autoComplete="new-password" required minLength={info.minPasswordLength} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>
            <p className="text-sm muted m-0">At least {info.minPasswordLength} characters.</p>
            <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save password and sign in"}</button>
          </form>
        )}
        <p className="text-sm m-0">
          <Link to="/forgot-password">Request a new link</Link> · <Link to="/login">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}
