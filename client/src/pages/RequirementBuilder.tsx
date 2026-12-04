import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, type DocumentSummary, type RequirementDefinition } from "../api/client";
import { CLOSING_DOCUMENT_TYPES } from "./Documents";
import { humanize } from "../utils/format";
import { SeverityBadge } from "./shared/StatusBadge";

const CATEGORIES = [
  "document_collection",
  "structured_reporting",
  "calculation_test",
  "certification_attestation",
  "event_notice",
  "consent_approval",
  "restriction_covenant",
  "payment_fee",
  "regulatory_filing",
  "retention",
];

const CADENCES = ["one_time", "monthly", "quarterly", "semiannual", "annual", "fixed_dates", "on_request", "event_driven"];

const emptyDraft = {
  requirementCode: "",
  title: "",
  category: "document_collection",
  cadence: "annual",
  dueDays: 45,
  sourceDocumentName: "",
  sourceDocumentId: "",
  sectionReference: "",
  pageReference: "",
};

export default function RequirementBuilder() {
  const { dealId } = useParams();
  const [defs, setDefs] = useState<RequirementDefinition[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [conflictNotes, setConflictNotes] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<DocumentSummary[]>([]);

  function refresh() {
    if (!dealId) return;
    api.listRequirementDefinitions(dealId).then(setDefs).catch((e) => setError(String(e.message ?? e)));
    // Closing documents first: they're what requirements are built from.
    api
      .listDocuments(dealId)
      .then((ds) => setDocs([...ds].sort((a, b) => Number(!CLOSING_DOCUMENT_TYPES.includes(a.documentType)) - Number(!CLOSING_DOCUMENT_TYPES.includes(b.documentType)))))
      .catch(() => setDocs([]));
  }

  async function linkSource(defId: string, sourceId: string, sourceDocumentId: string) {
    if (!dealId) return;
    try {
      await api.linkRequirementSource(dealId, defId, sourceId, { sourceDocumentId: sourceDocumentId || null });
      refresh();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  useEffect(refresh, [dealId]);

  async function createDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!dealId || !draft.requirementCode.trim() || !draft.title.trim()) return;
    try {
      await api.createRequirementDefinition(dealId, {
        requirementCode: draft.requirementCode,
        title: draft.title,
        category: draft.category,
        cadence: draft.cadence,
        dueRule: { type: "days_after_period_end", days: draft.dueDays },
        sources:
          draft.sourceDocumentName || draft.sourceDocumentId
            ? [
                {
                  sourceDocumentName: draft.sourceDocumentName,
                  sourceDocumentId: draft.sourceDocumentId || undefined,
                  sectionReference: draft.sectionReference || undefined,
                  pageReference: draft.pageReference || undefined,
                },
              ]
            : [],
      });
      setDraft(emptyDraft);
      refresh();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  async function publish(id: string) {
    if (!dealId) return;
    try {
      await api.publishRequirementDefinition(dealId, id);
      refresh();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  async function resolveConflict(id: string, conflictStatus: string) {
    if (!dealId) return;
    const note = conflictNotes[id]?.trim();
    if (!note) {
      setError("A resolution note is required to change conflict status.");
      return;
    }
    try {
      await api.resolveConflict(dealId, id, { conflictStatus, conflictResolutionNote: note });
      refresh();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  const [generateResult, setGenerateResult] = useState<Record<string, string>>({});

  async function generateInstances(def: RequirementDefinition) {
    if (!dealId) return;
    try {
      if (def.cadence === "on_request") {
        await api.requestOnDemandInstance(dealId, def.id);
        setGenerateResult((prev) => ({ ...prev, [def.id]: "Instance created for this request." }));
      } else {
        const result = await api.generateInstances(dealId, def.id);
        setGenerateResult((prev) => ({
          ...prev,
          [def.id]: `${result.created} new instance(s) created (${result.periodsConsidered} period(s) considered).`,
        }));
      }
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  return (
    <main>
      <h1>Requirement Builder & Conflict Resolution</h1>

      {error && <div className="alert alert-error">{error}</div>}

      <QuestionsTaskCard dealId={dealId!} hasIt={defs.some((d) => d.requirementCode === "QALICB_REPORTING_QUESTIONS" && d.status === "published")} onAdded={refresh} />

      <div className="card">
        <h2>New requirement (draft)</h2>
        <form onSubmit={createDraft} className="d-grid cols-2 gap-12">
          <label>Code
            <input value={draft.requirementCode} onChange={(e) => setDraft({ ...draft, requirementCode: e.target.value })} />
          </label>
          <label>Title
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label>Category
            <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
            </select>
          </label>
          <label>Cadence
            <select value={draft.cadence} onChange={(e) => setDraft({ ...draft, cadence: e.target.value })}>
              {CADENCES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
            </select>
          </label>
          <label>Due (days after period end)
            <input type="number" value={draft.dueDays} onChange={(e) => setDraft({ ...draft, dueDays: Number(e.target.value) })} />
          </label>
          <label>Uploaded source document
            <select value={draft.sourceDocumentId} onChange={(e) => setDraft({ ...draft, sourceDocumentId: e.target.value })}>
              <option value="">— none —</option>
              {docs.map((d) => <option key={d.id} value={d.id}>{d.title} ({humanize(d.documentType)})</option>)}
            </select>
          </label>
          <label>Source document name
            <input
              placeholder={draft.sourceDocumentId ? "Defaults to the uploaded document's title" : "e.g. QLICI Loan Agreement"}
              value={draft.sourceDocumentName}
              onChange={(e) => setDraft({ ...draft, sourceDocumentName: e.target.value })}
            />
          </label>
          <label>Page
            <input placeholder="e.g. p.42" value={draft.pageReference} onChange={(e) => setDraft({ ...draft, pageReference: e.target.value })} />
          </label>
          <label>Section reference
            <input
              placeholder="e.g. §7.11(e)"
              value={draft.sectionReference}
              onChange={(e) => setDraft({ ...draft, sectionReference: e.target.value })}
            />
          </label>
          <div className="col-span-2">
            <button type="submit">Save Draft</button>
          </div>
        </form>
      </div>

      {defs.map((def) => (
        <div className="card" key={def.id}>
          <h2>{def.title} <small className="muted">v{def.version} · {humanize(def.status)}</small></h2>
          <p>{humanize(def.category)} · {humanize(def.cadence)} · severity <SeverityBadge severity={def.severity} /></p>
          <p>Due rule: {JSON.stringify(def.dueRule)}</p>

          {def.sources.length > 0 && (
            <ul>
              {def.sources.map((s) => (
                <li key={s.id}>
                  {s.sourceDocumentName}
                  {s.sectionReference ? ` ${s.sectionReference}` : ""}
                  {s.pageReference ? `, ${s.pageReference}` : ""}{" "}
                  <select
                    aria-label={`Uploaded document for ${s.sourceDocumentName}`}
                    value={s.sourceDocument?.id ?? ""}
                    onChange={(e) => linkSource(def.id, s.id, e.target.value)}
                  >
                    <option value="">{docs.length ? "Link an uploaded document…" : "No documents uploaded yet"}</option>
                    {docs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          )}

          <div className="alert alert-warning mt-8">
            <strong>Source conflict:</strong> {humanize(def.conflictStatus)}
            {def.conflictResolutionNote && <p className="my-4">{def.conflictResolutionNote}</p>}
            {def.status === "draft" && (
              <div className="btn-row mt-8">
                <input
                  placeholder="Resolution note (required to change status)"
                  className="flex-1"
                  value={conflictNotes[def.id] ?? ""}
                  onChange={(e) => setConflictNotes({ ...conflictNotes, [def.id]: e.target.value })}
                />
                <button onClick={() => resolveConflict(def.id, "confirmed")}>Flag confirmed</button>
                <button onClick={() => resolveConflict(def.id, "resolved")}>Mark resolved</button>
              </div>
            )}
          </div>

          {def.status === "draft" && (
            <button className="mt-12" onClick={() => publish(def.id)}>Publish v{def.version}</button>
          )}

          {def.status === "published" && (
            <div className="mt-12">
              <button onClick={() => generateInstances(def)}>
                {def.cadence === "on_request" ? "Create instance for this request" : "Generate instances"}
              </button>
              {generateResult[def.id] && <span className="ml-8 c-brand">{generateResult[def.id]}</span>}
            </div>
          )}
        </div>
      ))}

      {defs.length === 0 && <p className="empty-state">No requirements configured yet.</p>}
    </main>
  );
}

/**
 * The standard yearly task that reminds the QALICB to answer its Reporting Questions, which
 * feed the CDE's TLR and QEI Closeout Report. Added once per deal, published and generated
 * in one step.
 */
function QuestionsTaskCard({ dealId, hasIt, onAdded }: { dealId: string; hasIt: boolean; onAdded: () => void }) {
  const [days, setDays] = useState("90");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function add() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.addQalicbQuestionsTask(dealId, Number(days));
      setMessage(r.alreadyExisted ? `Already on this deal. ${r.created} new yearly tasks created.` : `Added. ${r.created} yearly tasks created.`);
      onAdded();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card">
      <h2>Standard task: QALICB reporting questions</h2>
      <p className="text-sm muted">
        A yearly task asking the QALICB to answer the facts only the business knows for the CDE&apos;s TLR and QEI Closeout Report, on the QALICB portal&apos;s Reporting
        Questions page. Set the due date early enough for the CDE to review the answers before its TLR is due (180 days after the allocatee&apos;s fiscal year end,
        TLR guidance p.8).
      </p>
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      {hasIt ? (
        <p className="text-sm m-0">This deal has the task. Its yearly instances are under Deadlines.</p>
      ) : (
        <div className="d-flex gap-8 items-baseline flex-wrap">
          <label>
            Due (days after each year end)
            <input type="number" min={1} max={179} value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
          <button type="button" onClick={add} disabled={busy || !(Number(days) >= 1 && Number(days) <= 179)}>
            {busy ? "Adding…" : "Add task"}
          </button>
        </div>
      )}
    </div>
  );
}
