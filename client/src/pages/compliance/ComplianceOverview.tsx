import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ComplianceAmis, type ComplianceEvent, type ComplianceProject } from "../../api/client";
import { useReportingYear } from "../shared/ReportingYear";
import { fmtDate, type CompliancePortal } from "./complianceShared";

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
  const [error, setError] = useState<string | null>(null);
  const base = `/${portal}/compliance`;

  useEffect(() => {
    setProjects(null);
    setAmis(null);
    const from = new Date();
    const to = new Date(Date.now() + 90 * 86_400_000);
    Promise.all([
      api.getComplianceProjects(year),
      api.getComplianceAmis(year),
      api.getComplianceCalendar(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)),
    ])
      .then(([p, a, c]) => {
        setProjects(p.projects);
        setAmis(a);
        setEvents(c.events);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, [year]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!projects || !amis || !events) return <p className="muted is-loading">Loading…</p>;

  const reviewKey = portal === "cde" ? "awaitingCdeReview" : "awaitingImpactReview";
  const overdue = projects.filter((p) => p.reportStatus === "overdue");
  const awaiting = projects.reduce((s, p) => s + p[reviewKey], 0);
  const issues = projects.reduce((s, p) => s + p.openIssues, 0);
  const exiting = projects.filter((p) => p.exitsWithin12Months);
  const started = amis.deals.filter((d) => d.valuesEntered > 0).length;
  const errors = amis.issues.filter((i) => i.level === "error").length;
  const exported = amis.deals.filter((d) => d.latestExport).length;
  const readinessPct = amis.deals.length ? Math.round((exported / amis.deals.length) * 100) : 0;

  // Risk watch: only conditions the data can actually establish.
  const risks: { tone: string; title: string; text: string; link?: string; linkLabel?: string }[] = [
    ...overdue.slice(0, 3).map((p) => ({
      tone: "danger",
      title: "Overdue",
      text: `${p.name}: ${p.nextItem?.title ?? "a requirement"} was due ${fmtDate(p.nextItem?.dueDate)}.`,
      link: `/${portal}/deals/${p.id}`,
      linkLabel: "Open deal",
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
        <div className="stat-card stat-pending">
          <div className="stat-label">Allocation Agreement commitments</div>
          <div className="stat-value muted">—</div>
          <div className="text-sm muted">Needs allocation records</div>
        </div>
        <div className="stat-card stat-pending">
          <div className="stat-label">Substantially-all tests</div>
          <div className="stat-value muted">—</div>
          <div className="text-sm muted">Needs sub-CDE and QEI records</div>
        </div>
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
            <div className="empty-state">
              Commitments such as areas of higher distress, non-metropolitan counties and unrelated QALICBs are
              measured per allocation. They will be calculated here from project TLR data once allocations, sub-CDEs
              and QEIs are recorded under <Link to={`${base}/allocations?year=${year}`}>Allocations &amp; QEIs</Link>.
            </div>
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
                  <span className="badge badge-neutral">Not tracked</span>
                </div>
                <p className="text-sm muted">Scoped as an open item in the concept; not yet built.</p>
              </div>
              <div>
                <div className="d-flex justify-between">
                  <strong>Financial statement audit</strong>
                  <span className="badge badge-neutral">Not tracked</span>
                </div>
                <p className="text-sm muted">CDE-level obligations are not yet recorded.</p>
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
    </>
  );
}
