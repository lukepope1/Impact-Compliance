import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  api,
  type AllocationDetail,
  type CommitmentMetric,
  type Organization,
  type SubCdeRow,
} from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { fmtDate, fmtMillions, fmtMonthYear, type CompliancePortal } from "./complianceShared";
import QeiChecklist from "./QeiChecklist";

/**
 * Allocations & QEIs (concept screen 4).
 *
 * Every figure is calculated from the records entered here and the deals they link to:
 * credits from the 39% schedule, substantially-all from QLICIs outstanding against QEIs,
 * commitment positions from the deals' TLR flags weighted by QLICI dollars, reinvestment
 * windows from the QLICI payment ledger. See server/src/lib/allocationMetrics.ts.
 */
const METRICS: { key: CommitmentMetric; label: string }[] = [
  { key: "areas_of_higher_distress", label: "Areas of higher distress" },
  { key: "non_metropolitan", label: "Non-metropolitan counties" },
  { key: "flexible_terms", label: "Flexible or non-traditional terms" },
  { key: "unrelated_qalicbs", label: "Unrelated QALICBs" },
];

const today = () => new Date().toISOString().slice(0, 10);

export default function ComplianceAllocations({ portal }: { portal: CompliancePortal }) {
  const [allocations, setAllocations] = useState<AllocationDetail[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [panel, setPanel] = useState<"none" | "allocation" | "subcde" | "commitments" | "payment">("none");

  function load(keepSelection = true) {
    api
      .listAllocations()
      .then((rows) => {
        setAllocations(rows);
        setSelectedId((cur) => (keepSelection && cur && rows.some((r) => r.id === cur) ? cur : rows[0]?.id ?? null));
      })
      .catch((e) => setError(String(e.message ?? e)));
  }

  useEffect(() => load(false), []);

  const a = useMemo(() => allocations?.find((x) => x.id === selectedId) ?? null, [allocations, selectedId]);

  async function act(fn: () => Promise<unknown>, done: string) {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      setPanel("none");
      load();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  if (!allocations) return error ? <div className="alert alert-error">{error}</div> : <p className="muted is-loading">Loading…</p>;

  return (
    <>
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-info">{notice}</div>}

      <div className="btn-row justify-between items-center mb-12">
        <span className="text-sm muted">One sub-CDE, one QEI and one project per deal, tracked by allocation.</span>
        <div className="btn-row">
          <button className="btn-secondary" onClick={() => setPanel(panel === "allocation" ? "none" : "allocation")}>Add allocation</button>
          {a && <button onClick={() => setPanel(panel === "subcde" ? "none" : "subcde")}>New sub-CDE &amp; QEI</button>}
        </div>
      </div>

      {panel === "allocation" && <AllocationForm portal={portal} onSave={(d) => act(() => api.createAllocation(d), `Added ${d.round} allocation.`)} onCancel={() => setPanel("none")} />}

      {allocations.length === 0 ? (
        <div className="card empty-state">
          No allocations recorded yet. Add one to start tracking sub-CDEs, QEIs, credits and substantially-all tests.
        </div>
      ) : (
        <>
          <div className="alloc-cards">
            {allocations.map((x) => (
              <button key={x.id} className={`alloc-card ${x.id === selectedId ? "is-selected" : ""}`} onClick={() => setSelectedId(x.id)}>
                <div className="d-flex justify-between">
                  <strong>{x.round}</strong>
                  <strong>{fmtMillions(x.amount)}</strong>
                </div>
                <div className="progress mt-8">
                  <span className={x.remaining === 0 ? "progress-success" : ""} style={{ width: `${Math.min(100, (x.issued / x.amount) * 100)}%` }} />
                </div>
                <div className="d-flex justify-between text-sm muted mt-8">
                  <span>{x.remaining === 0 ? "Fully issued" : `${fmtMillions(x.issued)} issued`} · {x.subCdes.filter((s) => !s.planned).length} sub-CDEs</span>
                  {portal === "impact" && <span>{x.allocatee.legalName}</span>}
                </div>
              </button>
            ))}
          </div>

          {a && (
            <AllocationView
              portal={portal}
              a={a}
              panel={panel}
              setPanel={setPanel}
              act={act}
            />
          )}
        </>
      )}
    </>
  );
}

function AllocationView({
  portal,
  a,
  panel,
  setPanel,
  act,
}: {
  portal: CompliancePortal;
  a: AllocationDetail;
  panel: string;
  setPanel: (p: "none" | "allocation" | "subcde" | "commitments" | "payment") => void;
  act: (fn: () => Promise<unknown>, done: string) => Promise<void>;
}) {
  const active = a.subCdes.filter((s) => !s.planned);
  const testDates = [...new Set(a.subCdes.flatMap((s) => s.tests.map((t) => t.testDate.slice(0, 10))))].sort().slice(-7);
  const missingTests = a.subCdes.filter((s) => s.testsMissing.length > 0);
  const repayments = a.subCdes.flatMap((s) => s.repayments.map((r) => ({ ...r, sub: s })));
  const form8874a = a.subCdes.flatMap((s) => s.form8874aOutstanding.map((f) => ({ ...f, sub: s })));

  return (
    <>
      <div className="card">
        <div className="d-flex justify-between items-baseline flex-wrap gap-8">
          <h2 className="m-0 c-brand">{a.round} allocation · {fmtMillions(a.amount)}</h2>
          <span className="text-sm muted">{a.allocatee.legalName}</span>
        </div>
        <div className="alloc-facts mt-12">
          <div className="field"><div className="field-label">Allocation Agreement effective</div><div className="field-value">{fmtMonthYear(a.agreementEffectiveDate)}</div></div>
          <div className="field"><div className="field-label">QEI issuance deadline</div><div className="field-value">{a.qeiIssuanceDeadline ? fmtDate(a.qeiIssuanceDeadline) : "Not entered"}</div></div>
          <div className="field"><div className="field-label">Service area</div><div className="field-value">{a.serviceArea ?? "—"}</div></div>
          <div className="field"><div className="field-label">Investors</div><div className="field-value">{a.investors}</div></div>
          <div className="field"><div className="field-label">Sub-CDEs</div><div className="field-value">{active.length} active{a.subCdes.length > active.length ? ` · ${a.subCdes.length - active.length} planned` : ""}</div></div>
          <div className="field"><div className="field-label">QLICIs outstanding</div><div className="field-value">{fmtMillions(a.qliciOutstanding)}</div></div>
        </div>
      </div>

      {panel === "subcde" && <SubCdeForm allocationId={a.id} onSave={act} onCancel={() => setPanel("none")} />}

      {/* Shown for a planned QEI, and for a closed one until its Form 8874-A goes out. */}
      {a.subCdes
        .filter((s) => s.checklist)
        .map((s) => (
          <QeiChecklist
            key={s.id}
            sub={s}
            allocationId={a.id}
            guidance={a.guidance[s.id] ?? []}
            // act() reloads the allocation and shows the message; the step's own call has
            // already happened by the time these run.
            onChanged={(message) => act(async () => undefined, message)}
            onError={(message) => act(() => Promise.reject(new Error(message)), "")}
          />
        ))}

      <div className="split">
        <div className="split-main">
          <div className="card">
            <div className="d-flex justify-between items-baseline">
              <h2 className="m-0">Sub-CDEs</h2>
              <span className="text-sm muted">One sub-CDE, one QEI, one project</span>
            </div>
            <div className="table-wrap mt-12">
              <table>
                <thead>
                  <tr>
                    <th>Sub-CDE</th>
                    <th>Project</th>
                    <th>QEI date</th>
                    <th className="ta-right">QEI</th>
                    <th className="ta-right">QLICI · A / B</th>
                    <th>Subst.-all</th>
                    <th>Credit yr</th>
                    <th>Period ends</th>
                  </tr>
                </thead>
                <tbody>
                  {a.subCdes.map((s) => (
                    <tr key={s.id} className={s.planned ? "row-planned" : ""}>
                      <td className="cell-code">{s.code}</td>
                      <td>
                        {s.deal ? <Link to={`/${portal}/deals/${s.deal.id}`}>{s.deal.projectName ?? s.deal.legalName}</Link> : <span className="c-brand">[Project to be matched]</span>}
                        <div className="text-sm muted">{s.investorName ?? "Investor TBD"}{s.planned ? " · planned" : ""}</div>
                      </td>
                      <td>{s.qeiDate ? fmtMonthYear(s.qeiDate) : "—"}</td>
                      <td className="ta-right">{fmtMillions(s.qeiAmount)}</td>
                      <td className="ta-right">
                        {s.planned ? <span className="muted text-sm">Not yet closed</span> : (
                          <>
                            {fmtMillions(s.qliciOriginal)}
                            <div className="text-sm muted">{s.qliciSplits.map((q) => `${q.noteClass ?? q.code} ${fmtMillions(q.amount)}`).join(" / ")}</div>
                          </>
                        )}
                      </td>
                      <td>
                        {s.substantiallyAll === null ? (
                          <span className="badge badge-neutral">{s.planned ? "Planned" : "—"}</span>
                        ) : (
                          <span className={`badge ${s.substantiallyAll >= a.threshold ? "badge-success" : "badge-danger"}`}>{s.substantiallyAll.toFixed(1)}%</span>
                        )}
                      </td>
                      <td>{s.periodComplete ? "Complete" : s.complianceYear ? `Year ${s.complianceYear} of 7` : "—"}</td>
                      <td>{s.periodEnd ? fmtMonthYear(s.periodEnd) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Dissolution subCdes={a.subCdes} portal={portal} act={act} />

          <div className="card">
            <div className="d-flex justify-between items-baseline flex-wrap gap-8">
              <h2 className="m-0">Substantially-all test history</h2>
              <span className="text-sm muted">QLICIs ÷ QEI proceeds · threshold {a.threshold}% · tested every six months</span>
            </div>
            {missingTests.length > 0 && (
              <div className="alert alert-warning mt-12">
                {missingTests.reduce((n, s) => n + s.testsMissing.length, 0)} test {missingTests.length === 1 ? "date has" : "dates have"} passed without a recorded result.{" "}
                <button
                  className="btn-secondary"
                  onClick={() =>
                    act(async () => {
                      for (const s of missingTests) for (const d of s.testsMissing) await api.recordSubstantiallyAllTest(s.id, d);
                    }, "Recorded the outstanding tests from current QLICI and QEI records.")
                  }
                >
                  Record them now
                </button>
              </div>
            )}
            <div className="table-wrap mt-12">
              <table>
                <thead>
                  <tr>
                    <th>Sub-CDE</th>
                    {testDates.map((d) => <th key={d} className="ta-center">{fmtMonthYear(d)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {active.map((s) => (
                    <tr key={s.id}>
                      <td>{s.code} · {s.deal?.projectName ?? s.deal?.legalName ?? ""}</td>
                      {testDates.map((d) => {
                        const t = s.tests.find((x) => x.testDate.slice(0, 10) === d);
                        return (
                          <td key={d} className="ta-center">
                            {t ? <span className={`badge ${t.passed ? "badge-success" : "badge-danger"}`}>{t.percent.toFixed(1)}%</span> : <span className="muted">—</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {active.length === 0 && <tr><td className="state-cell" colSpan={testDates.length + 1}>No QEIs have closed yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-sm muted mb-0">
              A recorded test is kept as it was, so a later repayment doesn't rewrite a test that already passed.
            </p>
          </div>

          <div className="card">
            <div className="d-flex justify-between items-baseline flex-wrap gap-8">
              <h2 className="m-0">{a.round} commitments</h2>
              <button className="btn-secondary" onClick={() => setPanel(panel === "commitments" ? "none" : "commitments")}>Edit targets</button>
            </div>
            {panel === "commitments" && <CommitmentsForm a={a} onSave={act} onCancel={() => setPanel("none")} />}
            <div className="table-wrap mt-12">
              <table>
                <thead><tr><th>Commitment</th><th>Target</th><th>Current</th><th>Basis</th><th>Position</th></tr></thead>
                <tbody>
                  {a.commitments.map((c) => (
                    <tr key={c.id}>
                      <td>{c.label}{c.sourceNote && <div className="text-sm muted">{c.sourceNote}</div>}</td>
                      <td>≥{c.targetPercent}%</td>
                      <td><strong>{c.percent === null ? "—" : `${c.percent}%`}</strong></td>
                      <td className="text-sm">
                        {fmtMillions(c.qualifyingDollars)} of {fmtMillions(c.totalDollars)}
                        {c.unknownDeals > 0 && <div className="muted">{c.unknownDeals} {c.unknownDeals === 1 ? "deal" : "deals"} not yet reported</div>}
                      </td>
                      <td>
                        {c.percent === null ? (
                          <span className="badge badge-neutral">No data</span>
                        ) : c.met ? (
                          <span className="badge badge-success">Met</span>
                        ) : (
                          <span className="badge badge-danger">Need ~{fmtMillions(c.shortfall)} more</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {a.commitments.length === 0 && <tr><td className="state-cell" colSpan={5}>No targets entered from the Allocation Agreement yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-sm muted mb-0">
              Measured from each deal's most recent TLR flags, weighted by QLICI dollars. A deal that hasn't reported a flag
              counts as unknown, not as a no.
            </p>
          </div>
        </div>

        <div className="split-aside">
          <div className="card">
            <h2 className="mt-0">Credits · {a.round}</h2>
            <p className="text-sm muted mt-0">39% over 7 years · 5% × 3, then 6% × 4 · on each QEI anniversary</p>
            <div className="d-flex justify-between"><span>Allowed to date</span><strong>{fmtMillions(a.creditsAllowed)} of {fmtMillions(a.creditsTotal)}</strong></div>
            <div className="progress mt-8"><span style={{ width: `${a.creditsTotal ? (a.creditsAllowed / a.creditsTotal) * 100 : 0}%` }} /></div>
            <h3 className="text-sm muted mt-16 mb-4">Next credit dates</h3>
            <ul className="date-list">
              {a.upcomingCredits.slice(0, 4).map((c, i) => (
                <li key={i}>
                  <span className="date-list-date">{fmtMonthYear(c.date)}</span>
                  <span className="date-list-title">Year {c.year}</span>
                  <span>{c.percent}% · {fmtMillions(c.amount)}</span>
                </li>
              ))}
              {a.upcomingCredits.length === 0 && <li className="muted">None scheduled.</li>}
            </ul>
          </div>

          <div className="card">
            <div className="d-flex justify-between items-baseline">
              <h2 className="m-0">Reinvestment tracker</h2>
              <button className="btn-secondary" onClick={() => setPanel(panel === "payment" ? "none" : "payment")}>Record payment</button>
            </div>
            {panel === "payment" && <PaymentForm subCdes={active} onSave={act} onCancel={() => setPanel("none")} />}
            {repayments.length === 0 && <p className="text-sm muted">No principal has been repaid, so nothing needs reinvesting.</p>}
            {repayments.map((r, i) => (
              <div key={i} className={`reinvest ${r.exempt ? "" : r.daysLeft < 60 ? "is-urgent" : ""}`}>
                <div className="d-flex justify-between">
                  <strong>Sub-CDE {r.sub.code}</strong>
                  <strong>{r.exempt ? "Year 7 · exempt" : r.daysLeft >= 0 ? `${r.daysLeft} days left` : `${-r.daysLeft} days past`}</strong>
                </div>
                <p className="text-sm m-0">
                  {fmtMillions(r.principal)} principal repaid on {fmtDate(r.paymentDate)} ({r.qliciCode}).
                  {r.exempt ? " Repaid in the final year, so it need not be reinvested." : ` Reinvest in a QLICI by ${fmtDate(r.deadline)}, or the substantially-all test can drop below ${a.threshold}%.`}
                </p>
              </div>
            ))}
          </div>

          {form8874a.length > 0 && (
            <div className="card">
              <h2>Form 8874-A outstanding</h2>
              {form8874a.map((f) => (
                <div key={f.qeiId} className="d-flex justify-between items-center gap-8 mb-8">
                  <span className="text-sm">Sub-CDE {f.sub.code} · QEI {fmtDate(f.qeiDate)}</span>
                  <button className="btn-secondary" onClick={() => act(() => api.markForm8874aSent(f.qeiId, today()), "Marked Form 8874-A as sent.")}>Mark sent</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function AllocationForm({
  portal,
  onSave,
  onCancel,
}: {
  portal: CompliancePortal;
  onSave: (d: { allocateeOrganizationId: string; round: string; amount: number; agreementEffectiveDate?: string | null; qeiIssuanceDeadline?: string | null; serviceArea?: string | null; controlNumber?: string | null }) => void;
  onCancel: () => void;
}) {
  const { user } = useAuth();
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const own = user?.memberships.find((m) => m.organizationType === "cde");
  const [org, setOrg] = useState(own?.organizationId ?? "");
  const [round, setRound] = useState("");
  const [amount, setAmount] = useState("");
  const [effective, setEffective] = useState("");
  const [deadline, setDeadline] = useState("");
  const [area, setArea] = useState("");
  const [control, setControl] = useState("");

  // Impact chooses which CDE the allocation belongs to; a CDE can only add its own.
  useEffect(() => {
    if (portal === "impact") api.listOrganizations("cde").then(setOrgs).catch(() => setOrgs([]));
  }, [portal]);

  return (
    <form
      className="card form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          allocateeOrganizationId: org,
          round: round.trim(),
          amount: Number(amount),
          agreementEffectiveDate: effective || null,
          qeiIssuanceDeadline: deadline || null,
          serviceArea: area.trim() || null,
          controlNumber: control.trim() || null,
        });
      }}
    >
      <h2 className="col-full m-0">Add allocation</h2>
      {portal === "impact" ? (
        <label>Allocatee CDE
          <select required value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="">Select…</option>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.legalName}</option>)}
          </select>
        </label>
      ) : (
        <label>Allocatee<input value={own?.organizationName ?? ""} disabled /></label>
      )}
      <label>Round<input required placeholder="CY2024" value={round} onChange={(e) => setRound(e.target.value)} /></label>
      <label>Amount ($)<input required type="number" min="1" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label>Control number<input value={control} onChange={(e) => setControl(e.target.value)} /></label>
      <label>Agreement effective<input type="date" value={effective} onChange={(e) => setEffective(e.target.value)} /></label>
      <label>QEI issuance deadline<input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></label>
      <label>Service area<input placeholder="National" value={area} onChange={(e) => setArea(e.target.value)} /></label>
      <div className="btn-row col-full">
        <button type="submit" disabled={!org}>Add allocation</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function SubCdeForm({ allocationId, onSave, onCancel }: { allocationId: string; onSave: (fn: () => Promise<unknown>, done: string) => Promise<void>; onCancel: () => void }) {
  const [deals, setDeals] = useState<{ cdeParticipationId: string; deal: { dealCode: string; legalName: string; projectName: string | null } }[]>([]);
  const [code, setCode] = useState("");
  const [legalName, setLegalName] = useState("");
  const [investor, setInvestor] = useState("");
  const [participation, setParticipation] = useState("");
  const [qeiDate, setQeiDate] = useState("");
  const [qeiAmount, setQeiAmount] = useState("");
  const [planned, setPlanned] = useState(false);

  useEffect(() => {
    api.listLinkableDeals(allocationId).then(setDeals).catch(() => setDeals([]));
  }, [allocationId]);

  return (
    <form
      className="card form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(async () => {
          const sub = await api.createSubCde(allocationId, {
            code: code.trim(),
            legalName: legalName.trim() || null,
            investorName: investor.trim() || null,
            cdeParticipationId: participation || null,
            status: planned ? "planned" : undefined,
          });
          if (qeiDate && qeiAmount) {
            await api.createQei(sub.id, { qeiDate, amount: Number(qeiAmount), investorName: investor.trim() || null, isPlanned: planned });
          }
        }, `Added sub-CDE ${code.trim()}.`);
      }}
    >
      <h2 className="col-full m-0">New sub-CDE &amp; QEI</h2>
      <label>Sub-CDE number<input required placeholder="22-05" value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <label>Legal name<input value={legalName} onChange={(e) => setLegalName(e.target.value)} /></label>
      <label>Investor<input value={investor} onChange={(e) => setInvestor(e.target.value)} /></label>
      <label>Project
        <select value={participation} onChange={(e) => setParticipation(e.target.value)}>
          <option value="">To be matched</option>
          {deals.map((d) => <option key={d.cdeParticipationId} value={d.cdeParticipationId}>{d.deal.dealCode} · {d.deal.projectName ?? d.deal.legalName}</option>)}
        </select>
      </label>
      <label>QEI date<input type="date" value={qeiDate} onChange={(e) => setQeiDate(e.target.value)} /></label>
      <label>QEI amount ($)<input type="number" min="1" step="any" value={qeiAmount} onChange={(e) => setQeiAmount(e.target.value)} /></label>
      <label className="d-flex items-center gap-8 col-full">
        <input type="checkbox" className="w-auto" checked={planned} onChange={(e) => setPlanned(e.target.checked)} />
        The QEI hasn't closed yet (planned)
      </label>
      {deals.length === 0 && <p className="text-sm muted col-full m-0">Every deal this CDE invests in is already linked to a sub-CDE.</p>}
      <div className="btn-row col-full">
        <button type="submit">Add sub-CDE</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function CommitmentsForm({ a, onSave, onCancel }: { a: AllocationDetail; onSave: (fn: () => Promise<unknown>, done: string) => Promise<void>; onCancel: () => void }) {
  const [targets, setTargets] = useState<Record<string, string>>(
    Object.fromEntries(METRICS.map((m) => [m.key, String(a.commitments.find((c) => c.metric === m.key)?.targetPercent ?? "")]))
  );
  const [notes, setNotes] = useState<Record<string, string>>(
    Object.fromEntries(METRICS.map((m) => [m.key, a.commitments.find((c) => c.metric === m.key)?.sourceNote ?? ""]))
  );
  return (
    <form
      className="form-grid mt-12"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          () =>
            api.setAllocationCommitments(
              a.id,
              METRICS.map((m) => ({
                metric: m.key,
                targetPercent: targets[m.key].trim() === "" ? null : Number(targets[m.key]),
                sourceNote: notes[m.key].trim() || null,
              }))
            ),
          "Saved commitment targets."
        );
      }}
    >
      {METRICS.map((m) => (
        <div key={m.key} className="d-grid gap-8">
          <label>
            {m.label} (≥ %)
            <input type="number" min="0" max="100" step="any" value={targets[m.key]} onChange={(e) => setTargets({ ...targets, [m.key]: e.target.value })} />
          </label>
          <label>
            Source
            <input placeholder="Allocation Agreement §…" value={notes[m.key]} onChange={(e) => setNotes({ ...notes, [m.key]: e.target.value })} />
          </label>
        </div>
      ))}
      <p className="text-sm muted col-full m-0">Leave a measure blank if the Allocation Agreement sets no target for it.</p>
      <div className="btn-row col-full">
        <button type="submit">Save targets</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function PaymentForm({ subCdes, onSave, onCancel }: { subCdes: SubCdeRow[]; onSave: (fn: () => Promise<unknown>, done: string) => Promise<void>; onCancel: () => void }) {
  const notes = subCdes.flatMap((s) => s.qliciSplits.map((q) => ({ ...q, sub: s.code })));
  const [qliciId, setQliciId] = useState(notes[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [principal, setPrincipal] = useState("");
  const [interest, setInterest] = useState("");
  if (notes.length === 0) return <p className="text-sm muted">No QLICIs are linked to a sub-CDE yet.</p>;
  return (
    <form
      className="form-stack mt-12"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          () => api.recordQliciPayment({ qliciId, paymentDate: date, principal: Number(principal || 0), interest: Number(interest || 0) }),
          "Payment recorded."
        );
      }}
    >
      <label>QLICI
        <select value={qliciId} onChange={(e) => setQliciId(e.target.value)}>
          {notes.map((n) => <option key={n.id} value={n.id}>{n.sub} · {n.code}</option>)}
        </select>
      </label>
      <label>Payment date<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label>Principal ($)<input type="number" min="0" step="any" value={principal} onChange={(e) => setPrincipal(e.target.value)} /></label>
      <label>Interest ($)<input type="number" min="0" step="any" value={interest} onChange={(e) => setInterest(e.target.value)} /></label>
      <div className="btn-row">
        <button type="submit">Record payment</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

const DISSOLUTION_LABEL: Record<SubCdeRow["dissolution"]["status"], { label: string; badge: string }> = {
  dissolved: { label: "Dissolved", badge: "badge-neutral" },
  no_qeis: { label: "No QEIs", badge: "badge-neutral" },
  planned_qei: { label: "QEI planned", badge: "badge-neutral" },
  in_period: { label: "In compliance period", badge: "badge-info" },
  eligible: { label: "Can be dissolved", badge: "badge-warning" },
};

/**
 * Sub-CDE dissolution (CDFI Fund, "Subsidiary-CDE Dissolution and Dis-enjoinment in AMIS",
 * February 2022). AMIS dissolves a Sub-CDE once every QEI is beyond its seven-year compliance
 * period and the Allocation Agreement is Compliant; the dissolution itself is reported in AMIS
 * and recorded here afterwards.
 */
function Dissolution({ subCdes, portal, act }: { subCdes: SubCdeRow[]; portal: CompliancePortal; act: (fn: () => Promise<unknown>, done: string) => Promise<void> }) {
  const [open, setOpen] = useState<string | null>(null);
  const [on, setOn] = useState(today());
  const [reason, setReason] = useState("");
  const rows = subCdes.filter((s) => s.dissolution.status !== "no_qeis" || s.dissolution.dissolvedOn);
  if (rows.length === 0) return null;
  const eligible = rows.filter((s) => s.dissolution.status === "eligible");
  return (
    <div className="card">
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <h2 className="m-0">Sub-CDE dissolution</h2>
        <span className="text-sm muted">
          AMIS dissolves a Sub-CDE once every QEI is past its seven-year compliance period and the Allocation Agreement is Compliant.{" "}
          <a href="https://www.cdfifund.gov/system/files/2022-03/Sub_CDE_Dissolution_Guide_February_2022_C2L.pdf" target="_blank" rel="noreferrer">Guide (February 2022)</a>
        </span>
      </div>
      {eligible.length > 0 && (
        <div className="alert alert-warning mt-12">
          {eligible.map((s) => s.code).join(", ")} {eligible.length === 1 ? "has" : "have"} every QEI past its compliance period. Confirm the Allocation Agreement's compliance status is Compliant in AMIS, then dissolve under Allocation → Inactive Sub CDE.
        </div>
      )}
      <div className="table-wrap mt-12">
        <table>
          <thead>
            <tr>
              <th>Sub-CDE</th>
              <th>QEIs</th>
              <th>Last compliance period ends</th>
              <th>QEI Closeout Reports</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const d = s.dissolution;
              return (
                <tr key={s.id}>
                  <td>{s.code}{s.legalName ? <div className="text-sm muted">{s.legalName}</div> : null}</td>
                  <td>
                    {d.qeis}
                    {d.qeisInPeriod.length > 0 && <div className="text-sm muted">{d.qeisInPeriod.length} still in period</div>}
                  </td>
                  <td>{d.eligibleFrom ? fmtDate(d.eligibleFrom) : "—"}</td>
                  <td>
                    <Link to={`/${portal}/compliance/amis/closeouts`}>{d.closeoutsCertified} of {d.qeis} certified</Link>
                  </td>
                  <td>
                    <span className={`badge ${DISSOLUTION_LABEL[d.status].badge}`}>{DISSOLUTION_LABEL[d.status].label}</span>
                    {d.dissolvedOn && <div className="text-sm muted">{fmtDate(d.dissolvedOn)} · {d.reason}</div>}
                  </td>
                  <td className="ta-right">
                    {d.status === "eligible" && open !== s.id && (
                      <button className="btn-secondary" onClick={() => { setOpen(s.id); setReason(""); setOn(today()); }}>Record dissolution</button>
                    )}
                    {d.status === "dissolved" && (
                      <button className="btn-link" onClick={() => act(() => api.clearSubCdeDissolution(s.id), `Cleared the dissolution recorded for ${s.code}.`)}>Undo</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {open && (
        <form
          className="form-grid mt-12"
          onSubmit={(e) => {
            e.preventDefault();
            const sub = rows.find((r) => r.id === open)!;
            act(() => api.recordSubCdeDissolution(open, on, reason), `Recorded ${sub.code} as dissolved in AMIS.`).then(() => setOpen(null));
          }}
        >
          <label>
            Inactive Date (as entered in AMIS)
            <input type="date" value={on} max={today()} onChange={(e) => setOn(e.target.value)} required />
          </label>
          <label>
            Inactive Reason (as entered in AMIS)
            <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} required />
          </label>
          <div className="d-flex gap-8">
            <button type="submit">Save</button>
            <button type="button" className="btn-secondary" onClick={() => setOpen(null)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
