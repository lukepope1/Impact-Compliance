import { useEffect, useState } from "react";
import { api, type TlrSignOffStatus } from "../../api/client";

/**
 * The compliance officer's sign-off on a deal's TLR for a year, required before the workbook
 * is generated. The server compares a fingerprint of the workbook contents, so any change to
 * the data after sign-off shows here as "changed since sign-off".
 *
 * `refreshKey` changes whenever the editor saves, so the state is re-checked after edits.
 */
export default function TlrSignOff({ dealId, year, refreshKey, onChange }: { dealId: string; year: number; refreshKey?: unknown; onChange?: () => void }) {
  const [status, setStatus] = useState<TlrSignOffStatus | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => api.getTlrSignOff(dealId, year).then(setStatus).catch((e) => setError(String(e.message ?? e)));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealId, year, refreshKey]);

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setNote("");
      await load();
      onChange?.();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  if (!status) return <div className="card">{error ? <div className="alert alert-error">{error}</div> : <p className="muted is-loading">Loading…</p>}</div>;
  const when = (iso: string) => new Date(iso).toLocaleString();

  return (
    <div className="card">
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <h2 className="m-0">Sign-off</h2>
        {status.state === "current" && <span className="badge badge-success">Signed off</span>}
        {status.state === "stale" && <span className="badge badge-warning">Changed since sign-off</span>}
        {status.state === "none" && <span className="badge badge-neutral">Not signed off</span>}
      </div>
      <p className="text-sm muted">
        A compliance officer approves the {year} TLR as it stands before the workbook is generated. Any change to the data afterwards needs a new sign-off.
      </p>
      {error && <div className="alert alert-error">{error}</div>}

      {status.latest && (
        <p className="text-sm">
          {status.state === "current" ? "Signed off" : "Last signed off"} by <strong>{status.latest.signedBy ?? "unknown"}</strong> on {when(status.latest.signedAt)}
          {" "}({status.latest.cellCount} values){status.latest.note ? ` — “${status.latest.note}”` : ""}.
          {status.state === "stale" && " The data has changed since then."}
        </p>
      )}

      {status.state !== "current" && status.blockers.length > 0 && (
        <div className="alert alert-warning">
          <strong>Before it can be signed off:</strong>
          <ul className="mb-0">{status.blockers.slice(0, 12).map((b) => <li key={b}>{b}</li>)}</ul>
          {status.blockers.length > 12 && <div className="text-sm">…and {status.blockers.length - 12} more.</div>}
        </div>
      )}

      {status.canSignOff ? (
        status.state === "current" ? (
          <button className="btn-secondary" disabled={busy} onClick={() => act(() => api.withdrawTlrSignOff(dealId, year))}>Withdraw sign-off</button>
        ) : (
          <div className="btn-row items-end">
            <label className="flex-1">
              Note (optional)
              <input value={note} maxLength={1000} placeholder="e.g. Reviewed against the closing binder" onChange={(e) => setNote(e.target.value)} />
            </label>
            <button disabled={busy || status.blockers.length > 0} onClick={() => act(() => api.signOffTlr(dealId, year, note.trim() || null))}>
              {status.state === "stale" ? "Sign off again" : "Sign off"} ({status.cellCount} values{status.warnings ? `, ${status.warnings} ${status.warnings === 1 ? "warning" : "warnings"}` : ""})
            </button>
          </div>
        )
      ) : (
        status.state !== "current" && <p className="text-sm muted mb-0">Sign-off is done by a compliance officer (Impact compliance manager or super admin, or the CDE's admin).</p>
      )}

      {status.history.length > 1 && (
        <details className="mt-8">
          <summary className="text-sm">History</summary>
          <ul className="text-sm">
            {status.history.map((h) => (
              <li key={h.id}>
                {when(h.signedAt)} — {h.signedBy ?? "unknown"}
                {h.note ? ` (“${h.note}”)` : ""}
                {h.withdrawnAt ? `; withdrawn or superseded ${when(h.withdrawnAt)}${h.withdrawnBy ? ` by ${h.withdrawnBy}` : ""}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
