import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ChecklistCell, type ComplianceDocuments as DocsData } from "../../api/client";
import { useReportingYear } from "../shared/ReportingYear";
import type { CompliancePortal } from "./complianceShared";

/**
 * The document checklist across every deal for a reporting year (concept screen 7).
 *
 * Columns are the requirements actually configured on these deals, and each cell is the
 * state of that requirement for the year — so a gap in the grid is a real obligation not
 * yet met, not a guess at what a deal "usually" needs. Prior-year items stay listed until
 * resolved, even once that year's AMIS report has gone in.
 */
const CELL: Record<ChecklistCell, { icon: string; label: string; className: string }> = {
  verified: { icon: "✓", label: "Verified", className: "chk-verified" },
  awaiting_review: { icon: "●", label: "Awaiting review", className: "chk-review" },
  missing: { icon: "✕", label: "Missing or overdue", className: "chk-missing" },
  not_due: { icon: "◷", label: "Not yet due", className: "chk-notdue" },
  not_required: { icon: "–", label: "Not required", className: "chk-na" },
};

export default function ComplianceDocuments({ portal }: { portal: CompliancePortal }) {
  const [year, setYear] = useReportingYear();
  const [data, setData] = useState<DocsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    api
      .getComplianceDocuments(year)
      .then(setData)
      .catch((e) => setError(String(e.message ?? e)));
  }, [year]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return <p className="muted is-loading">Loading…</p>;

  const missing = data.rows.flatMap((r) => data.columns.filter((c) => r.cells[c] === "missing").map((c) => ({ row: r, column: c })));
  const pct = data.totals.required ? Math.round((data.totals.verified / data.totals.required) * 100) : 0;

  return (
    <>
      {data.priorYearOpen.length > 0 && (
        <div className="alert alert-warning d-flex justify-between items-center flex-wrap gap-8">
          <span>
            <strong>{data.priorYearOpen.length} FY{year - 1} {data.priorYearOpen.length === 1 ? "item is" : "items are"} still open.</strong>{" "}
            Prior-year items stay open until closed, even after that year's AMIS report is submitted.
          </span>
          <button className="btn-secondary" onClick={() => setYear(year - 1)}>View FY{year - 1}</button>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">FY{year} required items met</div>
          <div className="stat-value">
            {data.totals.verified} <span className="text-sm muted">of {data.totals.required}</span>
          </div>
          <div className="progress mt-8"><span className="progress-success" style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="stat-card stat-danger">
          <div className="stat-label">Missing or overdue</div>
          <div className="stat-value c-danger">{data.totals.missing}</div>
        </div>
        <div className="stat-card stat-info">
          <div className="stat-label">Awaiting review</div>
          <div className="stat-value c-info">{data.totals.awaitingReview}</div>
        </div>
        <div className="stat-card stat-pending">
          <div className="stat-label">Expired or expiring in 60 days</div>
          <div className="stat-value muted">—</div>
          <div className="text-sm muted">Documents don't carry expiry dates yet</div>
        </div>
      </div>

      <div className="split">
        <div className="split-main">
          <div className="card">
            <div className="d-flex justify-between items-baseline flex-wrap gap-8">
              <h2 className="m-0 c-brand">FY{year} document checklist</h2>
              <span className="text-sm muted">Select a project to open its documents</span>
            </div>
            <div className="table-wrap mt-12">
              <table className="checklist">
                <thead>
                  <tr>
                    <th>Project</th>
                    {data.columns.map((c) => <th key={c} className="ta-center">{c}</th>)}
                    <th className="ta-right">Files</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link to={`/${portal}/deals/${r.id}/documents`}>{r.name}</Link>
                        <div className="text-sm muted">{r.dealCode}</div>
                      </td>
                      {data.columns.map((c) => {
                        const cell = CELL[r.cells[c]];
                        return (
                          <td key={c} className="ta-center">
                            <span className={`chk ${cell.className}`} title={cell.label} aria-label={cell.label}>{cell.icon}</span>
                          </td>
                        );
                      })}
                      <td className="ta-right">{r.documentCount}</td>
                    </tr>
                  ))}
                  {data.columns.length === 0 && (
                    <tr><td className="state-cell" colSpan={2}>No requirements have a reporting period in FY{year}.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="readiness-legend">
              {Object.values(CELL).map((c) => (
                <span key={c.label}><span className={`chk ${c.className}`}>{c.icon}</span> {c.label}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="split-aside">
          <div className="card">
            <div className="d-flex justify-between items-baseline">
              <h2 className="m-0">Missing &amp; overdue</h2>
              <span className="text-sm muted">{missing.length} open</span>
            </div>
            {missing.length === 0 && <p className="muted text-sm">Nothing missing for FY{year}.</p>}
            <ul className="attention-list mt-12">
              {missing.slice(0, 10).map((m, i) => (
                <li key={i} className="tone-danger">
                  <strong>{m.row.name}</strong> · {m.column}{" "}
                  <Link to={`/${portal}/deals/${m.row.id}/deadlines`}>Open</Link>
                </li>
              ))}
            </ul>
          </div>

          {data.priorYearOpen.length > 0 && (
            <div className="card">
              <h2>Still open from FY{year - 1}</h2>
              <ul className="attention-list">
                {data.priorYearOpen.slice(0, 8).map((p, i) => (
                  <li key={i} className="tone-warning">
                    <strong>{p.dealName}</strong> · {p.title}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card">
            <h2>Not built yet</h2>
            <p className="text-sm m-0">
              Folder view by CDE, allocation and sub-CDE; QALICB request tracking with reminders; and "Supports" links
              tying each file to the TLR fields it backs up.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
