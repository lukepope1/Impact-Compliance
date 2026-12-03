import { useEffect, useMemo, useState } from "react";
import { Link, useBlocker, useSearchParams } from "react-router-dom";
import { api, ApiError, type IlrCatalog, type IlrDetail, type IlrField, type IlrItem, type IlrStatusRow, type IlrTable } from "../../api/client";
import { useReportingYear } from "../shared/ReportingYear";
import { fmtDate, type CompliancePortal } from "./complianceShared";

/**
 * Institution Level Report preparation for one CDE and fiscal year.
 *
 * The form is drawn entirely from the server's catalog (transcribed from the CDFI Fund's ILR
 * guidance), and the server re-checks every save. What the platform already knows — QEIs
 * closed in the year, sub-CDEs — is shown beside the relevant questions as suggestions, never
 * written into the answers. The ILR itself is keyed into AMIS; this page exports a worksheet.
 */
const DONT_KNOW = "dont_know";
const NA = "na";
type Answers = Record<string, unknown>;
type Row = Record<string, unknown>;

const isTable = (i: IlrItem): i is IlrTable => i.kind === "table";
function isAsked(item: { when?: IlrField["when"] }, a: Answers) {
  if (!item.when) return true;
  const v = a[item.when.key];
  if (item.when.equals === "__rows") return Array.isArray(v) && v.length > 0;
  if (item.when.includes) return Array.isArray(v) && v.includes(item.when.includes);
  return v === item.when.equals;
}
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export default function IlrEditor({ portal }: { portal: CompliancePortal }) {
  const [year] = useReportingYear();
  const [params, setParams] = useSearchParams();
  const [catalog, setCatalog] = useState<IlrCatalog | null>(null);
  const [statuses, setStatuses] = useState<IlrStatusRow[] | null>(null);
  const [detail, setDetail] = useState<IlrDetail | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [certDate, setCertDate] = useState("");
  // Carried answers still awaiting confirmation; editing or confirming one removes it.
  const [carried, setCarried] = useState<string[]>([]);

  const orgId = params.get("org") ?? statuses?.[0]?.organization.id ?? null;

  useEffect(() => {
    api.getIlrCatalog().then(setCatalog).catch((e) => setError(String(e.message ?? e)));
  }, []);
  useEffect(() => {
    setStatuses(null);
    api.listIlrs(year).then((r) => setStatuses(r.reports)).catch((e) => setError(String(e.message ?? e)));
  }, [year]);
  useEffect(() => {
    if (!orgId) return;
    setDetail(null);
    api
      .getIlr(orgId, year)
      .then((d) => {
        setDetail(d);
        setAnswers(d.answers);
        setCarried(d.carriedKeys);
        setDirty(false);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, [orgId, year]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search)
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (key: string, value: unknown) => {
    setAnswers((a) => ({ ...a, [key]: value }));
    setCarried((c) => c.filter((k) => k !== key));
    setDirty(true);
  };
  const confirm = (keys: string[]) => {
    setCarried((c) => c.filter((k) => !keys.includes(k)));
    setDirty(true);
  };

  async function carryForward() {
    if (!detail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await api.carryIlrForward(detail.organization.id, year);
      const d = await api.getIlr(detail.organization.id, year);
      setDetail(d);
      setAnswers(d.answers);
      setCarried(d.carriedKeys);
      setDirty(false);
      setNotice(
        r.carried.length
          ? `Carried ${r.carried.length} ${r.carried.length === 1 ? "answer" : "answers"} from FY${year - 1}. Each is marked until you confirm or change it.`
          : "Nothing to carry: those questions already have answers this year."
      );
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<boolean> {
    if (!detail) return false;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await api.saveIlr(detail.organization.id, year, answers, carried);
      setDetail({ ...detail, issues: r.issues, progress: r.progress, totalFtes: r.totalFtes, updatedAt: r.updatedAt, carriedKeys: r.carriedKeys });
      setCarried(r.carriedKeys);
      setDirty(false);
      setNotice("Saved.");
      return true;
    } catch (e) {
      setError(String((e as Error).message ?? e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function recordCertified(date: string | null) {
    if (!detail) return;
    setBusy(true);
    setError(null);
    setBlockers([]);
    try {
      await api.setIlrCertified(detail.organization.id, year, date);
      setDetail({ ...detail, certifiedOn: date });
      setNotice(date ? `Recorded as certified in AMIS on ${fmtDate(date)}.` : "Certified date cleared; the answers can be edited again.");
    } catch (e) {
      setError(String((e as Error).message ?? e));
      if (e instanceof ApiError) setBlockers(e.blockers);
    } finally {
      setBusy(false);
    }
  }

  const issuesByKey = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const i of detail?.issues ?? []) m.set(i.key, [...(m.get(i.key) ?? []), i.message]);
    return m;
  }, [detail?.issues]);

  const back = `/${portal}/compliance/amis?year=${year}`;
  if (error && !detail) return <div className="alert alert-error">{error}</div>;
  if (!catalog || !statuses) return <p className="muted is-loading">Loading…</p>;
  if (statuses.length === 0) return <div className="empty-state">No CDE organizations are visible to you.</div>;
  if (!detail) return <p className="muted is-loading">Loading…</p>;

  const locked = !detail.canEdit || !!detail.certifiedOn;
  const errors = detail.issues.filter((i) => i.level === "error");
  const warnings = detail.issues.filter((i) => i.level === "warning");
  const s = detail.suggestions;

  // Suggestions from platform records, shown under the question they bear on.
  const hints: Record<string, React.ReactNode> = {
    q14_non_qei_capital: s.qeisInYear.length > 0 && (
      <>QEIs closed this fiscal year (AMIS fills Q.13 from the TLR): {s.qeisInYear.map((q) => `${q.subCde} ${usd(q.amount)} on ${fmtDate(q.date)}`).join("; ")}.</>
    ),
    irs1_investor_notified: s.qeisInYear.length > 0 && (
      <>{s.qeisInYear.length} QEI{s.qeisInYear.length === 1 ? "" : "s"} closed this year; {s.form8874aMissing === 0 ? "every one has Form 8874-A recorded as sent." : `${s.form8874aMissing} without Form 8874-A recorded as sent.`}</>
    ),
    irs2_exceeded: s.overAllocation.length > 0 && (
      <>Platform records to fiscal year end: {s.overAllocation.map((o) => `${o.round} ${usd(o.issued)} issued of ${usd(o.allocation)}${o.excess ? ` (over by ${usd(o.excess)})` : ""}`).join("; ")}.</>
    ),
    irs10_methodology: s.activeSubCdes.length > 0 && (
      <>
        Sub-CDEs with QEIs by year end: {s.activeSubCdes.join(", ")}.{" "}
        {!locked && (
          <button
            className="btn-link"
            onClick={() => {
              const have = new Set(((answers.irs10_methodology as Row[]) ?? []).map((r) => r.cde));
              set("irs10_methodology", [...((answers.irs10_methodology as Row[]) ?? []), ...s.activeSubCdes.filter((c) => !have.has(c)).map((c) => ({ cde: c }))]);
            }}
          >
            Add a row for each
          </button>
        )}
      </>
    ),
  };

  return (
    <>
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <div>
          <Link to={back} className="text-sm">← AMIS Reporting</Link>
          <h2 className="m-0">Institution Level Report · FY{year}</h2>
          <div className="text-sm muted">
            {detail.organization.name} · period {fmtDate(detail.periodStart)} – {fmtDate(detail.periodEnd)}
          </div>
        </div>
        {statuses.length > 1 && (
          <label>
            CDE
            <select value={orgId ?? ""} onChange={(e) => setParams((p) => { p.set("org", e.target.value); return p; })}>
              {statuses.map((r) => <option key={r.organization.id} value={r.organization.id}>{r.organization.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {blocker.state === "blocked" && (
        <div className="alert alert-warning unsaved-prompt" role="alertdialog" aria-label="Unsaved changes">
          <strong>You have unsaved ILR answers.</strong>
          <div className="btn-row">
            <button disabled={busy} onClick={async () => ((await save()) ? blocker.proceed() : blocker.reset())}>{busy ? "Saving…" : "Save and continue"}</button>
            <button className="btn-secondary" onClick={() => blocker.proceed()}>Discard changes</button>
            <button className="btn-secondary" onClick={() => blocker.reset()}>Keep editing</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="d-flex justify-between items-center flex-wrap gap-8">
          <div>
            <strong>{detail.progress.answered} of {detail.progress.asked}</strong> required answers ·{" "}
            <span className={errors.length ? "c-danger" : ""}>{errors.length} {errors.length === 1 ? "error" : "errors"}</span>
            {warnings.length > 0 && ` · ${warnings.length} to check`}
            {detail.certifiedOn && <span className="badge badge-success ml-8">Certified in AMIS {fmtDate(detail.certifiedOn)}</span>}
          </div>
          <div className="btn-row">
            {!locked && <button disabled={busy || !dirty} onClick={save}>{busy ? "Saving…" : dirty ? "Save" : "Saved"}</button>}
            <button
              className="btn-secondary"
              disabled={!detail.updatedAt || dirty}
              title={dirty ? "Save first" : !detail.updatedAt ? "Nothing saved yet" : ""}
              onClick={() => api.downloadIlrWorksheet(detail.organization.id, year, `ILR_FY${year}.xlsx`).catch((e) => setError(String(e.message ?? e)))}
            >
              Download keying worksheet
            </button>
          </div>
        </div>
        <div className="progress mt-8"><span style={{ width: `${detail.progress.asked ? (detail.progress.answered / detail.progress.asked) * 100 : 0}%` }} /></div>
        <p className="text-sm muted mb-0">
          Questions from the {catalog.source}. AMIS has no ILR upload: key the answers in AMIS, certify there, then record the date below.
          {!detail.canEdit && " You can view this ILR but not change it."}
        </p>
        {!locked && detail.priorYear && detail.priorYear.carryable > 0 && (
          <div className="ilr-hint mt-8 d-flex justify-between items-center flex-wrap gap-8">
            <span className="text-sm">
              FY{detail.priorYear.fiscalYear} has {detail.priorYear.carryable} {detail.priorYear.carryable === 1 ? "answer" : "answers"} about the organization (contact, software, comparables, standing yes/no answers, capital sources, methodology) that this year's ILR hasn't answered yet. Year-specific figures are never carried.
            </span>
            <button disabled={busy || dirty} title={dirty ? "Save first" : ""} onClick={carryForward}>Carry forward from FY{detail.priorYear.fiscalYear}</button>
          </div>
        )}
        {carried.length > 0 && (
          <div className="alert alert-warning mt-8 d-flex justify-between items-center flex-wrap gap-8">
            <span>{carried.length} {carried.length === 1 ? "answer" : "answers"} carried from FY{detail.carriedFromYear ?? year - 1} still to confirm. They're marked below.</span>
            {!locked && <button className="btn-secondary" onClick={() => confirm(carried)}>Confirm all</button>}
          </div>
        )}
        {error && <div className="alert alert-error mt-8">{error}{blockers.length > 0 && <ul className="mb-0">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}</div>}
        {notice && !error && <div className="alert alert-info mt-8">{notice}</div>}
        <nav className="btn-row mt-8 text-sm">
          {catalog.sections.map((sec) => <a key={sec.key} href={`#ilr-${sec.key}`}>{sec.title.split(".")[0]}</a>)}
          <a href="#ilr-certified">Certification</a>
        </nav>
      </div>

      {catalog.sections.map((sec) => (
        <div key={sec.key} id={`ilr-${sec.key}`} className="card">
          <h3 className="m-0">{sec.title}</h3>
          <div className="text-sm muted">Guidance p.{sec.page}</div>
          {sec.items.filter((i) => isAsked(i, answers)).map((item) => (
            <div key={item.key} className="ilr-item">
              {isTable(item) ? (
                <TableInput table={item} rows={(answers[item.key] as Row[]) ?? []} locked={locked} onChange={(r) => set(item.key, r)} />
              ) : (
                <FieldInput field={item} value={answers[item.key]} locked={locked} onChange={(v) => set(item.key, v)} />
              )}
              {item.key === "q12_fte_contractors" && <div className="text-sm muted">Total FTEs (Q.11, AMIS calculates): {detail.totalFtes ?? "—"}</div>}
              {carried.includes(item.key) && (
                <div className="ilr-carried text-sm">
                  Carried from FY{detail.carriedFromYear ?? year - 1}{isTable(item) ? " (amounts and terms left blank)" : ""} — check it still holds.
                  {!locked && <button className="btn-link" onClick={() => confirm([item.key])}>Confirm</button>}
                </div>
              )}
              {hints[item.key] && <div className="ilr-hint text-sm">{hints[item.key]}</div>}
              {(issuesByKey.get(item.key) ?? []).map((m) => <div key={m} className="text-sm c-danger">{m}</div>)}
            </div>
          ))}
        </div>
      ))}

      <div id="ilr-certified" className="card">
        <h3 className="m-0">Certification</h3>
        <p className="text-sm muted">
          The ILR is certified in AMIS (with the TLR, where one is required). Record the date here once that's done; answers are then locked.
        </p>
        {detail.certifiedOn ? (
          <div className="btn-row items-center">
            <span>Certified in AMIS on <strong>{fmtDate(detail.certifiedOn)}</strong>.</span>
            {detail.canEdit && <button className="btn-secondary" disabled={busy} onClick={() => recordCertified(null)}>Clear</button>}
          </div>
        ) : detail.canEdit ? (
          <div className="btn-row items-end">
            <label>Certified in AMIS on<input type="date" value={certDate} onChange={(e) => setCertDate(e.target.value)} /></label>
            <button disabled={busy || !certDate || dirty} title={dirty ? "Save first" : ""} onClick={() => recordCertified(certDate)}>Record</button>
          </div>
        ) : (
          <p className="muted">Not recorded yet.</p>
        )}
      </div>
    </>
  );
}

function FieldInput({ field, value, locked, onChange, compact }: { field: IlrField; value: unknown; locked: boolean; onChange: (v: unknown) => void; compact?: boolean }) {
  const special = value === DONT_KNOW || value === NA;
  const label = compact ? null : (
    <div className="ilr-label">
      <span className="ilr-ref">{field.ref}</span> {field.label}
      {field.optional && <span className="muted"> (optional)</span>}
    </div>
  );
  let input: React.ReactNode;
  switch (field.type) {
    case "yesno":
    case "pick":
      input = (
        <select disabled={locked} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">—</option>
          {field.options!.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
      break;
    case "multi": {
      const chosen = Array.isArray(value) ? (value as string[]) : [];
      input = (
        <div className="ilr-multi">
          {field.options!.map((o) => (
            <label key={o} className="check">
              <input type="checkbox" disabled={locked} checked={chosen.includes(o)} onChange={(e) => onChange(e.target.checked ? [...chosen, o] : chosen.filter((x) => x !== o))} />
              {o}
            </label>
          ))}
        </div>
      );
      break;
    }
    case "longtext":
      input = (
        <>
          <textarea disabled={locked} rows={3} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />
          {field.maxLength && <div className="text-sm muted">{String(value ?? "").length.toLocaleString()} / {field.maxLength.toLocaleString()}</div>}
        </>
      );
      break;
    case "date":
      input = <input type="date" disabled={locked} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "text":
      input = <input disabled={locked} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
      break;
    default:
      input = (
        <input
          type="number"
          step="any"
          min="0"
          disabled={locked || special}
          placeholder={field.type === "currency" ? "$" : field.type === "percent" ? "e.g. 2.0" : ""}
          value={special ? "" : ((value as number | string) ?? "")}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
      );
  }
  return (
    <div className={compact ? "" : "ilr-field"}>
      {label}
      <div className="btn-row items-center">
        {input}
        {field.allowDontKnow && (
          <label className="check text-sm"><input type="checkbox" disabled={locked} checked={value === DONT_KNOW} onChange={(e) => onChange(e.target.checked ? DONT_KNOW : null)} />Don't know</label>
        )}
        {field.allowNa && (
          <label className="check text-sm"><input type="checkbox" disabled={locked} checked={value === NA} onChange={(e) => onChange(e.target.checked ? NA : null)} />N/A</label>
        )}
      </div>
      {!compact && field.help && <div className="text-sm muted">{field.help}</div>}
      {!compact && field.note && <div className="text-sm muted"><em>{field.note}</em></div>}
    </div>
  );
}

function TableInput({ table, rows, locked, onChange }: { table: IlrTable; rows: Row[]; locked: boolean; onChange: (r: Row[]) => void }) {
  const update = (i: number, key: string, v: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  return (
    <div className="ilr-field">
      <div className="ilr-label"><span className="ilr-ref">{table.ref}</span> {table.label}</div>
      {table.help && <div className="text-sm muted">{table.help}</div>}
      {rows.length > 0 && (
        <div className="table-wrap mt-8">
          <table>
            <thead><tr><th>#</th>{table.columns.map((c) => <th key={c.key}>{c.label}</th>)}<th></th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {table.columns.map((c) => (
                    <td key={c.key}><FieldInput compact field={c} value={r[c.key]} locked={locked} onChange={(v) => update(i, c.key, v)} /></td>
                  ))}
                  <td>{!locked && <button className="btn-secondary" onClick={() => onChange(rows.filter((_, j) => j !== i))}>Remove</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!locked && <button className="btn-secondary mt-8" onClick={() => onChange([...rows, {}])}>Add row</button>}
      {rows.length === 0 && <div className="text-sm muted">No rows.</div>}
    </div>
  );
}
