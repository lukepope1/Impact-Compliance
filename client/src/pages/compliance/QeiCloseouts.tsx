import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  api,
  type CloseoutProblem,
  type CloseoutQuestion,
  type CloseoutTransactionAnswers,
  type QeiCloseoutDetail,
  type QeiCloseoutFull,
  type QeiCloseoutRow,
  type QeiCloseoutStatus,
} from "../../api/client";
import { useReportingYear } from "../shared/ReportingYear";
import { fmtDate, type CompliancePortal } from "./complianceShared";

/**
 * QEI Closeout Reports (CDFI Fund guidance, February 2022): one per QEI once its seven-year
 * compliance period ends, filed in AMIS after that year's TLR and ILR. Answers are prepared
 * here; each note's questions follow its Loan Status and Purpose in the latest TLR. The
 * certification itself happens in AMIS and is recorded here afterwards.
 */
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

const STATUS: Record<QeiCloseoutStatus, { label: string; badge: string }> = {
  not_due: { label: "Not due yet", badge: "badge-neutral" },
  waived: { label: "Waived (before FY2017)", badge: "badge-neutral" },
  not_started: { label: "Not started", badge: "badge-warning" },
  in_progress: { label: "In progress", badge: "badge-warning" },
  ready: { label: "Ready to certify in AMIS", badge: "badge-info" },
  certified: { label: "Certified in AMIS", badge: "badge-success" },
};

function Problems({ items }: { items: CloseoutProblem[] }) {
  if (!items.length) return null;
  return (
    <ul className="text-sm mt-8" style={{ paddingLeft: 18, margin: 0 }}>
      {items.map((p) => (
        <li key={p.message} className={p.level === "error" ? "c-danger" : "muted"}>
          {p.message}
        </li>
      ))}
    </ul>
  );
}

