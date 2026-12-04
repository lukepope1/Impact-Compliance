import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Deal, type QalicbFactValue, type QalicbQuestionItem, type QalicbQuestionsPage } from "../../api/client";
import { YearPicker, useReportingYear } from "../shared/ReportingYear";

/** A draft answer as the inputs hold it: Yes/No as "true"/"false", the rest as text. */
type Draft = Record<string, string>;
const keyOf = (fieldCode: string, scope: string) => `${scope}::${fieldCode}`;
const toDraft = (v: QalicbFactValue | null) => (v === null ? "" : String(v));
function fromDraft(q: QalicbQuestionItem, raw: string): QalicbFactValue | null {
  const t = raw.trim();
  if (t === "") return null;
  if (q.kind === "boolean") return t === "true" ? true : t === "false" ? false : t;
  if (q.kind === "currency" || q.kind === "integer" || q.kind === "decimal") return Number(t);
  return t;
}
function shown(q: QalicbQuestionItem, v: QalicbFactValue) {
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (q.kind === "choice") return q.options?.[String(v)] ?? String(v);
  if (typeof v === "number") return q.kind === "currency" ? `$${v.toLocaleString("en-US")}` : v.toLocaleString("en-US");
  return String(v);
}

/**
 * Facts only the business knows, asked for the CDE's Transaction Level Report and, near the
 * end of the seven-year compliance period, its QEI Closeout Report. The CDE reviews each
 * answer before it goes into those reports.
 */
