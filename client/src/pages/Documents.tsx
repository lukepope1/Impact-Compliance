import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { api, type DocumentSummary } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { humanize } from "../utils/format";
import { ScanStatusBadge } from "./shared/StatusBadge";

const EVIDENCE_TYPES = ["financial_statement", "rent_roll", "tax_return", "cbr", "compliance_certificate"];
/** Closing documents, which Impact builds a deal's requirements from. */
export const CLOSING_DOCUMENT_TYPES = [
  "qlici_loan_agreement",
  "qlici_note",
  "community_benefits_agreement",
  "fee_agreement",
  "investment_fund_operating_agreement",
  "put_call_agreement",
  "leverage_loan_documents",
  "disbursing_agreement",
  "guaranty",
  "indemnity_agreement",
  "financial_forecast",
  "flow_of_funds",
  "closing_checklist",
  "post_closing_summary",
  "other_closing_document",
];
const DOCUMENT_TYPES = [...EVIDENCE_TYPES, ...CLOSING_DOCUMENT_TYPES, "other"];
const SHARE_SCOPES = ["impact_only", "qalicb_and_impact", "deal_shared", "selected_cdes", "cde_private"];
/** What a CDE may choose (the server enforces the same). It always sees its own uploads. */
const CDE_SHARE_SCOPES = ["impact_only", "deal_shared"];
const CDE_SCOPE_LABEL: Record<string, string> = { impact_only: "Impact Marketplace and my CDE", deal_shared: "Everyone on the deal" };

