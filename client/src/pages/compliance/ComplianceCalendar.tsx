import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ComplianceEvent } from "../../api/client";
import { humanize } from "../../utils/format";
import { fmtDate, type CompliancePortal } from "./complianceShared";

/**
 * Every deadline across the user's deals (concept screen 6).
 *
 * Deadlines come from the requirement instances the platform already generates from each
 * requirement's due rule, plus issue due dates and the end of each compliance period. The
 * concept's other levels (CDE, allocation, sub-CDE) are listed in the filter but disabled:
 * they need records that don't exist yet, and an empty filter would imply there is simply
 * nothing due at that level.
 */
type View = "month" | "list";
const LEVELS = [
  { key: "cde", label: "CDE", note: "Board, audit, AMIS, investor reporting", available: true },
  { key: "allocation", label: "Allocation", note: "Form 8874-A, planned QEIs", available: true },
  { key: "sub_cde", label: "Sub-CDE", note: "Credits, tests, reinvestment", available: true },
  { key: "project", label: "Project", note: "QALICB reporting, deadlines", available: true },
];
const LEVEL_LABEL: Record<string, string> = Object.fromEntries(LEVELS.map((l) => [l.key, l.label]));

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Builds a minimal iCalendar file so the calendar can be imported into Outlook or Google. */
function toIcs(events: ComplianceEvent[]) {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Impact Marketplace//NMTC Compliance//EN", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    const day = e.date.slice(0, 10).replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@nmtc-compliance`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `SUMMARY:${esc(`${e.title} · ${e.dealName}`)}`,
      `DESCRIPTION:${esc(e.owner ? `Owner: ${e.owner}` : "NMTC compliance deadline")}`,
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export default function ComplianceCalendar({ portal }: { portal: CompliancePortal }) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  });
  const [view, setView] = useState<View>("month");
  const [events, setEvents] = useState<ComplianceEvent[] | null>(null);
  const [upcoming, setUpcoming] = useState<ComplianceEvent[]>([]);
  const [selected, setSelected] = useState<ComplianceEvent | null>(null);
  const [shown, setShown] = useState<Record<string, boolean>>({ cde: true, allocation: true, sub_cde: true, project: true });
  const visible = (e: ComplianceEvent) => shown[e.level] !== false;
  const [error, setError] = useState<string | null>(null);

  const monthEnd = useMemo(() => new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)), [month]);

  useEffect(() => {
    setEvents(null);
    setSelected(null);
    const after = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
    const horizon = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 7, 0));
    Promise.all([api.getComplianceCalendar(iso(month), iso(monthEnd)), api.getComplianceCalendar(iso(after), iso(horizon))])
      .then(([m, u]) => {
        setEvents(m.events);
        setUpcoming(u.events);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, [month, monthEnd]);

  function shift(n: number) {
    setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + n, 1)));
  }

  function subscribe() {
    const all = [...(events ?? []), ...upcoming];
    const url = URL.createObjectURL(new Blob([toIcs(all)], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "nmtc-compliance-deadlines.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <div className="alert alert-error">{error}</div>;

  // Month grid: leading days from the previous month so weeks start on Sunday.
  const firstWeekday = month.getUTCDay();
  const daysInMonth = monthEnd.getUTCDate();
  const cells = Array.from({ length: Math.ceil((firstWeekday + daysInMonth) / 7) * 7 }, (_, i) => {
    const day = i - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });
  const byDay = new Map<number, ComplianceEvent[]>();
  const monthEvents = (events ?? []).filter(visible);
  for (const e of monthEvents) {
    const d = new Date(e.date).getUTCDate();
    byDay.set(d, [...(byDay.get(d) ?? []), e]);
  }
  const today = new Date();
  const isThisMonth = today.getUTCFullYear() === month.getUTCFullYear() && today.getUTCMonth() === month.getUTCMonth();

  // The rule table summarises how each kind of deadline is generated, from the rules in use.
  const rules = new Map<string, { title: string; cadence: string; category: string; level: string; count: number }>();
  for (const e of [...(events ?? []), ...upcoming]) {
    if (!e.rule) continue;
    // Credit dates differ only by year number in the title, so they share one rule row.
    const ruleKey = e.title.replace(/\(year \d+, \d+%\)/, "").trim();
    const r = rules.get(ruleKey) ?? { title: ruleKey, cadence: e.rule.cadence, category: e.rule.category, level: e.level, count: 0 };
    r.count++;
    rules.set(ruleKey, r);
  }

  return (
    <>
      <div className="d-flex justify-between items-center flex-wrap gap-8 mb-12">
        <span className="text-sm muted">Every deadline across your deals.</span>
        <button className="btn-secondary" onClick={subscribe} disabled={!events}>
          Download calendar (.ics)
        </button>
      </div>

      <div className="split">
        <div className="split-main">
          <div className="card">
            <div className="d-flex justify-between items-center flex-wrap gap-8">
              <div className="d-flex items-center gap-8">
                <button className="btn-secondary" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
                <button className="btn-secondary" onClick={() => shift(1)} aria-label="Next month">›</button>
                <h2 className="m-0">{month.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
              </div>
              <div className="d-flex items-center gap-8">
                <span className="text-sm muted">{events ? `${monthEvents.length} ${monthEvents.length === 1 ? "deadline" : "deadlines"} shown` : ""}</span>
                <div className="segmented" role="group" aria-label="Calendar view">
                  <button className={view === "month" ? "active" : ""} onClick={() => setView("month")}>Month</button>
                  <button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>List</button>
                </div>
              </div>
            </div>

            {!events ? (
              <p className="muted is-loading">Loading…</p>
            ) : view === "month" ? (
              <div className="cal-grid mt-12">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d} className="cal-head">{d}</div>
                ))}
                {cells.map((day, i) => (
                  <div key={i} className={`cal-cell ${day === null ? "cal-empty" : ""}`}>
                    {day !== null && (
                      <>
                        <span className={`cal-day ${isThisMonth && day === today.getUTCDate() ? "cal-today" : ""}`}>{day}</span>
                        {(byDay.get(day) ?? []).map((e) => (
                          <button
                            key={e.id}
                            className={`cal-event ev-${e.status} lv-${e.level} ${selected?.id === e.id ? "is-selected" : ""}`}
                            onClick={() => setSelected(e)}
                            title={`${e.title} · ${e.dealName}`}
                          >
                            {e.dealName}: {e.title}
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="table-wrap mt-12">
                <table>
                  <thead><tr><th>Date</th><th>Deadline</th><th>Project</th><th>Status</th></tr></thead>
                  <tbody>
                    {monthEvents.map((e) => (
                      <tr key={e.id} className={`row-selectable ${selected?.id === e.id ? "is-selected" : ""}`} onClick={() => setSelected(e)}>
                        <td>{fmtDate(e.date)}</td>
                        <td>{e.title} <span className={`level-tag level-${e.level}`}>{LEVEL_LABEL[e.level]}</span></td>
                        <td>{e.dealName}</td>
                        <td><span className={`badge ${e.status === "overdue" ? "badge-danger" : e.status === "complete" ? "badge-success" : "badge-neutral"}`}>{humanize(e.status)}</span></td>
                      </tr>
                    ))}
                    {monthEvents.length === 0 && <tr><td className="state-cell" colSpan={4}>Nothing due this month.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="split-aside">
          <div className="card">
            <h2>Show</h2>
            {LEVELS.map((l) => (
              <label key={l.key} className={`level-filter ${l.available ? "" : "is-unavailable"}`}>
                <input
                  type="checkbox"
                  checked={l.available && shown[l.key] !== false}
                  disabled={!l.available}
                  onChange={(e) => setShown({ ...shown, [l.key]: e.target.checked })}
                />
                <span className={`level-tag level-${l.key}`}>{l.label}</span>
                <span className="text-sm flex-1">{l.note}</span>
                <span className="text-sm muted">{l.available ? [...(events ?? []), ...upcoming].filter((e) => e.level === l.key).length : ""}</span>
              </label>
            ))}
            <p className="text-sm muted mb-0">
              CDE-level obligations (advisory board, audit, annual report) aren't recorded yet.
            </p>
          </div>

          {selected && (
            <div className="card">
              <div className="d-flex gap-8">
                <span className={`level-tag level-${selected.level}`}>{LEVEL_LABEL[selected.level]}</span>
                <span className={`badge ${selected.status === "overdue" ? "badge-danger" : selected.status === "complete" ? "badge-success" : "badge-warning"}`}>{humanize(selected.status)}</span>
              </div>
              <h3 className="mt-8">{selected.dealName} · {selected.title}</h3>
              <div className="field"><div className="field-label">Due</div><div className="field-value">{fmtDate(selected.date)}</div></div>
              {selected.owner && <div className="field"><div className="field-label">Owner</div><div className="field-value">{selected.owner}</div></div>}
              {selected.rule && (
                <div className="field">
                  <div className="field-label">Rule</div>
                  <div className="field-value">{selected.kind === "obligation" ? `${selected.rule.cadence} · ${selected.rule.category}` : `${humanize(selected.rule.cadence)} · ${humanize(selected.rule.category)}`}</div>
                </div>
              )}
              <div className="btn-row">
                {selected.instanceId && <Link className="btn" to={`/${portal}/deals/${selected.dealId}/deadlines`}>Open deadlines</Link>}
                {selected.kind === "obligation" && <Link className="btn" to={`/${portal}/compliance#cde-obligations`}>Open CDE obligations</Link>}
                {selected.kind === "allocation" && <Link className="btn" to={`/${portal}/compliance/allocations`}>Open Allocations &amp; QEIs</Link>}
                {selected.dealId && <Link className="btn btn-secondary" to={`/${portal}/deals/${selected.dealId}`}>Open deal</Link>}
              </div>
            </div>
          )}

          <div className="card">
            <h2>Next six months</h2>
            {upcoming.length === 0 && <p className="muted text-sm m-0">Nothing scheduled.</p>}
            <ul className="date-list">
              {upcoming.filter(visible).slice(0, 10).map((e) => (
                <li key={e.id}>
                  <span className="date-list-date">{fmtDate(e.date).slice(0, 5)}</span>
                  <span className="date-list-title">{e.title} · <span className="muted">{e.dealName}</span></span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="d-flex justify-between items-baseline flex-wrap gap-8">
          <h2 className="m-0">How deadlines are created</h2>
          <span className="text-sm muted">Generated from each deal's requirement rules</span>
        </div>
        <div className="table-wrap mt-12">
          <table>
            <thead><tr><th>Deadline</th><th>Category</th><th>Timing</th><th>Level</th><th className="ta-right">In view</th></tr></thead>
            <tbody>
              {[...rules.values()].map((r) => (
                <tr key={r.title}>
                  <td>{r.title}</td>
                  <td>{humanize(r.category)}</td>
                  <td>{humanize(r.cadence)}</td>
                  <td><span className={`level-tag level-${r.level}`}>{LEVEL_LABEL[r.level]}</span></td>
                  <td className="ta-right">{r.count}</td>
                </tr>
              ))}
              {rules.size === 0 && <tr><td className="state-cell" colSpan={5}>No generated deadlines in this window.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