export default function QalicbQuestions() {
  const [year, setYear] = useReportingYear();
  const [params, setParams] = useSearchParams();
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [page, setPage] = useState<QalicbQuestionsPage | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [baseline, setBaseline] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [signer, setSigner] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const dealId = params.get("deal") ?? deals?.[0]?.id ?? null;

  useEffect(() => {
    api.listDeals().then(setDeals).catch((e) => setError(String(e.message ?? e)));
  }, []);
  useEffect(() => {
    if (!dealId) return;
    setPage(null);
    setSaved(null);
    setSent(null);
    api
      .getQalicbQuestions(dealId, year)
      .then((p) => {
        setPage(p);
        const d: Draft = {};
        for (const s of p.sections) for (const q of s.questions) d[keyOf(q.fieldCode, "")] = toDraft(q.value);
        for (const c of p.closeouts) for (const q of c.questions) d[keyOf(q.fieldCode, c.qeiId)] = toDraft(q.value);
        setDraft(d);
        setBaseline(d);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, [dealId, year]);

  const all = page ? [...page.sections.flatMap((s) => s.questions.map((q) => ({ q, scope: "" }))), ...page.closeouts.flatMap((c) => c.questions.map((q) => ({ q, scope: c.qeiId })))] : [];
  const dirty = all.filter(({ q, scope }) => (draft[keyOf(q.fieldCode, scope)] ?? "") !== (baseline[keyOf(q.fieldCode, scope)] ?? ""));

  async function save() {
    if (!dealId || dirty.length === 0) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const r = await api.saveQalicbAnswers(
        dealId,
        year,
        dirty.map(({ q, scope }) => ({ fieldCode: q.fieldCode, scope, value: fromDraft(q, draft[keyOf(q.fieldCode, scope)] ?? "") }))
      );
      setBaseline({ ...draft });
      setSaved(
        `Saved ${dirty.length} ${dirty.length === 1 ? "answer" : "answers"}. Your CDE will review them before they go into its reports.` +
          (r.missingComments ? " For a business not placed into service or no longer in existence, please also give the legal name and state." : "")
      );
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  /** Completes this year's compliance task through the usual submission and attestation. */
  async function sendAnswers() {
    if (!dealId || !page?.task || !signer.trim()) return;
    setBusy(true);
    setError(null);
    try {
      if (dirty.length) await save();
      const draftSubmission = await api.getOrCreateDraft(dealId, page.task.id);
      await api.submitSubmission(
        dealId,
        page.task.id,
        draftSubmission.id,
        `I certify that the answers on the Reporting Questions page for ${year} are true, correct and complete to the best of my knowledge — ${signer.trim()}`
      );
      setPage({ ...page, task: { ...page.task, status: "submitted", isOverdue: false } });
      setSent(`Sent. Impact Marketplace and your CDE will review your ${year} answers.`);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }
  const OPEN_TASK = ["not_due", "upcoming", "awaiting_qalicb", "draft_submitted", "returned"];
  const answered = all.filter(({ q, scope }) => (baseline[keyOf(q.fieldCode, scope)] ?? "") !== "").length;

  const input = (q: QalicbQuestionItem, scope: string, disabled = false) => {
    const k = keyOf(q.fieldCode, scope);
    const set = (v: string) => setDraft((d) => ({ ...d, [k]: v }));
    const id = `qq-${scope || "tlr"}-${q.fieldCode}`;
    return (
      <div key={k} className="mb-16">
        <label htmlFor={id} className="field-label">
          {q.label}
        </label>
        {q.kind === "boolean" ? (
          <select id={id} value={draft[k] ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)}>
            <option value="">—</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
            {q.extraChoices?.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        ) : q.kind === "choice" ? (
          <select id={id} value={draft[k] ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)}>
            <option value="">—</option>
            {Object.entries(q.options ?? {}).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ) : q.kind === "text" ? (
          <textarea id={id} rows={2} maxLength={1000} value={draft[k] ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)} />
        ) : (
          <input
            id={id}
            type={q.kind === "date" ? "date" : "number"}
            min={q.kind === "date" ? undefined : 0}
            step={q.kind === "integer" ? 1 : "any"}
            value={draft[k] ?? ""}
            disabled={disabled}
            onChange={(e) => set(e.target.value)}
          />
        )}
        {q.help.length > 0 && <div className="muted text-sm mt-4">{q.help.join(" ")}</div>}
        {q.lastYear !== null && (draft[k] ?? "") === "" && !disabled && (
          <div className="text-sm mt-4">
            <span className="muted">Last year: {shown(q, q.lastYear)}</span>{" "}
            <button type="button" className="btn-link" onClick={() => set(toDraft(q.lastYear))}>
              Same as last year
            </button>
          </div>
        )}
        {q.answeredBy && <div className="muted text-sm mt-4">Answered by {q.answeredBy}</div>}
      </div>
    );
  };

  return (
    <main>
      <div className="d-flex justify-between items-baseline flex-wrap gap-8">
        <h1>Reporting Questions</h1>
        <YearPicker year={year} onChange={setYear} />
      </div>
      <p className="muted">
        Your CDE reports these to the CDFI Fund each year in its Transaction Level Report, and once at the end of the seven-year compliance period in a QEI Closeout Report. Only
        the business knows them. Answer what applies to your project and leave the rest blank. Your CDE reviews every answer before it goes into a report.
      </p>
      {deals && deals.length > 1 && (
        <label className="field-label">
          Project
          <select value={dealId ?? ""} onChange={(e) => setParams({ deal: e.target.value })}>
            {deals.map((d) => <option key={d.id} value={d.id}>{d.dealCode} · {d.legalName}</option>)}
          </select>
        </label>
      )}
      {error && <div className="alert alert-error">{error}</div>}
      {deals && deals.length === 0 && <p className="muted">No projects are linked to your organization yet.</p>}
      {dealId && !page && !error && <p className="muted is-loading">Loading…</p>}

      {page?.task && (
        <div className={`card${page.task.isOverdue ? " stat-danger" : ""}`}>
          <h2 className="mt-0">Compliance task for {year}</h2>
          <p className="m-0">
            {page.task.dueDate ? `Due ${new Date(page.task.dueDate).toLocaleDateString(undefined, { timeZone: "UTC" })}` : "No due date"} ·{" "}
            <Link to={`/qalicb/deals/${dealId}/requirements/${page.task.id}`}>{page.task.status.replace(/_/g, " ")}</Link>
            {page.task.isOverdue ? " · overdue" : ""}
          </p>
          {OPEN_TASK.includes(page.task.status) ? (
            <>
              <p className="text-sm muted">
                When you&apos;ve answered what applies ({answered} answered so far), send your answers. That completes the task, and Impact Marketplace and your CDE are told they&apos;re ready.
              </p>
              <div className="d-flex gap-8 items-baseline flex-wrap">
                <label>
                  Your name
                  <input value={signer} onChange={(e) => setSigner(e.target.value)} placeholder="Signer name" />
                </label>
                <button type="button" onClick={sendAnswers} disabled={busy || !signer.trim()}>
                  {busy ? "Sending…" : "Send answers"}
                </button>
              </div>
              <p className="text-sm muted">You can still change an answer after sending if your CDE asks.</p>
            </>
          ) : (
            <p className="text-sm muted">{sent ?? "Your answers for this year have been sent."}</p>
          )}
        </div>
      )}

      {page && (
        <>
          {page.closeouts.map((c) => (
            <div key={c.qeiId} className="card">
              <h2 className="mt-0">End of the compliance period</h2>
              <p className="text-sm muted">
                {c.label}. The seven-year compliance period {new Date(c.periodEnd) <= new Date() ? "ended" : "ends"} {new Date(`${c.periodEnd}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC" })}.
                {c.certified ? " Your CDE has filed this report, so the answers can't change." : ""}
              </p>
              {c.questions.map((q) => input(q, c.qeiId, c.certified))}
            </div>
          ))}
          {page.sections.map((s) => (
            <div key={s.section} className="card">
              <h2 className="mt-0">{s.section}</h2>
              {s.questions.map((q) => input(q, ""))}
            </div>
          ))}
          <div className="d-flex gap-8 items-baseline">
            <button type="button" onClick={save} disabled={busy || dirty.length === 0}>
              {busy ? "Saving…" : dirty.length ? `Save ${dirty.length} ${dirty.length === 1 ? "answer" : "answers"}` : "All answers saved"}
            </button>
            {saved && <span className="text-sm">{saved}</span>}
          </div>
          <p className="muted text-sm">Questions and help text are from the CDFI Fund's {page.tlrSource.title} and QEI Closeout Report guidance (February 2022).</p>
        </>
      )}
    </main>
  );
}
