import { useEffect, useState } from "react";
import { api, type CdeObligationKind, type CdeObligationsResponse } from "../../api/client";
import { fmtDate } from "./complianceShared";

/**
 * CDE-level obligations: the ones that belong to the CDE or an allocation rather than a deal
 * — advisory board meetings, the annual AMIS report, the audit, investor reporting.
 *
 * Each rule generates dated occurrences from the CDE's fiscal year end; marking one done
 * records a completion. Overdue occurrences stay listed until they are dealt with, however
 * long ago they fell due.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KINDS: { key: CdeObligationKind; label: string }[] = [
  { key: "advisory_board", label: "Advisory board" },
  { key: "annual_amis_report", label: "Annual AMIS report" },
  { key: "financial_audit", label: "Financial audit" },
  { key: "investor_reporting", label: "Investor reporting" },
  { key: "certification", label: "Certification" },
  { key: "other", label: "Other" },
];

export default function CdeObligations({ onChange }: { onChange?: () => void }) {
  const [data, setData] = useState<CdeObligationsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingFye, setEditingFye] = useState<string | null>(null);

  function load() {
    api.listCdeObligations().then(setData).catch((e) => setError(String(e.message ?? e)));
  }
  useEffect(load, []);

  async function act(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(message);
      setNoteFor(null);
      setNote("");
      load();
      onChange?.();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="card">{error ? <div className="alert alert-error">{error}</div> : <p className="muted is-loading">Loading…</p>}</div>;

  return (
    <div className="card">
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <h2 className="m-0">CDE obligations</h2>
        <span className="text-sm muted">Generated from each CDE's fiscal year end</span>
      </div>
      {error && <div className="alert alert-error mt-8">{error}</div>}
      {notice && <div className="alert alert-info mt-8">{notice}</div>}
      {data.organizations.length === 0 && <p className="muted text-sm">No CDE organizations are visible to you.</p>}

      {data.organizations.map((org) => {
        const rules = data.obligations.filter((o) => o.organization.id === org.id);
        return (
          <div key={org.id} className="oblig-org">
            <div className="d-flex justify-between items-center flex-wrap gap-8">
              <strong>{org.legalName}</strong>
              <span className="text-sm">
                FYE {MONTHS[org.fiscalYearEndMonth - 1]} {org.fiscalYearEndDay}
                {org.canEdit && editingFye !== org.id && (
                  <button className="btn-link" onClick={() => setEditingFye(org.id)}>Change</button>
                )}
              </span>
            </div>
            {editingFye === org.id && (
              <FyeForm
                month={org.fiscalYearEndMonth}
                day={org.fiscalYearEndDay}
                onCancel={() => setEditingFye(null)}
                onSave={(m, d) => act(async () => { await api.setFiscalYearEnd(org.id, m, d); setEditingFye(null); }, "Fiscal year end saved. Deadlines have been recalculated.")}
              />
            )}

            {rules.length === 0 ? (
              <div className="empty-state mt-8">
                No obligations set up for this CDE.
                {org.canEdit && (
                  <div className="btn-row mt-8">
                    <button disabled={busy} onClick={() => act(() => api.addStandardCdeObligations(org.id), "Added the standard obligations. Confirm each timing against your own agreements.")}>
                      Add standard obligations
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="table-wrap mt-8">
                <table>
                  <thead>
                    <tr><th>Obligation</th><th>Timing</th><th>Next due</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {rules.map((r) => {
                      // The oldest open occurrence is the one that matters; if none, the next upcoming.
                      const open = r.occurrences.filter((o) => o.status !== "complete");
                      const current = open[0] ?? null;
                      const overdueCount = open.filter((o) => o.status === "overdue").length;
                      const lastDone = [...r.occurrences].reverse().find((o) => o.status === "complete");
                      const key = `${r.id}:${current?.periodEnd}`;
                      return (
                        <tr key={r.id} className={overdueCount ? "row-danger" : ""}>
                          <td>
                            {r.title}
                            <div className="text-sm muted">
                              {r.ownerLabel ? `${r.ownerLabel} · ` : ""}
                              {r.basis}
                            </div>
                          </td>
                          <td className="text-sm">{r.timing}</td>
                          <td>
                            {current ? fmtDate(current.dueDate) : "—"}
                            {current && <div className="text-sm muted">Period to {fmtDate(current.periodEnd)}</div>}
                          </td>
                          <td>
                            {current ? (
                              <span className={`badge ${current.status === "overdue" ? "badge-danger" : "badge-neutral"}`}>
                                {current.status === "overdue" ? (overdueCount > 1 ? `${overdueCount} overdue` : "Overdue") : "Due"}
                              </span>
                            ) : (
                              <span className="badge badge-success">Up to date</span>
                            )}
                            {lastDone && <div className="text-sm muted">Last done {fmtDate(lastDone.completedOn)}</div>}
                          </td>
                          <td>
                            {current && org.canEdit && (noteFor === key ? (
                              <div className="form-stack">
                                <input placeholder="Note (e.g. minutes filed)" value={note} onChange={(e) => setNote(e.target.value)} />
                                <div className="btn-row">
                                  <button disabled={busy} onClick={() => act(() => api.setCdeObligationOccurrence(r.id, current.periodEnd, true, note.trim() || null), `Marked "${r.title}" done for the period to ${fmtDate(current.periodEnd)}.`)}>Save</button>
                                  <button className="btn-secondary" onClick={() => setNoteFor(null)}>Cancel</button>
                                </div>
                              </div>
                            ) : (
                              <button className="btn-secondary" onClick={() => { setNoteFor(key); setNote(""); }}>Mark done</button>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {org.canEdit && rules.length > 0 && (
              <div className="btn-row mt-8">
                {!adding && <button className="btn-secondary" onClick={() => setAdding(true)}>Add obligation</button>}
                <button className="btn-secondary" disabled={busy} onClick={() => act(async () => {
                  const r = await api.addStandardCdeObligations(org.id);
                  if (r.created.length === 0) throw new Error("Every standard obligation is already set up for this CDE.");
                }, "Added the missing standard obligations.")}>Add any missing standard ones</button>
              </div>
            )}
            {adding && org.canEdit && (
              <ObligationForm
                onCancel={() => setAdding(false)}
                onSave={(d) => act(async () => { await api.createCdeObligation({ organizationId: org.id, ...d }); setAdding(false); }, `Added "${d.title}".`)}
              />
            )}
          </div>
        );
      })}

      <p className="text-sm muted mb-0">
        Attaching a file (such as board minutes) to a completion isn't built yet; record where it is filed in the note.
      </p>
    </div>
  );
}

function FyeForm({ month, day, onSave, onCancel }: { month: number; day: number; onSave: (m: number, d: number) => void; onCancel: () => void }) {
  const [m, setM] = useState(month);
  const [d, setD] = useState(day);
  return (
    <div className="btn-row items-end mt-8">
      <label>Month
        <select value={m} onChange={(e) => setM(Number(e.target.value))}>
          {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select>
      </label>
      <label>Day<input type="number" min="1" max="31" className="w-auto" value={d} onChange={(e) => setD(Number(e.target.value))} /></label>
      <button onClick={() => onSave(m, d)}>Save</button>
      <button className="btn-secondary" onClick={onCancel}>Cancel</button>
    </div>
  );
}

function ObligationForm({
  onSave,
  onCancel,
}: {
  onSave: (d: { kind: CdeObligationKind; title: string; frequencyMonths: number; dueOffsetDays: number; startDate: string; ownerLabel: string | null; basis: string | null }) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<CdeObligationKind>("other");
  const [title, setTitle] = useState("");
  const [freq, setFreq] = useState(12);
  const [offset, setOffset] = useState("0");
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [owner, setOwner] = useState("");
  const [basis, setBasis] = useState("");
  return (
    <form
      className="form-grid mt-12"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ kind, title: title.trim(), frequencyMonths: freq, dueOffsetDays: Number(offset || 0), startDate: start, ownerLabel: owner.trim() || null, basis: basis.trim() || null });
      }}
    >
      <label>Type
        <select value={kind} onChange={(e) => setKind(e.target.value as CdeObligationKind)}>
          {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
        </select>
      </label>
      <label>Title<input required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>How often
        <select value={freq} onChange={(e) => setFreq(Number(e.target.value))}>
          <option value={12}>Annual</option>
          <option value={6}>Semiannual</option>
          <option value={3}>Quarterly</option>
          <option value={1}>Monthly</option>
        </select>
      </label>
      <label>Days after period end<input type="number" min="0" max="730" value={offset} onChange={(e) => setOffset(e.target.value)} /></label>
      <label>Start tracking from<input type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label>Owner<input placeholder="Compliance officer" value={owner} onChange={(e) => setOwner(e.target.value)} /></label>
      <label className="col-full">Source<input placeholder="CDE policy, Allocation Agreement §…" value={basis} onChange={(e) => setBasis(e.target.value)} /></label>
      <div className="btn-row col-full">
        <button type="submit">Add obligation</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
