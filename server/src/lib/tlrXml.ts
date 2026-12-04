import { NMTC_XSD, XSD_ELEMENT_FOR, xsdAttributeFor, type XsdAttribute } from "./amisNmtcSchema";
import { TLR_CATALOG } from "./tlrFieldCatalog";

/** One row of one TLR object, keyed by the catalog's AMIS label, before any formatting. */
export interface XmlRecord {
  qliciId: string | null;
  values: Map<string, unknown>;
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const isoDate = (v: unknown) => {
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/**
 * Formats one value for its schema attribute. Returns the text to write, null to leave the
 * attribute out, or an { issue } explaining why the value can't be written.
 */
function formatForXsd(a: XsdAttribute, value: unknown): string | null | { issue: string } {
  if (value === null || value === undefined || value === "") return null;

  if (a.enumeration) {
    const options = a.enumeration.filter((o) => o !== "");
    let text = typeof value === "boolean" ? (value ? "yes" : "no") : String(value);
    if (/^(don'?t know|do not know)$/i.test(text)) text = options.includes("DK") ? "DK" : "Do Not Know";
    if (text === "true" || text === "false") text = text === "true" ? "yes" : "no";
    // Picklists differ in case (YES/NO here, Yes/No there); write the schema's own spelling.
    const match = options.find((o) => o.toLowerCase() === text.toLowerCase());
    return match ?? { issue: `"${String(value)}" isn't an AMIS option (${options.join(", ")})` };
  }

  switch (a.base) {
    case "date": {
      const d = isoDate(value);
      return d ?? { issue: `"${String(value)}" isn't a date` };
    }
    case "decimal":
    case "integer": {
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n)) return { issue: `"${String(value)}" isn't a number` };
      const text = a.base === "integer" ? String(Math.round(n)) : n.toFixed(a.fractionDigits ?? 2);
      const digits = text.replace(/[-.]/g, "").replace(/^0+(?=\d)/, "").length;
      if (a.totalDigits && digits > a.totalDigits) return { issue: `${text} has more than ${a.totalDigits} digits` };
      return text;
    }
    default: {
      const text = value instanceof Date ? isoDate(value)! : typeof value === "boolean" ? (value ? "YES" : "NO") : String(value);
      if (a.maxLength && text.length > a.maxLength) return { issue: `is ${text.length} characters; AMIS allows ${a.maxLength}` };
      return text;
    }
  }
}

/**
 * Builds one Transmission for the NMTC TLR upload schema (NMTC_TLR_Xml_Schema.xsd):
 * the project, its notes (each with its disbursements) and its address. Every value is
 * checked against the schema first; anything that would fail is returned as an issue.
 */
export function buildTlrXml(records: Record<string, XmlRecord[]>): { buffer: Buffer; issues: string[] } {
  const issues: string[] = [];

  function attributes(amisObject: string, rec: XmlRecord, rowLabel: string) {
    const element = NMTC_XSD.get(XSD_ELEMENT_FOR[amisObject])!;
    const out = new Map<string, string>();
    const fields = TLR_CATALOG.find((o) => o.amisObject === amisObject)!.fields;
    for (const f of fields) {
      const a = xsdAttributeFor(amisObject, f);
      if (!a) continue;
      const formatted = formatForXsd(a, rec.values.get(f.amisFieldName));
      if (formatted && typeof formatted === "object") issues.push(`${rowLabel} · ${f.amisFieldName}: ${formatted.issue}`);
      else if (formatted !== null) out.set(a.name, formatted);
    }
    for (const a of element.attributes) {
      if (a.required && !out.has(a.name)) {
        const label = fields.find((f) => xsdAttributeFor(amisObject, f)?.name === a.name)?.amisFieldName ?? a.name;
        if (!issues.some((i) => i.startsWith(`${rowLabel} · ${label}:`))) issues.push(`${rowLabel} · ${label}: required by AMIS`);
      }
    }
    return [...out].map(([k, v]) => ` ${k}="${escapeXml(v)}"`).join("");
  }

  const project = records.tlr_project__c?.[0];
  const notes = records.tlr_note__c ?? [];
  const draws = records.tlr_disbursement__c ?? [];
  const address = records.tlr_address__c?.[0];

  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', "<Transmission>"];
  if (project) {
    lines.push(`  <TLRProject${attributes("tlr_project__c", project, "Project")}>`);
    notes.forEach((note, i) => {
      const noteLabel = `Note ${i + 1}`;
      const children = draws.filter((d) => d.qliciId === note.qliciId);
      const attrs = attributes("tlr_note__c", note, noteLabel);
      if (children.length === 0) lines.push(`    <TLRNote${attrs}/>`);
      else {
        lines.push(`    <TLRNote${attrs}>`);
        children.forEach((d, j) => lines.push(`      <LoanSourceandDisbursements${attributes("tlr_disbursement__c", d, `${noteLabel} disbursement ${j + 1}`)}/>`));
        lines.push("    </TLRNote>");
      }
    });
    if (address) lines.push(`    <TLRAddress${attributes("tlr_address__c", address, "Address")}/>`);
    lines.push("  </TLRProject>");
  }
  lines.push("</Transmission>", "");
  return { buffer: Buffer.from(lines.join("\n"), "utf8"), issues };
}
