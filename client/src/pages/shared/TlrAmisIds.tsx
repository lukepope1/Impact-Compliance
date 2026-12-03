import { useEffect, useState } from "react";
import { api, ApiError, type TlrAmisIds as Ids, type TlrAmisResultsPreview } from "../../api/client";

/**
 * After the workbook is uploaded, AMIS assigns each note a record number ("TLRP-…") and each
 * draw an AMIS Number, and reports a Result per row. This panel records them — read from the
 * workbook AMIS returns, or typed in — so next year's TLR updates those records rather than
 * creating duplicates. Identifiers belong to the note and the draw, not the year.
 */
export default function TlrAmisIds({ dealId, year, canEdit }: { dealId: string; year: number; canEdit: boolean }) {
  const [ids, setIds] = useState<Ids | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<TlrAmisResultsPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftQ, setDraftQ] = useState<Record<string, string>>({});
  const [draftD, setDraftD] = useState<Record<string, string>>({});

  const load = () => api.getTlrAmisIds(dealId, year).then(setIds).catch((e) => setError(String(e.message ?? e)));
  useEffect(() => {
    load();
    setPreview(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealId, year]);

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setError(null);
    setBlockers([]);
    setNotice(null);
    try {
      return await fn();
    } catch (e) {
      setError(String((e as Error).message ?? e));
      if (e instanceof ApiError) setBlockers(e.blockers);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    if (!file) return;
    const p = await run(() => api.readTlrAmisResults(dealId, year, file, false));
    if (p) setPreview(p);
  }

  async function apply() {
    if (!file) return;
    const p = await run(() => api.readTlrAmisResults(dealId, year, file, true));
    if (p) {
      const recorded = p.notes.filter((n) => n.change === "new").length + p.disbursements.filter((d) => d.change === "new").length;
      setNotice(`Recorded ${recorded} new ${recorded === 1 ? "identifier" : "identifiers"} and ${p.results.length} row ${p.results.length === 1 ? "result" : "results"} from ${p.fileName ?? "the file"}.`);
      setPreview(null);
      setFile(null);
      load();
    }
  }

  function startEditing() {
    if (!ids) return;
    setDraftQ(Object.fromEntries(ids.qlicis.map((q) => [q.id, q.amisProjectNumber ?? ""])));
    setDraftD(Object.fromEntries(ids.disbursements.map((d) => [d.id, d.amisNumber ?? ""])));
    setEditing(true);
  }

  async function saveManual() {
    if (!ids) return;
    const r = await run(() =>
      api.saveTlrAmisIds(dealId, year, {
        qlicis: ids.qlicis.map((q) => ({ id: q.id, amisProjectNumber: draftQ[q.id]?.trim() || null })),
        disbursements: ids.disbursements.map((d) => ({ id: d.id, amisNumber: draftD[d.id]?.trim() || null })),
      })
    );
    if (r) {
      setNotice(r.changed ? `Saved ${r.changed} ${r.changed === 1 ? "identifier" : "identifiers"}.` : "No changes.");
      setEditing(false);
      load();
    }
  }

  if (!ids) return <div className="card">{error ? <div className="alert alert-error">{error}</div> : <p className="muted is-loading">Loading…</p>}</div>;
  // AMIS's row results come only from a returned workbook; a later hand entry doesn't clear them.
  const latest = ids.filings.find((f) => f.source === "workbook") ?? ids.filings[0] ?? null;
  const failed = latest?.results.filter((r) => !r.ok) ?? [];
  const missing = ids.qlicis.filter((q) => !q.amisProjectNumber).length + ids.disbursements.filter((d) => !d.amisNumber).length;
  const conflicts = preview ? [...preview.notes, ...preview.disbursements].filter((x) => x.change === "conflict").length : 0;
  const newCount = preview ? [...preview.notes, ...preview.disbursements].filter((x) => x.change === "new").length : 0;

  return (
    <div className="card">
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <h2 className="m-0">AMIS IDs</h2>
        {latest ? (
          <span className={`badge ${latest.errorCount ? "badge-danger" : "badge-success"}`}>
            {latest.errorCount ? `${latest.errorCount} AMIS ${latest.errorCount === 1 ? "error" : "errors"}` : "Recorded"} · {new Date(latest.recordedAt).toLocaleDateString()}
          </span>
        ) : (
          <span className="badge badge-neutral">Not recorded for {year}</span>
        )}
      </div>
      <p className="text-sm muted">
        After you upload the workbook, AMIS gives each note a record number (TLRP-…) and each draw an AMIS Number. Recording them here means next year's workbook updates those records instead of creating duplicates.
        {missing > 0 && ` ${missing} still blank.`}
      </p>
      {error && <div className="alert alert-error">{error}{blockers.length > 0 && <ul className="mb-0">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}</div>}
      {notice && <div className="alert alert-info">{notice}</div>}

      {failed.length > 0 && (
        <div className="alert alert-warning">
          <strong>AMIS reported problems with {failed.length} {failed.length === 1 ? "row" : "rows"} in the last upload:</strong>
          <ul className="mb-0">{failed.slice(0, 10).map((r) => <li key={`${r.sheet}${r.row}`}>{r.sheet} row {r.row} ({r.ref}): {r.result}</li>)}</ul>
        </div>
      )}

      {canEdit && (
        <div className="btn-row items-end">
          <label className="flex-1">
            Workbook AMIS returned (.xlsx)
            <input type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} />
          </label>
          <button disabled={!file || busy} onClick={check}>{busy && !preview ? "Reading…" : "Check file"}</button>
        </div>
      )}

      {preview && (
        <div className="mt-12">
          <p className="text-sm">
            {preview.fileName}: {preview.results.length} result {preview.results.length === 1 ? "row" : "rows"} for this project
            {preview.results.some((r) => !r.ok) && <> (<span className="c-danger">{preview.results.filter((r) => !r.ok).length} not successful</span>)</>}
            {preview.otherProjectRows > 0 && `, ${preview.otherProjectRows} rows for other projects ignored`}.
          </p>
          {preview.notes.length + preview.disbursements.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Record</th><th>AMIS ID in file</th><th>On file now</th><th></th></tr></thead>
                <tbody>
                  {preview.notes.map((n) => (
                    <tr key={n.qliciId}>
                      <td>Note {n.qliciCode} <span className="text-sm muted">({n.transactionId})</span></td>
                      <td className="cell-code">{n.tlrpNumber}</td>
                      <td className="cell-code">{n.current ?? "—"}</td>
                      <td><ChangeBadge change={n.change} /></td>
                    </tr>
                  ))}
                  {preview.disbursements.map((d) => (
                    <tr key={d.disbursementId}>
                      <td>Draw on {d.qliciCode} <span className="text-sm muted">{d.date ?? ""} {d.amount !== null ? `$${d.amount.toLocaleString("en-US")}` : ""}</span></td>
                      <td className="cell-code">{d.amisNumber}</td>
                      <td className="cell-code">{d.current ?? "—"}</td>
                      <td><ChangeBadge change={d.change} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.unmatched.length > 0 && (
            <div className="alert alert-warning mt-8">
              <strong>Couldn't place:</strong>
              <ul className="mb-0">{preview.unmatched.map((u) => <li key={`${u.sheet}${u.row}`}>{u.sheet} row {u.row}: {u.reason}</li>)}</ul>
            </div>
          )}
          {conflicts > 0 && <p className="text-sm muted">Identifiers that differ from what's on file aren't overwritten from a file. If AMIS really renumbered a record, change it by hand below.</p>}
          <div className="btn-row">
            <button disabled={busy} onClick={apply}>Record {newCount} new {newCount === 1 ? "ID" : "IDs"} and the row results</button>
            <button className="btn-secondary" onClick={() => setPreview(null)}>Cancel</button>
          </div>
        </div>
      )}

      <details className="mt-12" open={editing}>
        <summary className="text-sm">Identifiers on file ({ids.qlicis.length} {ids.qlicis.length === 1 ? "note" : "notes"}, {ids.disbursements.length} {ids.disbursements.length === 1 ? "draw" : "draws"})</summary>
        <div className="table-wrap mt-8">
          <table>
            <thead><tr><th>Record</th><th>AMIS ID</th></tr></thead>
            <tbody>
              {ids.qlicis.map((q) => (
                <tr key={q.id}>
                  <td>Note {q.qliciCode}</td>
                  <td>{editing ? <input value={draftQ[q.id] ?? ""} placeholder="TLRP-00000000" onChange={(e) => setDraftQ({ ...draftQ, [q.id]: e.target.value })} /> : <span className="cell-code">{q.amisProjectNumber ?? "—"}</span>}</td>
                </tr>
              ))}
              {ids.disbursements.map((d) => (
                <tr key={d.id}>
                  <td>Draw on {d.qliciCode} <span className="text-sm muted">{d.date ?? ""} {d.amount !== null ? `$${d.amount.toLocaleString("en-US")}` : ""} {d.qeiName ?? ""}</span></td>
                  <td>{editing ? <input value={draftD[d.id] ?? ""} onChange={(e) => setDraftD({ ...draftD, [d.id]: e.target.value })} /> : <span className="cell-code">{d.amisNumber ?? "—"}</span>}</td>
                </tr>
              ))}
              {ids.qlicis.length + ids.disbursements.length === 0 && <tr><td colSpan={2} className="state-cell">No notes or draws on this deal.</td></tr>}
            </tbody>
          </table>
        </div>
        {canEdit && (
          <div className="btn-row mt-8">
            {editing ? (
              <>
                <button disabled={busy} onClick={saveManual}>Save identifiers</button>
                <button className="btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
              </>
            ) : (
              <button className="btn-secondary" onClick={startEditing}>Enter or correct by hand</button>
            )}
          </div>
        )}
      </details>

      {ids.filings.length > 1 && (
        <details className="mt-8">
          <summary className="text-sm">History</summary>
          <ul className="text-sm">
            {ids.filings.map((f) => (
              <li key={f.id}>
                {new Date(f.recordedAt).toLocaleString()} — {f.recordedBy ?? "unknown"}: {f.source === "workbook" ? `from ${f.fileName ?? "a workbook"}` : "entered by hand"}, {f.idsRecorded} {f.idsRecorded === 1 ? "ID" : "IDs"}
                {f.source === "workbook" ? `, ${f.errorCount} AMIS ${f.errorCount === 1 ? "error" : "errors"}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ChangeBadge({ change }: { change: "new" | "same" | "conflict" }) {
  if (change === "new") return <span className="badge badge-info">New</span>;
  if (change === "same") return <span className="badge badge-neutral">Already on file</span>;
  return <span className="badge badge-warning">Differs — not changed</span>;
}
