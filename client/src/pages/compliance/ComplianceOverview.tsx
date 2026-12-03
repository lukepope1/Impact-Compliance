import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type AllocationDetail, type CdeObligationsResponse, type IlrStatusRow, type ComplianceAmis, type ComplianceEvent, type ComplianceProject } from "../../api/client";
import CdeObligations from "./CdeObligations";
import { useReportingYear } from "../shared/ReportingYear";
import { fmtDate, fmtMillions, type CompliancePortal } from "./complianceShared";

/**
 * The landing page of the Compliance area (concept screen 2).
 *
 * The concept's CDE- and allocation-level panels — Allocation Agreement commitments,
 * substantially-all tests, sub-CDEs and QEIs — need allocation records the platform does not
 * hold yet. They are shown as clearly unavailable rather than filled with sample figures;
 * everything else on the page is computed from live deal data.
 */
export default function ComplianceOverview({ portal }: { portal: CompliancePortal }) {
  const [year] = useReportingYear();
  const [projects, setProjects] = useState<ComplianceProject[] | null>(null);
  const [amis, setAmis] = useState<ComplianceAmis | null>(null);
  const [events, setEvents] = useState<ComplianceEvent[] | null>(null);
  const [allocations, setAllocations] = useState<AllocationDetail[] | null>(null);
  const [obligations, setObligations] = useState<CdeObligationsResponse | null>(null);
  const [ilrs, setIlrs] = useState<IlrStatusRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/${portal}/compliance`;

  const loadObligations = () => api.listCdeObligations().then(setObligations).catch(() => setObligations({ organizations: [], obligations: [] }));
  useEffect(() => { loadObligations(); }, []);

  useEffect(() => {
    api.listIlrs(year).then((r) => setIlrs(r.reports)).catch(() => setIlrs([]));
  }, [year]);

  useEffect(() => {
    setProjects(null);
    setAmis(null);
    const from = new Date();
    const to = new Date(Date.now() + 90 * 86_400_000);
    Promise.all([
      api.getComplianceProjects(year),
      api.getComplianceAmis(year),
      api.getComplianceCalendar(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)),
      api.listAllocations(),
    ])
      .then(([p, a, c, al]) => {
        setProjects(p.projects);
        setAmis(a);
        setEvents(c.events);
        setAllocations(al);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, [year]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!projects || !amis || !events || !allocations || !obligations) return <p className="muted is-loading">Loading…</p>;

  const commitments = allocations.flatMap((a) => a.commitments.map((c) => ({ ...c, round: a.round })));
  const commitmentsMet = commitments.filter((c) => c.met).length;
  const behind = commitments.filter((c) => c.percent !== null && !c.met);
  const activeSubs = allocations.flatMap((a) =>
    a.subCdes.filter((s) => !s.planned && s.substantiallyAll !== null).map((s) => ({ ...s, threshold: a.threshold }))
  );
  const passing = activeSubs.filter((s) => (s.substantiallyAll ?? 0) >= s.threshold);
  const lowest = activeSubs.length ? Math.min(...activeSubs.map((s) => s.substantiallyAll ?? 0)) : null;
  const reinvesting = allocations.flatMap((a) =>
    a.subCdes.flatMap((s) => s.repayments.filter((r) => !r.exempt).map((r) => ({ ...r, code: s.code })))
  );

  const reviewKey = portal === "cde" ? "awaitingCdeReview" : "awaitingImpactReview";
  const overdue = projects.filter((p) => p.reportStatus === "overdue");
  const awaiting = projects.reduce((s, p) => s + p[reviewKey], 0);
  const issues = projects.reduce((s, p) => s + p.openIssues, 0);
  const exiting = projects.filter((p) => p.exitsWithin12Months);
  const started = amis.deals.filter((d) => d.valuesEntered > 0).length;
  const errors = amis.issues.filter((i) => i.level === "error").length;
  const exported = amis.deals.filter((d) => d.latestExport).length;
  const readinessPct = amis.deals.length ? Math.round((exported / amis.deals.length) * 100) : 0;

  const overdueObligations = obligations.obligations.flatMap((o) =>
    o.occurrences.filter((x) => x.status === "overdue").map((x) => ({ ...x, title: o.title, org: o.organization.name }))
  );
  const audit = obligations.obligations.find((o) => o.kind === "financial_audit") ?? null;
  const auditOpen = audit?.occurrences.find((x) => x.status !== "complete") ?? null;
  const auditDone = audit ? [...audit.occurrences].reverse().find((x) => x.status === "complete") ?? null : null;

  // Risk watch: only conditions the data can actually establish.
  const risks: { tone: string; title: string; text: string; link?: string; linkLabel?: string }[] = [
    ...overdueObligations.slice(0, 3).map((o) => ({
      tone: "danger",
      title: "CDE obligation",
      text: `${o.org}: ${o.title} for the period to ${fmtDate(o.periodEnd)} was due ${fmtDate(o.dueDate)} and isn't recorded.`,
      link: `${base}#cde-obligations`,
      linkLabel: "Open obligations",
    })),
    ...overdue.slice(0, 3).map((p) => ({
      tone: "danger",
      title: "Overdue",
      text: `${p.name}: ${p.nextItem?.title ?? "a requirement"} was due ${fmtDate(p.nextItem?.dueDate)}.`,
      link: `/${portal}/deals/${p.id}`,
      linkLabel: "Open deal",
    })),
    ...behind.map((c) => ({
      tone: "warning",
      title: "Commitment",
      text: `${c.round} ${c.label.toLowerCase()} at ${c.percent}% vs ${c.targetPercent}%. About ${fmtMillions(c.shortfall)} more needs to qualify.`,
      link: `${base}/allocations`,
      linkLabel: "Open allocation",
    })),
    ...reinvesting.map((r) => ({
      tone: r.daysLeft < 60 ? "danger" : "warning",
      title: "Reinvestment",
      text: `Sub-CDE ${r.code} must reinvest ${fmtMillions(r.principal)} of repaid principal by ${fmtDate(r.deadline)} (${r.daysLeft} days).`,
      link: `${base}/allocations`,
      linkLabel: "Track",
    })),
    ...(errors > 0
      ? [{ tone: "danger", title: "AMIS validation", text: `${errors} ${errors === 1 ? "error" : "errors"} in FY${year} TLR data would block export.`, link: `${base}/amis?year=${year}`, linkLabel: "Review" }]
      : []),
    ...exiting.slice(0, 3).map((p) => ({
      tone: "neutral",
      title: "Period ending",
      text: `${p.name} reaches the end of its compliance period on ${fmtDate(p.complianceEnd)}.`,
      link: `/${portal}/deals/${p.id}`,
      linkLabel: "Plan unwind",
    })),
  ];

  return (
    <>
      <div className="stat-grid">
        <Link className="stat-card stat-danger" to={`${base}/projects?year=${year}`}>
          <div className="stat-label">Reports overdue</div>
          <div className="stat-value c-danger">{overdue.length}</div>
          <div className="text-sm muted">{issues} open {issues === 1 ? "issue" : "issues"} across the portfolio</div>
        </Link>
        <Link className={`stat-card ${behind.length ? "stat-warning-top" : "stat-success-top"}`} to={`${base}/allocations`}>
          <div className="stat-label">Allocation Agreement commitments</div>
          <div className="stat-value">{commitments.length ? `${commitmentsMet} of ${commitments.length} met` : "—"}</div>
          <div className="text-sm muted">
            {commitments.length === 0
              ? "No targets entered"
              : behind.length
                ? `${behind[0].round} ${behind[0].label.toLowerCase()} behind target`
                : "All on target"}
          </div>
        </Link>
        <Link className={`stat-card ${passing.length < activeSubs.length ? "stat-danger" : "stat-success-top"}`} to={`${base}/allocations`}>
          <div className="stat-label">Substantially-all tests</div>
          <div className="stat-value">{activeSubs.length ? `${passing.length} of ${activeSubs.length} passing` : "—"}</div>
          <div className="text-sm muted">{lowest === null ? "No QEIs closed yet" : `Lowest ${lowest.toFixed(1)}%`}</div>
        </Link>
        <Link className="stat-card stat-info" to={`${base}/amis?year=${year}`}>
          <div className="stat-label">FY{year} TLR to CDFI Fund</div>
          <div className="stat-value">{readinessPct}% exported</div>
          <div className="text-sm muted">{started} of {amis.deals.length} projects started</div>
        </Link>
      </div>

      <div className="split">
        <div className="split-main">
          <div className="card">
            <div className="d-flex justify-between items-baseline">
              <h2 className="m-0 c-brand">Allocation Agreement commitments</h2>
            </div>
            <p className="text-sm muted mt-4">Calculated from project TLR data · QLICI-dollar weighted</p>
            {allocations.length === 0 && (
              <div className="empty-state">
                No allocations recorded yet. Add them under <Link to={`${base}/allocations`}>Allocations &amp; QEIs</Link>.
              </div>
            )}
            {allocations.map((a) => (
              <div key={a.id} className="commit-block">
                <div className="d-flex justify-between items-baseline flex-wrap gap-8">
                  <strong>{a.round} allocation</strong>
                  <span className="text-sm muted">
                    {fmtMillions(a.amount)} · {a.subCdes.filter((s) => !s.planned).length} sub-CDEs
                  </span>
                </div>
                {a.commitments.length === 0 && <p className="text-sm muted">No targets entered.</p>}
                {a.commitments.map((c) => (
                  <div key={c.id} className="commit-row">
                    <span className="commit-label">{c.label}</span>
                    <span className="commit-track">
                      <span className={`commit-fill ${c.met ? "" : "is-behind"}`} style={{ width: `${Math.min(100, c.percent ?? 0)}%` }} />
                      <span className="commit-target" style={{ left: `${c.targetPercent}%` }} />
                    </span>
                    <span className="commit-value">
                      {c.percent === null ? "—" : `${c.percent}%`} · target ≥{c.targetPercent}%
                    </span>
                    <span className={`badge ${c.percent === null ? "badge-neutral" : c.met ? "badge-success" : "badge-danger"}`}>
                      {c.percent === null ? "No data" : c.met ? "Met" : "Behind"}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="card">
            <div className="d-flex justify-between items-baseline flex-wrap gap-8">
              <h2 className="m-0 c-brand">FY{year} annual report to the CDFI Fund</h2>
              <Link to={`${base}/amis?year=${year}`}>Open AMIS Reporting</Link>
            </div>
            <div className="report-components">
              <div>
                <div className="d-flex justify-between">
                  <strong>Transaction Level Report</strong>
                  <span className="badge badge-info">{exported} of {amis.deals.length}</span>
                </div>
                <div className="progress mt-8">
                  <span style={{ width: `${readinessPct}%` }} />
                </div>
                <p className="text-sm muted">
                  {amis.deals.length - exported} still to export · {errors} validation {errors === 1 ? "error" : "errors"}.
                </p>
              </div>
              <div>
                <div className="d-flex justify-between">
                  <strong>Institution Level Report</strong>
                  {ilrs && ilrs.length > 0 && (
                    <span className={`badge ${ilrs.every((r) => r.certifiedOn) ? "badge-success" : "badge-neutral"}`}>
                      {ilrs.filter((r) => r.certifiedOn).length} of {ilrs.length} certified
                    </span>
                  )}
                </div>
                <p className="text-sm muted">
                  {(ilrs ?? []).map((r) => r.certifiedOn ? `${r.organization.name}: certified ${fmtDate(r.certifiedOn)}.` : r.started ? `${r.organization.name}: ${r.progress.answered} of ${r.progress.asked} answered.` : `${r.organization.name}: not started.`).join(" ")}{" "}
                  <Link to={`${base}/amis/ilr?year=${year}`}>Open ILR</Link>
                </p>
              </div>
              <div>
                <div className="d-flex justify-between">
                  <strong>Financial statement audit</strong>
                  {!audit ? (
                    <span className="badge badge-neutral">Not set up</span>
                  ) : auditOpen?.status === "overdue" ? (
                    <span className="badge badge-danger">Overdue</span>
                  ) : (
                    <span className="badge badge-neutral">Due {fmtDate(auditOpen?.dueDate)}</span>
                  )}
                </div>
                <p className="text-sm muted">
                  {!audit
                    ? "Add it under CDE obligations below."
                    : `${auditOpen ? `Period to ${fmtDate(auditOpen.periodEnd)}.` : ""}${auditDone ? ` Last completed ${fmtDate(auditDone.completedOn)}.` : ""}`}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="split-aside">
          <div className="card">
            <h2>Risk watch</h2>
            {risks.length === 0 && <p className="muted text-sm m-0">Nothing flagged.</p>}
            <ul className="attention-list">
              {risks.map((r, i) => (
                <li key={i} className={`tone-${r.tone}`}>
                  <strong>{r.title}</strong> · {r.text} {r.link && <Link to={r.link}>{r.linkLabel}</Link>}
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <div className="d-flex justify-between items-baseline">
              <h2 className="m-0">Projects</h2>
              <Link to={`${base}/projects?year=${year}`}>Open all {projects.length}</Link>
            </div>
            <div className="mini-tiles mt-12">
              <div><strong className="c-danger">{overdue.length}</strong><span>Reports overdue</span></div>
              <div><strong className="c-info">{awaiting}</strong><span>Awaiting your review</span></div>
              <div><strong className="c-danger">{issues}</strong><span>Open issues</span></div>
              <div><strong>{exiting.length}</strong><span>Exits in next 12 months</span></div>
            </div>
          </div>

          <div className="card">
            <div className="d-flex justify-between items-baseline">
              <h2 className="m-0">Next 90 days</h2>
              <Link to={`${base}/calendar`}>Full calendar</Link>
            </div>
            {events.length === 0 && <p className="muted text-sm">Nothing due.</p>}
            <ul className="date-list">
              {events.slice(0, 8).map((e) => (
                <li key={e.id}>
                  <span className="date-list-date">{fmtDate(e.date).slice(0, 5)}</span>
                  <span className="date-list-title">
                    {e.title} · <span className="muted">{e.dealName}</span>
                  </span>
                  <span className="level-tag level-project">Project</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div id="cde-obligations" className="mt-16">
        <CdeObligations onChange={loadObligations} />
      </div>
    </>
  );
}