export default function QeiCloseouts({ portal }: { portal: CompliancePortal }) {
  const [year] = useReportingYear();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<QeiCloseoutRow[] | null>(null);
  const [guide, setGuide] = useState<{ title: string; url: string } | null>(null);
  const [detail, setDetail] = useState<QeiCloseoutDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const qeiId = params.get("qei");

  const refreshList = () =>
    api
      .listQeiCloseouts()
      .then((r) => {
        setRows(r.closeouts);
        setGuide(r.guide);
      })
      .catch((e) => setError(String(e.message ?? e)));
  useEffect(() => {
    refreshList();
  }, []);
  useEffect(() => {
    setDetail(null);
    if (qeiId) api.getQeiCloseout(qeiId).then(setDetail).catch((e) => setError(String(e.message ?? e)));
  }, [qeiId]);

  const back = `/${portal}/compliance/amis?year=${year}`;

  return (
    <div>
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <div>
          <h1>QEI Closeout Reports</h1>
          <p className="muted">
            Filed in AMIS for each QEI once its seven-year compliance period ends, after that fiscal year's TLR and ILR.{" "}
            {guide && (
              <a href={guide.url} target="_blank" rel="noreferrer">
                {guide.title}
              </a>
            )}
          </p>
        </div>
        <Link to={back}>← AMIS Reporting</Link>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>CDE / Sub-CDE</th>
              <th>QEI</th>
              <th>Seven years end</th>
              <th>Filed for</th>
              <th>Notes</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr>
                <td className="state-cell" colSpan={6}>Loading…</td>
              </tr>
            )}
            {rows?.length === 0 && (
              <tr>
                <td className="state-cell" colSpan={6}>No closed QEIs recorded. QEIs are entered on each allocation's Sub-CDEs.</td>
              </tr>
            )}
            {rows?.map((r) => (
              <tr key={r.qeiId} style={r.qeiId === qeiId ? { background: "var(--surface-alt, #f6f5f1)" } : undefined}>
                <td>
                  <button type="button" className="btn-link" style={{ paddingLeft: 0 }} onClick={() => setParams({ year: String(year), qei: r.qeiId })}>
                    {r.organizationName} · {r.subCdeCode}
                  </button>
                  <div className="muted text-sm">{r.allocationRound}{r.subCdeName ? ` · ${r.subCdeName}` : ""}</div>
                </td>
                <td>
                  {usd(r.qeiAmount)}
                  <div className="muted text-sm">{fmtDate(r.qeiDate)}{r.investorName ? ` · ${r.investorName}` : ""}</div>
                </td>
                <td>{fmtDate(r.periodEnd)}</td>
                <td>FY{r.fiscalYear}</td>
                <td>{r.transactions}</td>
                <td>
                  <span className={`badge ${STATUS[r.status].badge}`}>{STATUS[r.status].label}</span>
                  {(r.status === "in_progress" || r.status === "not_started") && r.errors > 0 && <div className="muted text-sm">{r.errors} outstanding</div>}
                  {r.certifiedInAmisAt && <div className="muted text-sm">{fmtDate(r.certifiedInAmisAt)}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {qeiId && !detail && !error && <p className="muted mt-16">Loading…</p>}
      {detail && (
        <CloseoutForm
          key={detail.closeout.qeiId}
          detail={detail}
          onChange={(c) => {
            setDetail({ ...detail, closeout: c });
            refreshList();
          }}
          onError={setError}
        />
      )}
    </div>
  );
}

function CloseoutForm({ detail, onChange, onError }: { detail: QeiCloseoutDetail; onChange: (c: QeiCloseoutFull) => void; onError: (e: string | null) => void }) {
  const c = detail.closeout;
  const o = detail.options;
  const locked = !detail.canEdit || !!c.certifiedInAmisAt;
  const [busy, setBusy] = useState(false);
  const [llr, setLlr] = useState(c.detail.loanLossReserves === null ? "" : String(c.detail.loanLossReserves));
  const [llrOther, setLlrOther] = useState(c.detail.llrUsageOther ?? "");
  const [descriptions, setDescriptions] = useState<Record<string, string>>(Object.fromEntries(c.projects.map((p) => [p.dealId, p.businessDescriptionExpanded ?? ""])));
  const [certifiedOn, setCertifiedOn] = useState(new Date().toISOString().slice(0, 10));

  async function run(f: () => Promise<{ closeout: QeiCloseoutFull }>) {
    setBusy(true);
    onError(null);
    try {
      onChange((await f()).closeout);
    } catch (e) {
      onError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-16">
      <h2>
        {c.organizationName} · {c.subCdeCode} QEI of {fmtDate(c.qeiDate)}
      </h2>
      <p className="muted text-sm">
        {usd(c.qeiAmount)} · seven years end {fmtDate(c.periodEnd)} · filed for FY{c.fiscalYear}.
        {c.status === "not_due" && " Not due yet; answers can be prepared now. Estimates are allowed where a note exits after the report is due (p.6)."}
        {c.status === "waived" && " The CDFI Fund waived closeouts for FY2015 and FY2016 (p.4)."}
      </p>

      <div className="card mt-16">
        <h3>QEI detail</h3>
        <div className="form-grid">
          <label>
            Loan Loss Reserves ($)
            <input type="number" min="0" step="0.01" value={llr} disabled={locked} onChange={(e) => setLlr(e.target.value)} onBlur={() => llr !== String(c.detail.loanLossReserves ?? "") && run(() => api.saveQeiCloseoutDetail(c.qeiId, { loanLossReserves: llr === "" ? null : Number(llr) }))} />
            <span className="muted text-sm">AMIS fills this from the QEI Disbursement Report; changes are made there (p.7).</span>
          </label>
          <label>
            Loan Loss Reserves Usage at Closeout
            <select value={c.detail.llrUsage ?? ""} disabled={locked || busy || c.detail.loanLossReserves === 0} onChange={(e) => run(() => api.saveQeiCloseoutDetail(c.qeiId, { llrUsage: e.target.value || null }))}>
              <option value="">—</option>
              {Object.entries(o.LLR_USAGE).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          {c.detail.llrUsage === "other" && (
            <label>
              Other usage (mandatory)
              <input value={llrOther} disabled={locked} onChange={(e) => setLlrOther(e.target.value)} onBlur={() => llrOther !== (c.detail.llrUsageOther ?? "") && run(() => api.saveQeiCloseoutDetail(c.qeiId, { llrUsageOther: llrOther }))} />
            </label>
          )}
        </div>
        <Problems items={c.detail.problems} />
      </div>

      <div className="card mt-16">
        <h3>Projects</h3>
        {c.projects.length === 0 && <p className="muted">No notes are linked to this Sub-CDE's deal participation yet.</p>}
        {c.projects.map((p) => {
          const v = descriptions[p.dealId] ?? "";
          return (
            <div key={p.dealId} className="mt-8">
              <label>
                <strong>{p.dealCode}</strong>{p.projectName ? ` · ${p.projectName}` : ""}: Business Description Expanded
                <textarea
                  rows={3}
                  maxLength={detail.limits.businessDescriptionExpanded}
                  value={v}
                  disabled={locked}
                  onChange={(e) => setDescriptions({ ...descriptions, [p.dealId]: e.target.value })}
                  onBlur={() => v !== (p.businessDescriptionExpanded ?? "") && run(() => api.saveQeiCloseoutProject(c.qeiId, p.dealId, v))}
                />
              </label>
              <div className="muted text-sm">{v.length} of {detail.limits.businessDescriptionExpanded} characters</div>
              <Problems items={p.problems} />
            </div>
          );
        })}
      </div>

      <div className="card mt-16">
        <h3>Transactions</h3>
        {c.transactions.map((t) => (
          <div key={t.qliciId} className="mt-16">
            <strong>{t.qliciCode}</strong> <span className="muted">· {t.dealCode}</span>
            <div className="muted text-sm">
              From the {t.tlrYear ? `${t.tlrYear} ` : ""}TLR: Loan Status {t.loanStatus ?? "—"}, Purpose {t.purpose ?? "—"}
              {t.tlrDemo && <span className="badge badge-warning ml-8" title="Invented demo data from the seed. Enter the real values in the deal's TLR.">Demo</span>}
            </div>
            <div className="form-grid mt-8">
              {t.questions.map((q) => (
                <QuestionInput key={q.key} q={q} value={t.answers[q.key]} disabled={locked || busy} onSave={(v) => run(() => api.saveQeiCloseoutTransaction(c.qeiId, t.qliciId, { [q.key]: v } as Partial<CloseoutTransactionAnswers>))} />
              ))}
            </div>
            {t.qalicbAnswer && t.questions.some((q) => q.key === "qalicbStatus") && (t.answers.qalicbStatus !== t.qalicbAnswer.qalicbStatus || (t.qalicbAnswer.qalicbStatusComments ?? null) !== (t.answers.qalicbStatusComments ?? null)) && (
              <div className="alert alert-info mt-8">
                The business answered: <strong>{t.questions.find((q) => q.key === "qalicbStatus")?.options?.[t.qalicbAnswer.qalicbStatus] ?? t.qalicbAnswer.qalicbStatus}</strong>
                {t.qalicbAnswer.qalicbStatusComments ? ` (${t.qalicbAnswer.qalicbStatusComments})` : ""}
                {t.qalicbAnswer.answeredBy ? ` · ${t.qalicbAnswer.answeredBy}` : ""}.{" "}
                {!(t.qalicbAnswer.qalicbStatus in (t.questions.find((q) => q.key === "qalicbStatus")?.options ?? {})) ? (
                  <span className="muted">That status doesn&apos;t apply to this note&apos;s Purpose ({t.purpose ?? "unknown"}), so enter this note&apos;s status yourself.</span>
                ) : !locked && (
                  <button
                    type="button"
                    className="btn-link"
                    disabled={busy}
                    onClick={() =>
                      run(() =>
                        api.saveQeiCloseoutTransaction(c.qeiId, t.qliciId, {
                          qalicbStatus: t.qalicbAnswer!.qalicbStatus,
                          ...(t.qalicbAnswer!.qalicbStatusComments ? { qalicbStatusComments: t.qalicbAnswer!.qalicbStatusComments } : {}),
                        })
                      )
                    }
                  >
                    Use this answer
                  </button>
                )}
              </div>
            )}
            <Problems items={t.problems} />
          </div>
        ))}
      </div>

      <div className="card mt-16">
        <h3>Certification</h3>
        {c.certifiedInAmisAt ? (
          <p>Certified in AMIS on {fmtDate(c.certifiedInAmisAt)}. A certified closeout can't be changed (p.13).</p>
        ) : (
          <>
            <p className="text-sm muted">Certify in AMIS (both certification statements), then record the date here.</p>
            <div className="d-flex" style={{ gap: 8, alignItems: "center" }}>
              <input type="date" value={certifiedOn} disabled={locked} onChange={(e) => setCertifiedOn(e.target.value)} />
              <button type="button" disabled={locked || busy || c.errors > 0 || c.noTransactions} onClick={() => run(() => api.recordQeiCloseoutCertified(c.qeiId, certifiedOn))}>
                Record certified in AMIS
              </button>
              {(c.errors > 0 || c.noTransactions) && <span className="muted text-sm">{c.noTransactions ? "No transactions to report yet." : `${c.errors} outstanding.`}</span>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function QuestionInput({ q, value, disabled, onSave }: { q: CloseoutQuestion; value: unknown; disabled: boolean; onSave: (v: string | number | boolean | null) => void }) {
  const [draft, setDraft] = useState(value === null || value === undefined ? "" : String(value));
  useEffect(() => setDraft(value === null || value === undefined ? "" : String(value)), [value]);
  const label = (
    <span>
      {q.label} <span className="muted text-sm">(p.{q.page})</span>
    </span>
  );
  if (q.kind === "choice" || q.kind === "boolean") {
    const opts = q.kind === "boolean" ? { true: "Yes", false: "No" } : q.options ?? {};
    return (
      <label>
        {label}
        <select value={draft} disabled={disabled} onChange={(e) => onSave(e.target.value === "" ? null : q.kind === "boolean" ? e.target.value === "true" : e.target.value)}>
          <option value="">—</option>
          {Object.entries(opts).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
    );
  }
  const commit = () => {
    const current = value === null || value === undefined ? "" : String(value);
    if (draft === current) return;
    onSave(draft === "" ? null : q.kind === "amount" ? Number(draft) : draft);
  };
  return (
    <label>
      {label}
      {q.kind === "amount" ? (
        <input type="number" min="0" step="0.01" value={draft} disabled={disabled} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
      ) : (
        <textarea rows={2} maxLength={q.max} value={draft} disabled={disabled} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
      )}
    </label>
  );
}
