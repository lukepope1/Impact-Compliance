import fs from "fs";
import path from "path";
import { TLR_CATALOG, type TlrFieldSpec } from "./tlrFieldCatalog";

/**
 * The CDFI Fund's NMTC TLR upload schema (NMTC_TLR_Xml_Schema.xsd), read from
 * server/reference/amis-nmtc-templates. That folder holds the official AMIS upload
 * templates as the Fund publishes them; this is what an XML upload must validate against.
 *
 * Structure: Transmission > TLRProject (1 per deal) > TLRNote (1 per QLICI) >
 * LoanSourceandDisbursements (1 per draw), and TLRProject > TLRAddress.
 */

export interface XsdAttribute {
  name: string;
  required: boolean;
  base: "string" | "decimal" | "integer" | "date";
  enumeration: string[] | null;
  maxLength: number | null;
  totalDigits: number | null;
  fractionDigits: number | null;
}

export interface XsdElement {
  name: string;
  attributes: XsdAttribute[];
}

const SCHEMA_PATH = path.resolve(__dirname, "../../reference/amis-nmtc-templates/NMTC_TLR_Xml_Schema.xsd");

/** Minimal reader for this schema's shape: named elements whose complexType holds attributes. */
function parseXsd(xsd: string): Map<string, XsdElement> {
  const elements = new Map<string, XsdElement>();
  const stack: XsdElement[] = [];
  const tagRe = /<(\/?)xs:(element|attribute|enumeration|maxLength|totalDigits|fractionDigits|restriction)\b([^>]*?)(\/?)>/g;
  let current: XsdAttribute | null = null;
  let m: RegExpExecArray | null;
  const attr = (s: string, n: string) => new RegExp(`\\b${n}="([^"]*)"`).exec(s)?.[1];
  while ((m = tagRe.exec(xsd))) {
    const [, closing, tag, body, selfClosing] = m;
    if (tag === "element") {
      if (closing) stack.pop();
      else {
        const el = { name: attr(body, "name")!, attributes: [] };
        elements.set(el.name, el);
        if (!selfClosing) stack.push(el);
      }
    } else if (tag === "attribute") {
      if (closing) {
        current = null;
      } else {
        const type = attr(body, "type");
        current = {
          name: attr(body, "name")!,
          required: attr(body, "use") === "required",
          base: type === "xs:date" ? "date" : "string",
          enumeration: null,
          maxLength: null,
          totalDigits: null,
          fractionDigits: null,
        };
        stack[stack.length - 1].attributes.push(current);
        if (selfClosing) current = null;
      }
    } else if (current && !closing) {
      const value = attr(body, "value") ?? attr(body, "base");
      if (tag === "restriction" && value) current.base = (value.replace("xs:", "") as XsdAttribute["base"]) || "string";
      if (tag === "enumeration") (current.enumeration ??= []).push(value ?? "");
      if (tag === "maxLength") current.maxLength = Number(value);
      if (tag === "totalDigits") current.totalDigits = Number(value);
      if (tag === "fractionDigits") current.fractionDigits = Number(value);
    }
  }
  return elements;
}

export const NMTC_XSD = parseXsd(fs.readFileSync(SCHEMA_PATH, "utf8"));

/** Which XSD element each catalog object becomes. */
export const XSD_ELEMENT_FOR: Record<string, string> = {
  tlr_project__c: "TLRProject",
  tlr_note__c: "TLRNote",
  tlr_address__c: "TLRAddress",
  tlr_disbursement__c: "LoanSourceandDisbursements",
};

/** Where a catalog label and the schema's attribute name don't line up by spelling. */
const NAME_EXCEPTIONS: Record<string, string> = {
  "Record Type of New Record": "RecordType",
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The XSD attribute a catalog field is written to, or null for columns that aren't part
 * of an upload: AMIS's own "Result" column, and "Sub-CDE" and "Multi-CDE Address ID",
 * which the upload schema doesn't carry.
 */
export function xsdAttributeFor(amisObject: string, field: TlrFieldSpec): XsdAttribute | null {
  const el = NMTC_XSD.get(XSD_ELEMENT_FOR[amisObject]);
  if (!el) return null;
  const wanted = norm(NAME_EXCEPTIONS[field.amisFieldName] ?? field.amisFieldName);
  return el.attributes.find((a) => norm(a.name) === wanted) ?? null;
}

/** For the docs and tests: catalog fields with no schema attribute, and required attributes with no catalog field. */
export function schemaCoverage() {
  return TLR_CATALOG.map((o) => {
    const el = NMTC_XSD.get(XSD_ELEMENT_FOR[o.amisObject])!;
    const mapped = new Set<string>();
    const unmapped: string[] = [];
    for (const f of o.fields) {
      const a = xsdAttributeFor(o.amisObject, f);
      if (a) mapped.add(a.name);
      else unmapped.push(f.amisFieldName);
    }
    return { amisObject: o.amisObject, element: el.name, unmapped, schemaOnly: el.attributes.filter((a) => !mapped.has(a.name)).map((a) => a.name + (a.required ? " (required)" : "")) };
  });
}
