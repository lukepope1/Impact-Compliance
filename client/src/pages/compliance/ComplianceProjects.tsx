import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ComplianceProject } from "../../api/client";
import { useReportingYear } from "../shared/ReportingYear";
import {
  REPORT_BADGE,
  REPORT_STATUSES,
  fmtDate,
  fmtMillions,
  fmtMonthYear,
  reportLabel,
  type CompliancePortal,
} from "./complianceShared";

/**
 * Every deal in its compliance period with this year's reporting status (concept screen 3).
 *
 * The readiness bar, the counts and the attention list are all derived from the same rows,
 * so a number on the bar always matches the rows the matching filter shows.
 */
type Filter = "all" | "action" | "exiting";

export default function ComplianceProjects({ portal }: { portal: CompliancePortal }) {
  const [year] = useReportingYear();
  const [projects, setProjects] = useState<ComplianceProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    setProjects(null);
    api
      .getComplianceProjects(year)
      .then((r) => setProjects(r.projects))
      .catch((e) => setError(String(e.message ?? e)));
  }, [year]);

  // "Needs action" means something this portal can act on now, not merely anything open.
  const needsAction = (p: ComplianceProject) =>
    p.reportStatus === "overdue" ||
    p.openIssues > 0 ||
    (portal === "cde" ? p.awaitingCdeReview > 0 : p.awaitingImpactReview > 0);

  const shown = useMemo(() => {
    if (!projects) return null;
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => (filter === "action" ? needsAction(p) : filter === "exiting" ? p.exitsWithin12Months || p.complianceComplete : true))
      .filter((p) => !q || `${p.name} ${p.dealCode} ${p.location ?? ""}`.toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, filter, search, portal]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!projects || !shown) return <p className="muted is-loading">Loading…</p>;

  const inPeriod = projects.filter((p) => !p.complianceComplete).length;
  const outstanding = projects.reduce((s, p) => s + p.qliciOutstanding, 0);
  const notes = projects.reduce((s, p) => s + p.noteCount, 0);
  const awaitingMe = projects.reduce((s, p) => s + (portal === "cde" ? p.awaitingCdeReview : p.awaitingImpactReview), 0);
  const overdueReports = projects.filter((p) => p.reportStatus === "overdue").length;
  const exiting = projects.filter((p) => p.exitsWithin12Months).length;
  const counts = REPORT_STATUSES.map((s) => ({ ...s, count: projects.filter((p) => p.reportStatus === s.key).length }));
  const ready = projects.filter((p) => p.reportStatus === "approved" || p.reportStatus === "exported").length;

  const attention = projects
    .flatMap((p) => {
      const items: { tone: string; text: string; link: string; linkLabel: string }[] = [];
      if (p.reportStatus === "overdue" && p.nextItem)
        items.push({ tone: "danger", text: `${p.nextItem.title} overdue since ${fmtDate(p.nextItem.dueDate)}.`, link: `/${portal}/deals/${p.id}`, linkLabel: "Open deal" });
      if (p.openIssues > 0)
        items.push({ tone: "warning", text: `${p.openIssues} open ${p.openIssues === 1 ? "issue" : "issues"}.`, link: `/${portal}/deals/${p.id}/issues`, linkLabel: "View issues" });
      const reviews = portal === "cde" ? p.awaitingCdeReview : p.awaitingImpactReview;
      if (reviews > 0)
        items.push({ tone: "info", text: `${reviews} ${reviews === 1 ? "submission" : "submissions"} waiting on your review.`, link: `/${portal}/deals/${p.id}/review-queue`, linkLabel: "Review" });
      return items.map((i) => ({ ...i, project: p.name }));
    })
    .slice(0, 8);

  // Timeline spans every period on the page, so bars are comparable at a glance.
  const starts = projects.map((p) => p.complianceStart).filter(Boolean).map((d) => new Date(d!).getUTCFullYear());
  const ends = projects.map((p) => p.complianceEnd).filter(Boolean).map((d) => new Date(d!).getUTCFullYear() + 1);
  const minY = starts.length ? Math.min(...starts) : new Date().getUTCFullYear() - 1;
  const maxY = ends.length ? Math.max(...ends) : minY + 8;
  const span = Math.max(1, maxY - minY);
  const pos = (iso: string) => {
    const d = new Date(iso);
    return ((d.getUTCFullYear() + d.getUTCMonth() / 12 - minY) / span) * 100;
  };
  const todayPos = pos(new Date().toISOString());

  return (
    <>
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-value">{inPeriod}</div>
          <div className="stat-label">Projects in compliance period</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{fmtMillions(outstanding)}</div>
          <div className="stat-label">QLICIs outstanding · {notes} {notes === 1 ? "note" : "notes"}</div>
        </div>
        <button className="stat-card" onClick={() => setFilter("action")}>
          <div className="stat-value c-info">{awaitingMe}</div>
          <div className="stat-label">Waiting on your review</div>
        </button>
        <button className="stat-card" onClick={() => setFilter("action")}>
          <div className="stat-value c-danger">{overdueReports}</div>
          <div className="stat-label">Reports overdue</div>
        </button>
        <button className="stat-card" onClick={() => setFilter("exiting")}>
          <div className="stat-value">{exiting}</div>
          <div className="stat-label">Exits in next 12 months</div>
        </button>
      </div>

      <div className="card">
        <div className="d-flex justify-between items-baseline flex-wrap gap-8">
          <h2 className="m-0 c-brand">FY{year} report readiness</h2>
          <span className="text-sm">
            <strong>{ready} of {projects.length}</strong> projects approved or exported
          </span>
        </div>
        {/* Width is proportional to project count, and empty statuses take no space. */}
        <div className="readiness-bar mt-12" role="img" aria-label={counts.filter((c) => c.count).map((c) => `${c.label} ${c.count}`).join(", ")}>
          {counts.filter((c) => c.count > 0).map((c) => (
            <span key={c.key} className={c.className} style={{ flexGrow: c.count }} title={`${c.label}: ${c.count}`} />
          ))}
        </div>
        <div className="readiness-legend">
          {counts.filter((c) => c.count > 0).map((c) => (
            <span key={c.key}>
              <i className={c.className} /> {c.label} · {c.count}
            </span>
          ))}
        </div>
        <p className="text-sm muted mb-0">
          A project's status is its least advanced requirement for the year; one with an exported TLR workbook counts as
          exported.
        </p>
      </div>

      <div className="split">
        <div className="split-main">
          <div className="card">
            <div className="d-flex justify-between items-center flex-wrap gap-8 mb-12">
              <h2 className="m-0">Projects</h2>
              <div className="d-flex gap-8 items-center flex-wrap">
                <input type="search" placeholder="Search projects…" value={search} onChange={(e) => setSearch(e.target.value)} />
                <div className="segmented" role="group" aria-label="Filter projects">
                  <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>All {projects.length}</button>
                  <button className={filter === "action" ? "active" : ""} onClick={() => setFilter("action")}>
                    Needs action {projects.filter(needsAction).length}
                  </button>
                  <button className={filter === "exiting" ? "active" : ""} onClick={() => setFilter("exiting")}>
                    Exiting {projects.filter((p) => p.exitsWithin12Months || p.complianceComplete).length}
                  </button>
                </div>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Closed</th>
                    <th>Compliance year</th>
                    <th className="ta-right">QLICI</th>
                    <th>FY{year} report</th>
                    <th>Issues</th>
                    <th>Next item</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <Link to={`/${portal}/deals/${p.id}`}>{p.name}</Link>
                        <div className="text-sm muted">{[p.dealCode, p.location].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td>{fmtMonthYear(p.closingDate)}</td>
                      <td>
                        {p.complianceComplete ? "Complete" : p.complianceYear ? `Year ${p.complianceYear} of 7` : "—"}
                        {p.complianceYear && (
                          <div className="year-pips" aria-hidden="true">
                            {Array.from({ length: 7 }, (_, i) => (
                              <i key={i} className={i < p.complianceYear! ? "on" : ""} />
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="ta-right">{fmtMillions(p.qliciTotal)}</td>
                      <td>
                        <span className={`badge ${REPORT_BADGE[p.reportStatus]}`}>{reportLabel(p.reportStatus)}</span>
                      </td>
                      <td>{p.openIssues > 0 ? <span className="badge badge-danger">{p.openIssues}</span> : <span className="muted">—</span>}</td>
                      <td className="text-sm">
                        {p.nextItem ? (
                          <span className={p.nextItem.overdue ? "c-danger" : ""}>
                            {p.nextItem.title} · {fmtDate(p.nextItem.dueDate)}
                          </span>
                        ) : (
                          <span className="muted">Nothing open</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {shown.length === 0 && (
                    <tr>
                      <td className="state-cell" colSpan={7}>No projects match.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="d-flex justify-between items-baseline">
              <h2 className="m-0">Compliance periods</h2>
              <span className="text-sm muted">7-year periods from closing</span>
            </div>
            <div className="timeline">
              <div className="timeline-axis">
                {Array.from({ length: Math.floor(span / 2) + 1 }, (_, i) => minY + i * 2).map((y) => (
                  <span key={y} style={{ left: `${((y - minY) / span) * 100}%` }}>{y}</span>
                ))}
              </div>
              {projects.map((p) => (
                <div key={p.id} className="timeline-row">
                  <span className="timeline-label">{p.name}</span>
                  <span className="timeline-track">
                    {p.complianceStart && p.complianceEnd ? (
                      <span
                        className={`timeline-bar ${p.complianceComplete ? "complete" : ""}`}
                        style={{ left: `${pos(p.complianceStart)}%`, width: `${pos(p.complianceEnd) - pos(p.complianceStart)}%` }}
                        title={`${fmtDate(p.complianceStart)} – ${fmtDate(p.complianceEnd)}`}
                      />
                    ) : (
                      <span className="text-sm muted">No closing date</span>
                    )}
                    <span className="timeline-today" style={{ left: `${todayPos}%` }} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="split-aside">
          <div className="card">
            <h2>Needs your attention</h2>
            {attention.length === 0 && <p className="muted text-sm m-0">Nothing needs action right now.</p>}
            <ul className="attention-list">
              {attention.map((a, i) => (
                <li key={i} className={`tone-${a.tone}`}>
                  <strong>{a.project}</strong> · {a.text} <Link to={a.link}>{a.linkLabel}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <h2>Exits & unwinds</h2>
            {projects.filter((p) => p.exitsWithin12Months || p.complianceComplete).length === 0 && (
              <p className="muted text-sm m-0">No compliance periods end in the next 12 months.</p>
            )}
            {projects
              .filter((p) => p.exitsWithin12Months || p.complianceComplete)
              .map((p) => (
                <div key={p.id} className="field">
                  <div className="field-label">{p.name}</div>
                  <div className="field-value">
                    {p.complianceComplete ? "Period ended" : "Period ends"} {fmtDate(p.complianceEnd)}
                  </div>
                </div>
              ))}
          </div>

          <div className="card">
            <h2>By allocation</h2>
            <p className="muted text-sm m-0">
              Grouping by allocation needs allocation records, which arrive with Allocations &amp; QEIs.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
