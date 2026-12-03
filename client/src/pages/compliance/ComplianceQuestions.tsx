import { useEffect, useState } from "react";
import { Link, useBlocker, useSearchParams } from "react-router-dom";
import { api, ApiError, type ComplianceQuestion, type ComplianceQuestionsDetail, type ComplianceQuestionsRow } from "../../api/client";
import { useReportingYear } from "../shared/ReportingYear";
import { fmtDate, type CompliancePortal } from "./complianceShared";

/**
 * The CDE's annual answers on its Allocation Agreement commitments (concept screen 5:
 * "Commitment answers pre-filled from the Overview").
 *
 * Each commitment entered on an allocation is one question. The position is calculated from
 * the deals, the same figure the Overview shows; the CDE confirms it, and a commitment short
 * of its target needs a written explanation first. The CDFI Fund's own question wording isn't
 * held here, so none is shown.
 */
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export default function ComplianceQuestions({ portal }: { portal: CompliancePortal }) {
  const [year] = useReportingYear();
  const [params, setParams] = useSearchParams();
  const [statuses, setStatuses] = useState<ComplianceQuestionsRow[] | null>(null);
  const [detail, setDetail] = useState<ComplianceQuestionsDetail | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);

  const orgId = params.get("org") ?? statuses?.[0]?.organization.id ?? null;
  const back = `/${portal}/compliance/amis?year=${year}`;

  useEffect(() => {
    setStatuses(null);
    api.listComplianceQuestions(year).then((r) => setStatuses(r.organizations)).catch((e) => setError(String(e.message ?? e)));
  }, [year]);

  function show(d: ComplianceQuestionsDetail) {
    setDetail(d);
    setDrafts(Object.fromEntries(d.allocations.flatMap((a) => a.questions.map((q) => [q.commitmentId, q.explanation]))));
  }

  useEffect(() => {
    if (!orgId) return;
    setDetail(null);
    api.getComplianceQuestions(orgId, year).then(show).catch((e) => setError(String(e.message ?? e)));
  }, [orgId, year]);

  const questions = detail?.allocations.flatMap((a) => a.questions) ?? [];
  const unsaved = questions.filter((q) => (drafts[q.commitmentId] ?? "") !== q.explanation).map((q) => q.commitmentId);
  const blocker = useBlocker(unsaved.length > 0);

  async function answer(q: ComplianceQuestion, body: { explanation?: string; confirm?: boolean }) {
    if (!detail) return;
    setBusy(q.commitmentId);
    setError(null);
    setBlockers([]);
    try {
      const d = await api.answerComplianceQuestion(detail.organization.id, year, q.commitmentId, body);
      // Keep other questions' unsaved drafts.
      const keep = { ...drafts };
      show(d);
      setDrafts((cur) => ({ ...cur, ...Object.fromEntries(Object.entries(keep).filter(([k]) => k !== q.commitmentId)) }));
    } catch (e) {
      setError(String((e as Error).message ?? e));
      if (e instanceof ApiError) setBlockers(e.blockers);
    } finally {
      setBusy(null);
    }
  }

  if (error && !detail) return <div className="alert alert-error">{error}</div>;
  if (statuses && statuses.length === 0) return <div className="card"><p className="muted">No CDE is visible to you.</p></div>;
  if (!detail || !statuses) return <p className="muted is-loading">Loading…</p>;

  return (
    <>
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <div>
          <Link to={back} className="text-sm">← AMIS Reporting</Link>
          <h2 className="m-0">Compliance questions · FY{year}</h2>
          <div className="text-sm muted">
            {detail.organization.name} · {detail.confirmed} of {detail.questions} confirmed
            {detail.unexplained > 0 && ` · ${detail.unexplained} ${detail.unexplained === 1 ? "shortfall needs" : "shortfalls need"} an explanation`}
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
          <strong>You have unsaved explanations.</strong>
          <div className="btn-row">
            <button className="btn-secondary" onClick={() => blocker.proceed()}>Discard changes</button>
            <button className="btn-secondary" onClick={() => blocker.reset()}>Stay on this page</button>
          </div>
        </div>
      )}

      <div className="card">
        <p className="text-sm muted m-0">
          One question per commitment in the Allocation Agreement, pre-filled with the position the platform calculates from the deals (the same figure as the Overview). Confirm each one. A commitment below its target needs a written explanation before it can be confirmed. If a position changes after you confirm, it's flagged for another look.
        </p>
      </div>

      {detail.basis === "fiscal_year_end" ? (
        <div className="alert alert-info">Positions are as of the fiscal year end, {fmtDate(detail.yearEnd)}: QLICIs dated on or before it, and commitment answers filed for periods ending by then.</div>
      ) : (
        <div className="alert alert-warning">FY{year} ends {fmtDate(detail.yearEnd)} and hasn't ended yet, so these are today's positions. They'll be measured at the year end once it passes, and anything confirmed now will show as changed if the figures move.</div>
      )}

      {error && <div className="alert alert-error">{error}{blockers.length > 0 && <ul className="mb-0">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}</div>}

      {detail.allocations.length === 0 && <div className="card"><p className="muted">This CDE has no allocations recorded.</p></div>}

      {detail.allocations.map((a) => (
        <div className="card" key={a.id}>
          <h3 className="m-0">{a.round}</h3>
          {a.undatedQlicis > 0 && detail.basis === "fiscal_year_end" && (
            <p className="text-sm c-danger">{a.undatedQlicis} {a.undatedQlicis === 1 ? "QLICI has" : "QLICIs have"} no QLICI date, so {a.undatedQlicis === 1 ? "it can't" : "they can't"} be placed before or after the year end and {a.undatedQlicis === 1 ? "isn't" : "aren't"} counted. Add the date on the deal.</p>
          )}
          {a.questions.length === 0 && <p className="text-sm muted">No commitments entered for this allocation. Add them on the allocation from the Allocation Agreement.</p>}
          {a.questions.map((q) => {
            const draft = drafts[q.commitmentId] ?? "";
            const dirty = draft !== q.explanation;
            return (
              <div key={q.commitmentId} className="cq-question">
                <div className="d-flex justify-between items-baseline flex-wrap gap-8">
                  <strong>{q.label}: at least {q.targetPercent}% of QLICI dollars</strong>
                  <StateBadge q={q} />
                </div>
                <div className="text-sm mt-8">
                  {q.percent === null ? (
                    <span className="muted">No QLICI dollars under this allocation yet.</span>
                  ) : (
                    <>
                      Calculated: <strong className={q.met ? "c-success" : "c-danger"}>{q.percent}%</strong> ({usd(q.qualifyingDollars)} of {usd(q.totalDollars)})
                      {q.met ? " — meets the commitment." : ` — ${usd(q.shortfall)} short of the target.`}
                    </>
                  )}
                  {q.unknownDeals > 0 && <span className="muted"> {q.unknownDeals} {q.unknownDeals === 1 ? "deal has" : "deals have"} no answer for this yet, so {q.unknownDeals === 1 ? "it isn't" : "they aren't"} counted as qualifying.</span>}
                </div>
                {q.sourceNote && <div className="text-sm muted">Agreement: {q.sourceNote}</div>}
                {q.state === "changed" && q.snapshot && (
                  <div className="alert alert-warning mt-8">The position was {q.snapshot.percent ?? "—"}% against {q.snapshot.targetPercent}% when confirmed; it's now {q.percent ?? "—"}% against {q.targetPercent}%. Review and confirm again.</div>
                )}
                {(q.needsExplanation || q.explanation || dirty) && (
                  <label className="mt-8 d-block">
                    {q.needsExplanation ? "Explanation of the shortfall (required)" : "Note (optional)"}
                    <textarea rows={3} maxLength={4000} value={draft} disabled={!detail.canEdit} onChange={(e) => setDrafts({ ...drafts, [q.commitmentId]: e.target.value })} />
                  </label>
                )}
                {detail.canEdit && (
                  <div className="btn-row mt-8">
                    {dirty && <button disabled={busy === q.commitmentId} onClick={() => answer(q, { explanation: draft })}>Save explanation</button>}
                    {q.state !== "confirmed" && (
                      <button
                        className={dirty ? "btn-secondary" : undefined}
                        disabled={busy === q.commitmentId || q.percent === null || (q.needsExplanation && !draft.trim())}
                        onClick={() => answer(q, { explanation: draft, confirm: true })}
                      >
                        {dirty ? "Save and confirm" : "Confirm"}
                      </button>
                    )}
                    {q.confirmedAt && <button className="btn-secondary" disabled={busy === q.commitmentId} onClick={() => answer(q, { confirm: false })}>Withdraw confirmation</button>}
                  </div>
                )}
                {q.confirmedAt && <div className="text-sm muted mt-8">Confirmed {fmtDate(q.confirmedAt)}{q.confirmedBy ? ` by ${q.confirmedBy}` : ""}.</div>}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

function StateBadge({ q }: { q: ComplianceQuestion }) {
  if (q.state === "confirmed") return <span className="badge badge-success">Confirmed</span>;
  if (q.state === "changed") return <span className="badge badge-warning">Changed since confirmed</span>;
  if (q.state === "needs_explanation") return <span className="badge badge-danger">Shortfall — needs explanation</span>;
  return <span className="badge badge-neutral">To confirm</span>;
}
