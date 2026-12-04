import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type CdeObligationRow, type ComplianceAmis as AmisData, type ComplianceQuestionsRow, type IlrStatusRow, type QeiCloseoutRow, type TlrValidationIssue } from "../../api/client";
import { useReportingYear } from "../shared/ReportingYear";
import { fmtDate, type CompliancePortal } from "./complianceShared";

/**
 * Where collected data becomes the files a CDE uploads to AMIS (concept screen 5).
 *
 * The validation results are real: they come from server-side rules run over the saved TLR
 * values (lib/tlrValidation.ts). Uploading to AMIS is done by the CDE in AMIS itself.
 */
const FAMILY_LABEL: Record<TlrValidationIssue["family"], string> = {
  field_rules: "Field rules",
  prior_year: "Prior-year checks",
  format: "Format",
  multi_cde: "Multi-CDE",
};

export default function ComplianceAmis({ portal }: { portal: CompliancePortal }) {
  const [year] = useReportingYear();
  const [data, setData] = useState<AmisData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<Date | null>(null);
  const [running, setRunning] = useState(false);
  const [ilrs, setIlrs] = useState<IlrStatusRow[] | null>(null);
  const [questions, setQuestions] = useState<ComplianceQuestionsRow[] | null>(null);
  const [closeouts, setCloseouts] = useState<QeiCloseoutRow[] | null>(null);
  const [audits, setAudits] = useState<CdeObligationRow[] | null>(null);
  useEffect(() => {
    api.listIlrs(year).then((r) => setIlrs(r.reports)).catch(() => setIlrs([]));
    api.listComplianceQuestions(year).then((r) => setQuestions(r.organizations)).catch(() => setQuestions([]));
    api.listQeiCloseouts().then((r) => setCloseouts(r.closeouts)).catch(() => setCloseouts([]));
  }, [year]);
  useEffect(() => {
    api.listCdeObligations().then((r) => setAudits(r.obligations.filter((o) => o.kind === "financial_audit"))).catch(() => setAudits([]));
  }, []);

  function run() {
    setRunning(true);
    api
      .getComplianceAmis(year)
      .then((d) => {
        setData(d);
        setLastRun(new Date());
      })
      .catch((e) => setError(String(e.message ?? e)))
      .finally(() => setRunning(false));
  }

  useEffect(() => {
    setData(null);
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return <p className="muted is-loading">Loading…</p>;

  const errors = data.issues.filter((i) => i.level === "error");
  const warnings = data.issues.filter((i) => i.level === "warning");
  const started = data.deals.filter((d) => d.valuesEntered > 0).length;
  const exported = data.deals.filter((d) => d.latestExport).length;
  const signedOff = data.deals.filter((d) => d.signOff.state === "current").length;
  const staleSignOffs = data.deals.filter((d) => d.signOff.state === "stale").length;
  const recorded = data.deals.filter((d) => d.amisRecorded).length;
  const amisErrors = data.deals.filter((d) => d.amisRecorded && d.amisRecorded.errorCount > 0).length;
  const total = data.deals.length;
  const families = (Object.keys(FAMILY_LABEL) as TlrValidationIssue["family"][]).map((f) => ({
    family: f,
    errors: errors.filter((i) => i.family === f).length,
  }));

  const steps = [
    { label: "Collect", detail: `${started} of ${total} projects have TLR data`, state: started === 0 ? "todo" : started === total ? "done" : "active" },
    { label: "Validate", detail: errors.length ? `${errors.length} ${errors.length === 1 ? "error" : "errors"} to clear` : started ? "No errors" : "Nothing to check yet", state: errors.length ? "blocked" : started ? "done" : "todo" },
    {
      label: "Sign off",
      detail: `${signedOff} of ${started} signed off${staleSignOffs ? ` · ${staleSignOffs} changed since sign-off` : ""}`,
      state: started === 0 ? "todo" : staleSignOffs ? "blocked" : signedOff === started ? "done" : "active",
    },
    { label: "Export", detail: `${exported} of ${total} workbooks generated`, state: exported === 0 ? "todo" : exported === total ? "done" : "active" },
    { label: "Upload to AMIS", detail: "Done by the CDE in AMIS", state: "manual" },
    {
      label: "Record AMIS IDs",
      detail: `${recorded} of ${exported} recorded${amisErrors ? ` · ${amisErrors} with AMIS errors` : ""}`,
      state: exported === 0 ? "todo" : amisErrors ? "blocked" : recorded >= exported ? "done" : "active",
    },
  ];

  const readinessRows: { key: AmisData["deals"][number]["readiness"]; label: string; color: string }[] = [
    { key: "exported", label: "Exported", color: "var(--success, #2e7d32)" },
    { key: "approved", label: "Approved, ready to export", color: "#4caf50" },
    { key: "in_review", label: "In review", color: "var(--brand-blue, #1e4f9c)" },
    { key: "submitted", label: "Submitted by QALICB", color: "#8fb3e8" },
    { key: "drafting", label: "QALICB drafting", color: "#c9ccd1" },
    { key: "overdue", label: "Overdue from QALICB", color: "var(--danger, #c62828)" },
    { key: "none", label: "No requests this year", color: "#eceef1" },
  ];
  const now = Date.now();

  return (
    <>
      {data.due.length > 0 && (
        <div className="d-flex gap-8 flex-wrap mb-12">
          {data.due.map((d) => {
            const days = Math.ceil((new Date(d.dueDate).getTime() - now) / 86_400_000);
            const cls = d.status === "complete" ? "badge-success" : d.status === "overdue" ? "badge-danger" : days <= 90 ? "badge-warning" : "badge-neutral";
            return (
              <span key={d.organization.id} className={`badge ${cls}`} title={d.basis ?? undefined}>
                {data.due.length > 1 ? `${d.organization.name}: ` : ""}
                {d.status === "complete"
                  ? `Filed in AMIS ${fmtDate(d.completedOn)}`
                  : `Due in AMIS ${fmtDate(d.dueDate)} · ${d.status === "overdue" ? `${-days} days overdue` : `${days} days`}`}
              </span>
            );
          })}
          {data.due.some((d) => d.basis?.includes("template")) && (
            <span className="text-sm muted">Due date from the annual AMIS report obligation, a template to confirm against the Allocation Agreement.</span>
          )}
          {data.due.length > 0 && !data.due.some((d) => d.basis?.includes("template")) && (
            <span className="text-sm muted">Final Certification is due within 180 days after fiscal year end (TLR guidance pp.8–9).</span>
          )}
        </div>
      )}
      <div className="stat-grid">
        <div className="stat-card stat-info">
          <div className="d-flex justify-between">
            <strong>Transaction Level Report</strong>
            <span className="badge badge-info">{exported} of {total}</span>
          </div>
          <div className="progress mt-8"><span style={{ width: `${total ? (exported / total) * 100 : 0}%` }} /></div>
          <div className="text-sm muted mt-8">{total - exported} still to export · {errors.length} validation {errors.length === 1 ? "error" : "errors"}</div>
        </div>
        <div className="stat-card stat-pending">
          <div className="d-flex justify-between">
            <strong>Institution Level Report</strong>
            <span className="badge badge-info">{ilrs ? `${ilrs.filter((r) => r.certifiedOn).length} of ${ilrs.length} certified` : "…"}</span>
          </div>
          {(ilrs ?? []).map((r) => (
            <div key={r.organization.id} className="text-sm mt-8">
              <Link to={`/${portal}/compliance/amis/ilr?year=${year}&org=${r.organization.id}`}>{r.organization.name}</Link>
              <span className="muted">
                {" · "}
                {r.certifiedOn ? `certified ${fmtDate(r.certifiedOn)}` : r.started ? `${r.progress.answered} of ${r.progress.asked} answered, ${r.errors} ${r.errors === 1 ? "error" : "errors"}` : "not started"}
              </span>
            </div>
          ))}
        </div>
        <div className="stat-card stat-pending">
          <div className="d-flex justify-between">
            <strong>Compliance questions</strong>
            <span className="badge badge-info">{questions ? `${questions.filter((r) => r.status === "complete").length} of ${questions.length} complete` : "…"}</span>
          </div>
          {(questions ?? []).map((r) => (
            <div key={r.organization.id} className="text-sm mt-8">
              <Link to={`/${portal}/compliance/amis/questions?year=${year}&org=${r.organization.id}`}>{r.organization.name}</Link>
              <span className="muted">
                {" · "}
                {r.status === "no_commitments"
                  ? "no commitments entered"
                  : `${r.confirmed} of ${r.questions} confirmed${r.unexplained ? `, ${r.unexplained} ${r.unexplained === 1 ? "shortfall needs" : "shortfalls need"} an explanation` : ""}${r.changed ? `, ${r.changed} changed since confirmed` : ""}${r.basis === "today" ? " (year still open)" : ""}`}
              </span>
            </div>
          ))}
        </div>
        <div className="stat-card stat-pending">
          <div className="d-flex justify-between">
            <strong>QEI Closeout Reports</strong>
            <Link className="text-sm" to={`/${portal}/compliance/amis/closeouts?year=${year}`}>Open</Link>
          </div>
          {(() => {
            if (!closeouts) return <div className="text-sm muted mt-8">…</div>;
            // Due for this year: the QEI's seven years end in this fiscal year, or ended earlier and it's still not certified.
            const due = closeouts.filter((c) => c.fiscalYear <= year && c.status !== "waived" && c.status !== "not_due" && c.status !== "certified");
            const next = closeouts.filter((c) => c.status === "not_due").sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))[0];
            return (
              <>
                <div className="text-sm mt-8">
                  {due.length ? `${due.length} to file (${due.filter((c) => c.status === "ready").length} ready)` : "None to file this year"}
                </div>
                {next && <div className="text-sm muted mt-8">Next: {next.subCdeCode} QEI, seven years end {fmtDate(next.periodEnd)} (FY{next.fiscalYear})</div>}
              </>
            );
          })()}
        </div>
        <div className="stat-card stat-pending">
          <div className="d-flex justify-between"><strong>Financial statement audit</strong></div>
          {audits && audits.length === 0 && <div className="text-sm muted mt-8">No audit obligation set up. Add one under CDE obligations on the Overview.</div>}
          {(audits ?? []).map((o) => {
            const open = o.occurrences.find((x) => x.status !== "complete");
            const done = [...o.occurrences].reverse().find((x) => x.status === "complete");
            return (
              <div key={o.id} className="text-sm mt-8">
                {o.organization.name}
                <span className={open?.status === "overdue" ? "c-danger" : "muted"}>
                  {" · "}
                  {open ? `${open.status === "overdue" ? "overdue since" : "due"} ${fmtDate(open.dueDate)}` : "up to date"}
                  {done ? `, last completed ${fmtDate(done.completedOn)}` : ""}
                </span>
              </div>
            );
          })}
          <div className="text-sm mt-8"><Link to={`/${portal}/compliance#cde-obligations`}>CDE obligations</Link></div>
        </div>
      </div>

      <div className="card">
        <div className="d-flex justify-between items-baseline flex-wrap gap-8">
          <h2 className="m-0 c-brand">Transaction Level Report</h2>
          <span className="text-sm muted">{total} projects · built from project records</span>
        </div>
        <ol className="workflow">
          {steps.map((s, i) => (
            <li key={s.label} className={`step-${s.state}`}>
              <span className="step-num">{s.state === "done" ? "✓" : i + 1}</span>
              <div>
                <strong>{s.label}</strong>
                <div className="text-sm muted">{s.detail}</div>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="split">
        <div className="split-main">
          <div className="card">
            <div className="d-flex justify-between items-center flex-wrap gap-8">
              <h2 className="m-0">Validation results</h2>
              <div className="d-flex gap-8 items-center flex-wrap">
                <span className="badge badge-danger">{errors.length} {errors.length === 1 ? "error" : "errors"}</span>
                <span className="badge badge-warning">{warnings.length} {warnings.length === 1 ? "warning" : "warnings"}</span>
                <span className="text-sm muted">{lastRun ? `Last run ${lastRun.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}</span>
                <button className="btn-secondary" onClick={run} disabled={running}>
                  {running ? "Running…" : "Run all validations"}
                </button>
              </div>
            </div>
            <div className="text-sm mt-8 mb-12 d-flex gap-16 flex-wrap">
              {families.map((f) => (
                <span key={f.family} className={f.errors ? "c-danger" : "c-success"}>
                  {f.errors ? "✕" : "✓"} {FAMILY_LABEL[f.family]} · {f.errors ? `${f.errors} ${f.errors === 1 ? "error" : "errors"}` : "pass"}
                </span>
              ))}
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Level</th><th>Project</th><th>Field</th><th>Issue</th><th></th></tr>
                </thead>
                <tbody>
                  {[...errors, ...warnings].map((i, n) => (
                    <tr key={n}>
                      <td><span className={`badge ${i.level === "error" ? "badge-danger" : "badge-warning"}`}>{i.level === "error" ? "Error" : "Warning"}</span></td>
                      <td>
                        {i.dealName}
                        {i.qliciCode && <div className="text-sm muted">{i.qliciCode}</div>}
                      </td>
                      <td className="cell-code">{i.field}</td>
                      <td className="text-sm">{i.message}</td>
                      <td><Link to={`/${portal}/deals/${i.dealId}/tlr?year=${year}`}>Fix</Link></td>
                    </tr>
                  ))}
                  {data.issues.length === 0 && (
                    <tr>
                      <td className="state-cell" colSpan={5}>
                        {started === 0
                          ? `No FY${year} TLR data has been entered yet, so there is nothing to validate.`
                          : "All checks pass on the data entered so far."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-sm muted mb-0">
              Blank fields are not flagged here; each rule runs once the values it compares are entered.
            </p>
          </div>

          <div className="card">
            <h2>Workbooks by project</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Project</th><th className="ta-right">Values entered</th><th>Status</th><th>Sign-off</th><th>Latest workbook</th><th></th></tr>
                </thead>
                <tbody>
                  {data.deals.map((d) => (
                    <tr key={d.id}>
                      <td>{d.name}</td>
                      <td className="ta-right">{d.valuesEntered}</td>
                      <td>
                        {d.errors > 0 ? (
                          <span className="badge badge-danger">{d.errors} {d.errors === 1 ? "error" : "errors"}</span>
                        ) : d.valuesEntered === 0 ? (
                          <span className="badge badge-neutral">Not started</span>
                        ) : (
                          <span className="badge badge-success">Ready</span>
                        )}
                      </td>
                      <td className="text-sm">
                        {d.signOff.state === "current" ? (
                          <span className="badge badge-success">Signed off {fmtDate(d.signOff.signedAt)}</span>
                        ) : d.signOff.state === "stale" ? (
                          <span className="badge badge-warning">Changed since sign-off</span>
                        ) : (
                          <span className="muted">{d.valuesEntered ? "Not yet" : "—"}</span>
                        )}
                      </td>
                      <td className="text-sm">{d.latestExport ? fmtDate(d.latestExport.generatedAt) : <span className="muted">None yet</span>}</td>
                      <td><Link to={`/${portal}/deals/${d.id}/amis?year=${year}`}>Open</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="split-aside">
          <div className="card">
            <h2>Export format</h2>
            <p className="text-sm m-0">
              Workbooks are produced per project as the four-sheet TLR file, matching the AMIS certification workbook.
              The concept's six New/Update CSV templates and XML output are not built yet.
            </p>
          </div>
          <div className="card">
            <h2>Project readiness</h2>
            <ul className="date-list">
              {readinessRows.map((r) => {
                const n = data.deals.filter((d) => d.readiness === r.key).length;
                if (!n && r.key === "none") return null;
                return (
                  <li key={r.key} className="d-flex justify-between">
                    <span><span className="legend-dot" style={{ background: r.color }} /> {r.label}</span>
                    <strong>{n}</strong>
                  </li>
                );
              })}
            </ul>
            <p className="text-sm muted m-0">From each project's requirements for the year, as on the Projects tab: a project counts where its least advanced request is.</p>
          </div>
          <CarriedCard carried={data.carried} portal={portal} year={year} />
          <div className="card">
            <h2>Submission history</h2>
            {data.history.length === 0 && <p className="muted text-sm m-0">No workbooks generated for earlier years.</p>}
            <ul className="date-list">
              {data.history.map((h) => (
                <li key={h.year ?? "unknown"}>
                  <span className="date-list-date">FY{h.year}</span>
                  <span className="date-list-title">{h.workbooks} {h.workbooks === 1 ? "workbook" : "workbooks"} generated</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * What carries over from last year's filing, so AMIS updates its records rather than adding
 * new ones (concept screen 5). Counts only projects and notes with values saved last year.
 */
function CarriedCard({ carried, portal, year }: { carried: AmisData["carried"]; portal: CompliancePortal; year: number }) {
  const { projects, amisIds, transactionIds, actualJobs, priorYear } = carried;
  const items = [
    ...projects.changed.map((i) => ({ ...i, note: `changed from ${i.prior} to ${i.current}` })),
    ...projects.notEntered.map((i) => ({ ...i, note: `not entered yet (last year ${i.prior})` })),
    ...amisIds.missing.map((i) => ({ ...i, note: "AMIS record number not recorded" })),
    ...transactionIds.changed.map((i) => ({ ...i, note: `changed from ${i.prior} to ${i.current}` })),
    ...transactionIds.notEntered.map((i) => ({ ...i, note: `not entered yet; the workbook would use ${i.qliciCode} instead of last year's ${i.prior}` })),
    ...actualJobs.changed.map((i) => ({ ...i, note: `${i.current} this year vs ${i.prior} reported, which can't be edited in AMIS` })),
  ];
  const row = (label: string, n: number, of: number) => (
    <li className="d-flex justify-between">
      <span>{label}</span>
      <strong className={of === 0 ? "muted" : n === of ? "c-success" : "c-danger"}>{of === 0 ? "—" : `${n} / ${of}`}</strong>
    </li>
  );
  const nothing = projects.filed + amisIds.filed + actualJobs.reported === 0;
  return (
    <div className="card">
      <h2>Carried from FY{priorYear}</h2>
      {nothing ? (
        <p className="text-sm muted m-0">No TLR values saved for FY{priorYear}, so there's nothing to carry over.</p>
      ) : (
        <>
          <ul className="date-list">
            {row("AMIS Project IDs matched", projects.matched, projects.filed)}
            {row("AMIS note IDs on file", amisIds.onFile, amisIds.filed)}
            {row("Originator Transaction IDs unchanged", transactionIds.unchanged, transactionIds.filed)}
            <li className="d-flex justify-between">
              <span>Actual jobs already reported</span>
              <strong>{actualJobs.reported} {actualJobs.reported === 1 ? "project" : "projects"}</strong>
            </li>
          </ul>
          {items.length > 0 && (
            <ul className="text-sm mb-0">
              {items.map((i, n) => (
                <li key={n}>
                  <Link to={`/${portal}/deals/${i.dealId}/amis?year=${year}`}>{i.dealName ?? "Project"}</Link>
                  {i.qliciCode ? ` · ${i.qliciCode}` : ""} · {i.field}: {i.note}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
