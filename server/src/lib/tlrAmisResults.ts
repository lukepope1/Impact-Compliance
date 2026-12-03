import { prisma } from "./prisma";
import { readXlsx, type ReadSheet } from "./xlsxRead";
import { TLR_CATALOG } from "./tlrFieldCatalog";
import { PROJECT_NUMBER_FIELD } from "./tlrScope";

/**
 * Reading back the workbook AMIS returns after a TLR upload.
 *
 * AMIS fills three things the platform's export leaves blank: a Result per row (SUCCESS or
 * an error), each note's AMIS project record number ("TLRP-00021987", in the note sheet's
 * Project Number column) and each disbursement's AMIS Number. The two identifiers must go
 * back into next year's upload so AMIS updates its records instead of creating duplicates.
 *
 * An AMIS workbook may hold every project the CDE filed, so rows are matched to this deal
 * and the rest ignored: project and address rows by the deal's project number, notes by
 * Originator Transaction ID, disbursements by their note plus date and amount.
 */

export interface ResultRow {
  sheet: string;
  row: number;
  ref: string;
  result: string;
  ok: boolean;
}

export interface AmisResultsPreview {
  fileName: string | null;
  projectNumber: string | null;
  notes: { qliciId: string; qliciCode: string; transactionId: string; tlrpNumber: string; current: string | null; change: "new" | "same" | "conflict" }[];
  disbursements: { disbursementId: string; qliciCode: string; date: string | null; amount: number | null; amisNumber: string; current: string | null; change: "new" | "same" | "conflict" }[];
  results: ResultRow[];
  unmatched: { sheet: string; row: number; reason: string }[];
  otherProjectRows: number;
}

const OBJECTS = ["tlr_project__c", "tlr_address__c", "tlr_note__c", "tlr_disbursement__c"] as const;
type Obj = (typeof OBJECTS)[number];

/** Which TLR object a sheet is: by name if AMIS kept ours, otherwise by best header overlap. */
function identify(sheet: ReadSheet): Obj | null {
  const byName = OBJECTS.find((o) => sheet.name.toLowerCase() === o.toLowerCase());
  if (byName) return byName;
  const header = new Set((sheet.rows[0] ?? []).map((h) => h.trim()));
  let best: { o: Obj; score: number } | null = null;
  for (const o of OBJECTS) {
    const names = TLR_CATALOG.find((c) => c.amisObject === o)!.fields.map((f) => f.amisFieldName);
    const score = names.filter((n) => header.has(n)).length / names.length;
    if (!best || score > best.score) best = { o, score };
  }
  return best && best.score >= 0.6 ? best.o : null;
}

function toIsoDate(v: string): string | null {
  if (!v) return null;
  if (/^\d+(\.\d+)?$/.test(v)) {
    // An Excel date serial (days since 1899-12-30).
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(v)) * 86_400_000);
    return d.toISOString().slice(0, 10);
  }
  // AMIS writes dates as Java Date text, e.g. "Thu Mar 17 00:00:00 GMT 2022".
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}

const norm = (s: string | null | undefined) => (s ?? "").trim();

