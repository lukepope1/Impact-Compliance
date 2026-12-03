import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useReportingYear, YearPicker } from "../shared/ReportingYear";
import type { CompliancePortal } from "./complianceShared";

/**
 * The Compliance area: one portfolio-wide view with tabs for Overview, Projects,
 * Allocations & QEIs, AMIS Reporting, Calendar and Documents.
 *
 * Every tab shares the reporting year, held in ?year= so it carries from tab to tab and
 * survives a reload. The tabs are portfolio-level; each project row links on to that deal's
 * own screens, which keep their own deal navigation.
 */
const TABS = [
  { path: "", label: "Overview", title: "Compliance Overview" },
  { path: "projects", label: "Projects", title: "Project Portfolio" },
  { path: "allocations", label: "Allocations & QEIs", title: "Allocations & QEIs" },
  { path: "amis", label: "AMIS Reporting", title: "AMIS Reporting" },
  { path: "calendar", label: "Calendar", title: "Compliance Calendar" },
  { path: "documents", label: "Documents", title: "Documents" },
];

export default function ComplianceLayout({ portal }: { portal: CompliancePortal }) {
  const [year, setYear] = useReportingYear();
  const { pathname } = useLocation();
  const base = `/${portal}/compliance`;
  const current = pathname.replace(base, "").replace(/^\//, "").split("/")[0];
  const tab = TABS.find((t) => t.path === current) ?? TABS[0];

  return (
    <main className="compliance">
      <p className="text-sm muted mb-4">
        Compliance{tab.path ? ` / ${tab.label}` : ""}
      </p>
      <div className="compliance-header">
        <h1 className="m-0">{tab.title}</h1>
        {/* The calendar navigates by month rather than reporting year, so it has no picker. */}
        {tab.path !== "calendar" && <YearPicker year={year} onChange={setYear} id="compliance-year" />}
      </div>

      <nav className="compliance-tabs" aria-label="Compliance sections">
        {TABS.map((t) => (
          <NavLink key={t.path} to={`${base}${t.path ? `/${t.path}` : ""}?year=${year}`} end={t.path === ""}>
            {t.label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </main>
  );
}
