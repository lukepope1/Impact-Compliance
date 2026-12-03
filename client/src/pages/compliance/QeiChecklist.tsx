import { useEffect, useState } from "react";
import { api, ApiError, type PlannedCommitmentGuidance, type SubCdeRow } from "../../api/client";
import { fmtDate, fmtMillions } from "./complianceShared";

/**
 * The checklist before a planned QEI closes (concept screen 4: "Sub-CDE 22-10 · checklist
 * before the 12/15 QEI").
 *
 * Two steps are ticked off by hand. The other four are read from the records that hold
 * them — certification date, project link, QEI status, Form 8874-A — and are completed by
 * updating that record right here, so the checklist and the records cannot disagree.
 */
const today = () => new Date().toISOString().slice(0, 10);

export default function QeiChecklist({
  sub,
  allocationId,
  guidance,
  onChanged,
  onError,
}: {
  sub: SubCdeRow;
  allocationId: string;
  guidance: PlannedCommitmentGuidance[];
  onChanged: (message: string) => void;
  onError: (message: string) => void;
}) {
  const steps = sub.checklist ?? [];
  const done = steps.filter((s) => s.done).length;
  const qei = sub.qeis.find((q) => q.id === sub.checklistQeiId) ?? null;
  const [busy, setBusy] = useState(false);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [certDate, setCertDate] = useState(today());
  const [deals, setDeals] = useState<{ cdeParticipationId: string; deal: { dealCode: string; legalName: string; projectName: string | null } }[]>([]);
  const [dealPick, setDealPick] = useState("");
  const [closeDate, setCloseDate] = useState(qei?.qeiDate.slice(0, 10) ?? today());
  const [closeAmount, setCloseAmount] = useState(String(qei?.amount ?? ""));

  useEffect(() => {
    api.listLinkableDeals(allocationId).then((d) => {
      setDeals(d);
      setDealPick(d[0]?.cdeParticipationId ?? "");
    }).catch(() => setDeals([]));
  }, [allocationId]);

  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    setBlockers([]);
    try {
      await fn();
      onChanged(message);
    } catch (e) {
      // The close endpoint explains a refusal as a list; show it beside the step.
      if (e instanceof ApiError && e.blockers.length) setBlockers(e.blockers);
      else onError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card checklist-card">
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <h2 className="m-0">
          Sub-CDE {sub.code} · checklist {sub.planned ? "before" : "after"} the {qei ? fmtDate(qei.qeiDate) : ""} QEI
        </h2>
        <span className="text-sm muted">{done} of {steps.length} done</span>
      </div>
      <div className="progress mt-8"><span className="progress-success" style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} /></div>

      {guidance.length > 0 && sub.planned && (
        <div className="alert alert-warning mt-12 mb-0">
          {guidance.map((g) => (
            <div key={g.label}>
              <strong>{g.label}:</strong>{" "}
              {g.neededFromThisDeal === 0
                ? "already on track."
                : g.achievable
                  ? `about ${fmtMillions(g.neededFromThisDeal)} of this deal's ~${fmtMillions(g.estimatedQlici)} QLICI needs to qualify to reach ${g.targetPercent}%.`
                  : `even a fully qualifying project (~${fmtMillions(g.estimatedQlici)}) won't reach ${g.targetPercent}% on its own; ${fmtMillions(g.neededFromThisDeal)} would need to qualify.`}
            </div>
          ))}
        </div>
      )}

      <ol className="qei-steps">
        {steps.map((s) => (
          <li key={s.key} className={s.done ? "is-done" : s.overdue ? "is-overdue" : ""}>
            <span className="qei-step-mark" aria-hidden="true">{s.done ? "✓" : ""}</span>
            <div className="qei-step-body">
              <div className="d-flex justify-between flex-wrap gap-8">
                <strong>{s.label}</strong>
                <span className="text-sm muted">
                  {s.done
                    ? s.completedOn ? `Done ${fmtDate(s.completedOn)}` : "Done"
                    : s.dueDate ? `${s.overdue ? "Overdue · was due" : "Due by"} ${fmtDate(s.dueDate)}` : "After closing"}
                </span>
              </div>
              <div className="text-sm muted">{s.detail}</div>

              {/* Each action changes the record the step reads from. */}
              <div className="btn-row mt-8">
                {s.source === "manual" &&
                  (s.done ? (
                    <button className="btn-secondary" disabled={busy} onClick={() => run(() => api.setChecklistStep(sub.id, s.key as "form_entity", false), `Reopened "${s.label}".`)}>Reopen</button>
                  ) : (
                    <button disabled={busy} onClick={() => run(() => api.setChecklistStep(sub.id, s.key as "form_entity", true, today()), `Marked "${s.label}" done.`)}>Mark done</button>
                  ))}

                {s.key === "certification" && !s.done && (
                  <>
                    <input type="date" className="w-auto" value={certDate} onChange={(e) => setCertDate(e.target.value)} aria-label="Certification date" />
                    <button disabled={busy} onClick={() => run(() => api.updateSubCde(sub.id, { certificationDate: certDate }), "Certification date saved.")}>Save certification date</button>
                  </>
                )}

                {s.key === "project_match" && !s.done &&
                  (deals.length === 0 ? (
                    <span className="text-sm muted">No unlinked deals for this CDE. Set the deal up first, then link it here.</span>
                  ) : (
                    <>
                      <select className="w-auto" value={dealPick} onChange={(e) => setDealPick(e.target.value)} aria-label="Project">
                        {deals.map((d) => <option key={d.cdeParticipationId} value={d.cdeParticipationId}>{d.deal.dealCode} · {d.deal.projectName ?? d.deal.legalName}</option>)}
                      </select>
                      <button disabled={busy || !dealPick} onClick={() => run(() => api.updateSubCde(sub.id, { cdeParticipationId: dealPick }), "Project linked.")}>Link project</button>
                    </>
                  ))}

                {s.key === "closing" && !s.done && qei && (
                  <>
                    <input type="date" className="w-auto" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} aria-label="Actual QEI date" />
                    <input type="number" className="w-auto" min="1" step="any" value={closeAmount} onChange={(e) => setCloseAmount(e.target.value)} aria-label="Actual QEI amount" />
                    <button disabled={busy} onClick={() => run(() => api.closeQei(qei.id, { qeiDate: closeDate, amount: Number(closeAmount) }), `QEI closed for sub-CDE ${sub.code}.`)}>Close QEI</button>
                  </>
                )}

                {s.key === "form_8874a" && !s.done && !sub.planned && qei && (
                  <button disabled={busy} onClick={() => run(() => api.markForm8874aSent(qei.id, today()), "Form 8874-A marked sent.")}>Mark sent</button>
                )}
              </div>

              {s.key === "closing" && blockers.length > 0 && (
                <div className="alert alert-warning mt-8 mb-0">
                  <strong>Can't close yet:</strong>
                  <ul className="mb-0">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