export async function previewAmisResults(dealId: string, year: number, file: Buffer, fileName: string | null): Promise<AmisResultsPreview> {
  const sheets = readXlsx(file);
  const periodEnd = new Date(Date.UTC(year, 11, 31));
  const [qlicis, disbursements, values] = await Promise.all([
    prisma.qlici.findMany({ where: { dealId }, select: { id: true, qliciCode: true, amisProjectNumber: true } }),
    prisma.disbursement.findMany({ where: { qlici: { dealId } } }),
    prisma.structuredValue.findMany({
      where: { dealId, reportingPeriodEnd: periodEnd, fieldDefinition: { fieldCode: { in: [PROJECT_NUMBER_FIELD, "tlr_note.originator_transaction_id"] } } },
      select: { qliciId: true, valueText: true, valueNumber: true, fieldDefinition: { select: { fieldCode: true } } },
    }),
  ]);
  const valueText = (v: (typeof values)[number]) => v.valueText ?? (v.valueNumber === null ? "" : String(v.valueNumber));
  const projectNumber = norm(values.find((v) => v.fieldDefinition.fieldCode === PROJECT_NUMBER_FIELD && !v.qliciId) ? valueText(values.find((v) => v.fieldDefinition.fieldCode === PROJECT_NUMBER_FIELD && !v.qliciId)!) : "") || null;
  // A note's transaction id is what the export wrote: the entered id, else the QLICI code.
  const qliciByTxn = new Map<string, (typeof qlicis)[number]>();
  for (const q of qlicis) {
    const entered = values.find((v) => v.qliciId === q.id && v.fieldDefinition.fieldCode === "tlr_note.originator_transaction_id");
    qliciByTxn.set(norm(entered ? valueText(entered) : q.qliciCode), q);
  }

  const preview: AmisResultsPreview = { fileName, projectNumber, notes: [], disbursements: [], results: [], unmatched: [], otherProjectRows: 0 };
  const recognised = sheets.map((s) => ({ s, o: identify(s) })).filter((x) => x.o);
  if (recognised.length === 0) throw new Error("None of the sheets look like TLR sheets (project, address, note, disbursement). Upload the workbook AMIS returned.");

  for (const { s, o } of recognised) {
    const header = (s.rows[0] ?? []).map((h) => h.trim());
    const col = (name: string) => header.indexOf(name);
    const at = (row: string[], name: string) => norm(row[col(name)]);
    s.rows.slice(1).forEach((row, i) => {
      if (row.every((c) => !norm(c))) return;
      const rowNo = i + 2;
      const result = at(row, "Result");
      const record = (ref: string) => result && preview.results.push({ sheet: s.name, row: rowNo, ref, result, ok: /^success/i.test(result) });

      if (o === "tlr_project__c" || o === "tlr_address__c") {
        const pn = at(row, "Project Number");
        if (!projectNumber || pn !== projectNumber) return void preview.otherProjectRows++;
        record(`Project ${pn}`);
        return;
      }

      const txn = at(row, "Originator Transaction ID");
      const q = qliciByTxn.get(txn);
      if (!q) {
        // Notes carry the sub-CDE project number, so a note for this project we can't place is worth flagging.
        if (o === "tlr_note__c" && projectNumber && at(row, "Sub-CDE") === projectNumber) preview.unmatched.push({ sheet: s.name, row: rowNo, reason: `No note on this deal has transaction id "${txn}".` });
        else preview.otherProjectRows++;
        return;
      }

      if (o === "tlr_note__c") {
        record(`Note ${txn}`);
        const tlrp = at(row, "Project Number");
        if (tlrp) {
          const current = q.amisProjectNumber;
          preview.notes.push({ qliciId: q.id, qliciCode: q.qliciCode, transactionId: txn, tlrpNumber: tlrp, current, change: !current ? "new" : current === tlrp ? "same" : "conflict" });
        }
        return;
      }

      // Disbursement: the note's draws with the same date and amount.
      const date = toIsoDate(at(row, "Disbursement Date"));
      const amountText = at(row, "Source Amount").replace(/[$,]/g, "");
      const amount = amountText ? Number(amountText) : null;
      record(`Draw ${txn} ${date ?? ""}`.trim());
      const amisNumber = at(row, "AMIS Number");
      if (!amisNumber) return;
      const candidates = disbursements.filter(
        (d) =>
          d.qliciId === q.id &&
          (d.disbursementDate?.toISOString().slice(0, 10) ?? null) === date &&
          (amount === null ? d.sourceAmount === null : d.sourceAmount !== null && Math.abs(Number(d.sourceAmount) - amount) < 0.01)
      );
      if (candidates.length !== 1) {
        preview.unmatched.push({ sheet: s.name, row: rowNo, reason: candidates.length === 0 ? `No draw on note ${txn} dated ${date ?? "(none)"} for ${amount ?? "(no amount)"}.` : `${candidates.length} draws on note ${txn} share that date and amount, so AMIS Number ${amisNumber} can't be placed. Enter it by hand.` });
        return;
      }
      const d = candidates[0];
      preview.disbursements.push({ disbursementId: d.id, qliciCode: q.qliciCode, date, amount, amisNumber, current: d.amisNumber, change: !d.amisNumber ? "new" : d.amisNumber === amisNumber ? "same" : "conflict" });
    });
  }
  return preview;
}