function formatBytes(n: string | number | null) {
  if (n == null) return "—";
  const bytes = Number(n);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Documents() {
  const { dealId } = useParams();
  const { user } = useAuth();
  const isCde = !!user && user.memberships.length > 0 && user.memberships.every((m) => m.roleCode.startsWith("cde_"));
  const myOrgIds = new Set(user?.memberships.map((m) => m.organizationId) ?? []);
  const uploadTypes = isCde ? [...CLOSING_DOCUMENT_TYPES, "other"] : DOCUMENT_TYPES;
  const uploadScopes = isCde ? CDE_SHARE_SCOPES : SHARE_SCOPES;
  const scopeLabel = (s: string) => (isCde && CDE_SCOPE_LABEL[s]) || humanize(s);
  const [docs, setDocs] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState({ documentType: uploadTypes[0], title: "", shareScope: isCde ? "impact_only" : "deal_shared" });
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedDoc, setExpandedDoc] = useState<DocumentSummary | null>(null);
  const newVersionInput = useRef<HTMLInputElement>(null);
  const [busyAction, setBusyAction] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [scopeFilter, setScopeFilter] = useState("all");

  // Filtering is client-side, not a server query — the list is already scoped to what
  // this user can see (canAccessDocument on the server), and per-deal document counts in
  // this app are small enough that shipping the whole list once and filtering in the
  // browser is simpler than a paginated/filtered API, with no real cost at this scale.
  const filteredDocs = useMemo(() => {
    if (!docs) return docs;
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (q && !d.title.toLowerCase().includes(q)) return false;
      if (typeFilter !== "all" && d.documentType !== typeFilter) return false;
      if (scopeFilter !== "all" && d.shareScope !== scopeFilter) return false;
      return true;
    });
  }, [docs, search, typeFilter, scopeFilter]);

  function refresh() {
    if (!dealId) return;
    api.listDocuments(dealId).then(setDocs).catch((e) => setError(String(e.message ?? e)));
  }

  useEffect(refresh, [dealId]);

  async function loadVersions(documentId: string) {
    if (!dealId) return;
    try {
      const doc = await api.getDocument(dealId, documentId);
      setExpandedDoc(doc);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  function toggleExpand(documentId: string) {
    if (expandedId === documentId) {
      setExpandedId(null);
      setExpandedDoc(null);
      return;
    }
    setExpandedId(documentId);
    setExpandedDoc(null);
    loadVersions(documentId);
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    const file = fileInput.current?.files?.[0];
    if (!dealId || !file || !meta.title.trim()) return;
    setUploading(true);
    setError(null);
    try {
      await api.uploadDocument(dealId, file, meta);
      setMeta({ ...meta, title: "" });
      if (fileInput.current) fileInput.current.value = "";
      refresh();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setUploading(false);
    }
  }

  async function uploadNewVersion(e: React.FormEvent, documentId: string) {
    e.preventDefault();
    const file = newVersionInput.current?.files?.[0];
    if (!dealId || !file) return;
    setBusyAction(true);
    setError(null);
    try {
      await api.uploadNewVersion(dealId, documentId, file);
      if (newVersionInput.current) newVersionInput.current.value = "";
      refresh();
      loadVersions(documentId);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusyAction(false);
    }
  }

  async function rescan(documentId: string, versionId: string) {
    if (!dealId) return;
    setBusyAction(true);
    setError(null);
    try {
      await api.rescanVersion(dealId, documentId, versionId);
      loadVersions(documentId);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusyAction(false);
    }
  }

  async function download(documentId: string, versionId: string, fileName: string) {
    if (!dealId) return;
    try {
      await api.downloadDocument(dealId, documentId, versionId, fileName);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  }

  return (
    <main>
      <h1>Documents & Evidence</h1>
      <p>Versioned evidence. Share scope is enforced server-side — this list only shows what the current user can see.</p>

      {error && <div className="alert alert-error">{error}</div>}

      <form className="card form-stack form-stack--narrow" onSubmit={upload}>
        <h2>{isCde ? "Upload a closing document" : "Upload a document"}</h2>
        {isCde && (
          <p className="text-sm muted m-0">
            Send Impact Marketplace the executed closing documents (loan agreement, notes, CBA, fee agreements). Impact builds this deal&apos;s compliance requirements from them and
            links each requirement to the clause it comes from.
          </p>
        )}
        <input
          placeholder={isCde ? "Title (e.g. QLICI Loan Agreement, executed)" : "Title (e.g. Q2 2026 Balance Sheet)"}
          value={meta.title}
          onChange={(e) => setMeta({ ...meta, title: e.target.value })}
        />
        <select value={meta.documentType} onChange={(e) => setMeta({ ...meta, documentType: e.target.value })}>
          {uploadTypes.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
        </select>
        <label className="mb-0">
          Shared with
          <select value={meta.shareScope} onChange={(e) => setMeta({ ...meta, shareScope: e.target.value })}>
            {uploadScopes.map((s) => <option key={s} value={s}>{scopeLabel(s)}</option>)}
          </select>
        </label>
        <input type="file" ref={fileInput} required />
        <button type="submit" disabled={uploading}>{uploading ? "Uploading…" : "Upload"}</button>
      </form>

      <div className="card d-flex gap-12 items-end flex-wrap">
        <label style={{ flex: "1 1 220px", marginBottom: 0 }}>
          Search title
          <input placeholder="e.g. Balance Sheet" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="mb-0">
          Type
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All types</option>
            {DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
          </select>
        </label>
        <label className="mb-0">
          Sharing
          <select value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)}>
            <option value="all">All sharing levels</option>
            {SHARE_SCOPES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </select>
        </label>
        {docs && (
          <span className="muted text-sm">
            {filteredDocs?.length ?? 0} of {docs.length} shown
          </span>
        )}
      </div>

      <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Document</th><th>Type</th><th>Sharing</th><th>Versions</th><th>Latest</th><th></th></tr>
        </thead>
        <tbody>
          {filteredDocs?.map((d) => {
            const latest = d.versions[0];
            const isExpanded = expandedId === d.id;
            return (
              <Fragment key={d.id}>
                <tr>
                  <td>{d.title}</td>
                  <td>{humanize(d.documentType)}</td>
                  <td>{scopeLabel(d.shareScope)}</td>
                  <td>v{d.currentVersion}</td>
                  <td>
                    {latest ? <>{formatBytes(latest.fileSizeBytes)} · <ScanStatusBadge status={latest.malwareScanStatus} /></> : "—"}
                  </td>
                  <td>
                    {latest && latest.malwareScanStatus === "clean" && (
                      <button onClick={() => download(d.id, latest.id, latest.fileName)}>Download</button>
                    )}
                    {" "}
                    <button onClick={() => toggleExpand(d.id)}>{isExpanded ? "Hide history" : "Version history"}</button>
                  </td>
                </tr>
                {isExpanded && (
                  <tr key={`${d.id}-detail`}>
                    <td colSpan={6}>
                      <div className="card my-8">
                        <h3 className="mt-0">Version history — {d.title}</h3>
                        {!expandedDoc && <p>Loading…</p>}
                        {expandedDoc && (
                          <div className="table-wrap">
                          <table>
                            <thead>
                              <tr><th>Version</th><th>File</th><th>Size</th><th>Scan status</th><th>Uploaded</th><th>Superseded</th><th></th></tr>
                            </thead>
                            <tbody>
                              {expandedDoc.versions.map((v) => (
                                <tr key={v.id}>
                                  <td>v{v.versionNumber}</td>
                                  <td>{v.fileName}</td>
                                  <td>{formatBytes(v.fileSizeBytes)}</td>
                                  <td><ScanStatusBadge status={v.malwareScanStatus} /></td>
                                  <td>{new Date(v.uploadedAt).toLocaleString()}</td>
                                  <td>{v.supersededAt ? new Date(v.supersededAt).toLocaleString() : "—"}</td>
                                  <td>
                                    {v.malwareScanStatus === "clean" && (
                                      <button onClick={() => download(d.id, v.id, v.fileName)}>Download</button>
                                    )}
                                    {(v.malwareScanStatus === "pending" || v.malwareScanStatus === "failed") && (
                                      <button disabled={busyAction} onClick={() => rescan(d.id, v.id)}>Rescan</button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </div>
                        )}

                        {(!isCde || (d.ownerOrganizationId && myOrgIds.has(d.ownerOrganizationId))) && (
                        <form onSubmit={(e) => uploadNewVersion(e, d.id)} className="mt-12 d-flex gap-8 items-center">
                          <input type="file" ref={newVersionInput} required />
                          <button type="submit" disabled={busyAction}>Upload new version</button>
                          <span className="muted fs-13">Never overwrites — the prior version is kept and marked superseded.</span>
                        </form>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {docs && docs.length === 0 && <tr><td className="state-cell" colSpan={6}>No documents visible to you on this deal yet.</td></tr>}
          {docs && docs.length > 0 && filteredDocs && filteredDocs.length === 0 && (
            <tr><td className="state-cell" colSpan={6}>No documents match this search/filter.</td></tr>
          )}
        </tbody>
      </table>
      </div>
    </main>
  );
}
