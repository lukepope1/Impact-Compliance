import { prisma } from "./prisma";
import { PROJECT_NUMBER_FIELD } from "./tlrScope";
import { key, loadValues } from "./tlrValidation";

/**
 * What carries over from last year's TLR into this year's, so AMIS updates its existing
 * records rather than creating new ones (concept screen 5, "Carried from FY…").
 *
 * Only projects and notes that were in last year's filing are counted — "filed" here means
 * they had TLR values saved for the prior year. Each check compares this year with last:
 *   - the project number is the same;
 *   - each note has the AMIS record number AMIS assigned (from "Record AMIS IDs");
 *   - each note's Originator Transaction ID is the same (the value the export writes: the
 *     entered id, or else the QLICI code);
 *   - actual jobs already reported last year. The CDE can't edit these in AMIS once
 *     reported, so a different figure this year is flagged.
 * A value not yet entered this year is reported as "not entered", not as a mismatch.
 */
const ACTUAL_JOBS: Record<string, string> = {
  "tlr_project.actual_jobs_created_financed": "Actual Jobs Created (Financed)",
  "tlr_project.actual_jobs_created_construction": "Actual Jobs Created (Construction)",
  "tlr_project.actual_jobs_created_tenant": "Actual Jobs Created (Tenant)",
};

export interface CarriedItem {
  dealId: string;
  qliciCode?: string;
  field: string;
  prior: string;
  current: string | null;
}

export async function carriedFromPrior(dealIds: string[], year: number) {
  const [current, prior, qlicis] = await Promise.all([
    loadValues(dealIds, year),
    loadValues(dealIds, year - 1),
    prisma.qlici.findMany({ where: { dealId: { in: dealIds } }, select: { id: true, dealId: true, qliciCode: true, amisProjectNumber: true } }),
  ]);
  const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

  const projects = { filed: 0, matched: 0, notEntered: [] as CarriedItem[], changed: [] as CarriedItem[] };
  const amisIds = { filed: 0, onFile: 0, missing: [] as CarriedItem[] };
  const transactionIds = { filed: 0, unchanged: 0, notEntered: [] as CarriedItem[], changed: [] as CarriedItem[] };
  const actualJobs = { reported: 0, changed: [] as CarriedItem[] };

  for (const dealId of dealIds) {
    const p = prior.get(dealId);
    if (!p || p.size === 0) continue;
    const c = current.get(dealId) ?? new Map<string, unknown>();

    const priorNumber = str(p.get(key(PROJECT_NUMBER_FIELD, null)));
    if (priorNumber) {
      projects.filed++;
      const now = str(c.get(key(PROJECT_NUMBER_FIELD, null)));
      if (now === priorNumber) projects.matched++;
      else (now ? projects.changed : projects.notEntered).push({ dealId, field: "Project Number", prior: priorNumber, current: now });
    }

    let jobsReported = false;
    for (const [f, label] of Object.entries(ACTUAL_JOBS)) {
      const was = str(p.get(key(f, null)));
      if (was === null) continue;
      jobsReported = true;
      const now = str(c.get(key(f, null)));
      if (now !== null && Number(now) !== Number(was)) {
        actualJobs.changed.push({ dealId, field: label, prior: was, current: now });
      }
    }
    if (jobsReported) actualJobs.reported++;

    for (const q of qlicis.filter((x) => x.dealId === dealId)) {
      const priorNote = [...p.keys()].some((k) => k.startsWith(`${q.id}::`));
      if (!priorNote) continue;
      amisIds.filed++;
      if (q.amisProjectNumber || str(c.get(key("tlr_note.project_number", q.id))) || str(p.get(key("tlr_note.project_number", q.id)))) amisIds.onFile++;
      else amisIds.missing.push({ dealId, qliciCode: q.qliciCode, field: "AMIS record number (note Project Number)", prior: "—", current: null });

      transactionIds.filed++;
      const was = str(p.get(key("tlr_note.originator_transaction_id", q.id))) ?? q.qliciCode;
      const entered = str(c.get(key("tlr_note.originator_transaction_id", q.id)));
      const now = entered ?? q.qliciCode;
      if (was === now) transactionIds.unchanged++;
      // Not entered yet, and the export's fallback (the QLICI code) would differ from last year.
      else if (!entered) transactionIds.notEntered.push({ dealId, qliciCode: q.qliciCode, field: "Originator Transaction ID", prior: was, current: null });
      else transactionIds.changed.push({ dealId, qliciCode: q.qliciCode, field: "Originator Transaction ID", prior: was, current: now });
    }
  }
  return { priorYear: year - 1, projects, amisIds, transactionIds, actualJobs };
}
