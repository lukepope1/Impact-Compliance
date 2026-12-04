#!/usr/bin/env node
/**
 * Generates server/src/lib/tlrGuidance.ts from the CDFI Fund's NMTC TLR guidance.
 *
 *   pdftotext -layout -enc UTF-8 NMTCAllocateeTLRGuidance_May2026_Updated_June2026.pdf guide.txt
 *   node server/scripts/generate-tlr-guidance.mjs guide.txt
 *
 * Source: https://www.cdfifund.gov/system/files/2026-06/NMTCAllocateeTLRGuidance_May2026_Updated_June2026.pdf
 * Part II ("Allocatee TLR Data Point Guidance") has one block per field, headed
 * "<Label> (Column X)". From each block this keeps, verbatim where possible:
 *   - whether it says "Mandatory Field";
 *   - its "Conditionally required if …" sentences;
 *   - its response format ("Response must be …", "mm/dd/yyyy", "Alphanumeric");
 *   - its other validation bullets;
 *   - the option codes listed under "Please select one of the following" / "Choose one of the
 *     pre-defined values";
 *   - "Annual Update Field" / "36-Month" / "Compliance Check" callouts;
 *   - the page it starts on.
 * The PDF's text layout is loose, so option lists are extracted heuristically. The output
 * records `optionsCertain: false` where the codes and descriptions didn't pair up cleanly, and
 * validation treats those lists as advisory.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [guidePath] = process.argv.slice(2);
if (!guidePath) {
  console.error("usage: node generate-tlr-guidance.mjs <guide.txt>");
  process.exit(1);
}
// Extract with -enc UTF-8 so comparison symbols survive ("Date Originated ≥ 10/01/2023"; the
// default encoding drops the ≥). UTF-8 also brings typographic ligatures and curly quotes,
// which are folded back to plain text here so phrases like "Mandatory field" still match.
const PLAIN = { "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl", "‘": "'", "’": "'", "“": '"', "”": '"' };
const lines = fs
  .readFileSync(guidePath, "utf8")
  .replace(/[ﬀ-ﬄ‘’“”]/g, (c) => PLAIN[c])
  .split(/\r?\n/);

let start = 0;
let seen = 0;
lines.forEach((l, i) => {
  if (/II\.\s*ALLOCATEE TLR DATA POINT GUIDANCE/.test(l) && ++seen === 2) start = i;
});
const SECTIONS = [
  [/^\s*1\.\s*TLR Note Data Fields/i, "tlr_note__c"],
  [/^\s*2\.\s*TLR Project Data Fields/i, "tlr_project__c"],
  [/^\s*3\.\s*TLR Address Data Fields/i, "tlr_address__c"],
  [/^\s*4\.\s*Loan Source and Disbursement/i, null],
];

// Split Part II into field blocks, tracking the page from the running header.
let object = null;
let page = null;
let headerNext = false;
const blocks = [];
let current = null;
let prev = "";
for (let i = start; i < lines.length; i++) {
  const raw = lines[i];
  for (const [re, o] of SECTIONS) if (re.test(raw)) { object = o; current = null; }
  if (/CDFI FUND \| NMTC TLR Reporting Instructions/.test(raw)) { headerNext = true; continue; }
  if (headerNext && /^\s*\d+\s*$/.test(raw)) { page = Number(raw.trim()) ; headerNext = false; continue; }
  if (raw.trim()) headerNext = false;
  if (!object) continue;
  const m = raw.match(/^\s*(.*?)\s*\(Column\s+([A-Z]{1,3})\)\s*$/);
  if (m) {
    let label = m[1].trim();
    // A heading that wrapped: the first half is on the previous non-blank line.
    if (!label || /^[a-z(]/.test(label) || /^(QALICB Affiliate|Redevelopment Area)/.test(label)) label = `${prev} ${label}`.trim();
    current = { object, column: m[2], label: label.replace(/\s+/g, " ").replace(/�/g, "–"), page, text: [] };
    blocks.push(current);
  } else if (current) {
    current.text.push(raw);
  }
  if (raw.trim()) prev = raw.trim();
}

const clean = (s) => s.replace(/�/g, "–").replace(/\s+/g, " ").trim();

function parseBlock(b) {
  const t = b.text;
  const joined = clean(t.join(" "));
  const out = {
    object: b.object,
    column: b.column,
    label: b.label,
    page: b.page,
    mandatory: /Mandatory Field/i.test(joined),
    conditions: [],
    format: null,
    validations: [],
    options: [],
    optionsCertain: false,
    callouts: [],
  };
  if (/Annual Update Field/i.test(joined)) out.callouts.push("annual_update");
  if (/36[- ]Month/i.test(joined)) out.callouts.push("thirty_six_month");
  if (/Compliance Check/i.test(joined)) out.callouts.push("compliance_check");

  // Bullets after "Validations:" — joined across wrapped lines.
  const bullets = [];
  let inVal = false;
  for (const l of t) {
    if (/^\s*Validations:/.test(l)) { inVal = true; continue; }
    if (!inVal) continue;
    if (/Please select one of the following|Choose one of the pre-defined|Response must be|format of mm\/dd\/yyyy|^\s*Alphanumeric\s*$/i.test(l)) { inVal = false; continue; }
    if (/^\s*[–•�]\s+/.test(l)) bullets.push(clean(l.replace(/^\s*[–•�]\s+/, "")));
    else if (l.trim() && bullets.length && /^\s{6,}\S/.test(l)) bullets[bullets.length - 1] += " " + clean(l);
    else if (!l.trim()) continue;
    else inVal = false;
  }
  for (const v of bullets) {
    if (/^Mandatory Field\.?$/i.test(v)) continue;
    if (/^Conditionally required/i.test(v)) out.conditions.push(v);
    else out.validations.push(v);
  }

  // The format sits on its own right-aligned line; take that line only, from "response must be".
  const fmLine = t.find((l) => /response must be/i.test(l));
  if (!fmLine && t.some((l) => /Date Format yyyy\s*$/i.test(l))) out.format = "Date Format yyyy";
  else if (fmLine && /mm\/dd\/yyyy/i.test(fmLine)) out.format = "mm/dd/yyyy";
  else if (fmLine) {
    const v = clean(fmLine.slice(fmLine.search(/response must be/i)).split(/\s{3,}/)[0]).replace(/\s+\d+$/, "");
    out.format = v.charAt(0).toUpperCase() + v.slice(1);
  } else if (/format of mm\/dd\/yyyy/i.test(joined)) out.format = "mm/dd/yyyy";
  else if (/\bAlphanumeric\b/.test(joined)) out.format = "Alphanumeric";

  // Option codes: after the "select" phrase, a code at the start of a line followed by its
  // description, or a code alone on a line (the PDF sometimes splits them).
  const optStart = t.findIndex((l) => /Please select one of the following|Choose one of the pre-defined|select from the following|Select (?:one|all)/i.test(l));
  out.multiSelect = /Select all that apply/i.test(joined);
  if (optStart >= 0) {
    const codes = [];
    const labels = {};
    let descLines = 0;
    for (const l of t.slice(optStart + 1)) {
      if (/CDFI FUND \|/.test(l) || /Response must be/.test(l)) break;
      const pair = l.match(/^\s{0,12}([A-Z0-9][A-Z0-9_\-\/&+.]*(?: [A-Z0-9][A-Z0-9_\-]*)?)\s{2,}(\S.*)$/);
      const alone = l.match(/^\s{0,12}([A-Z][A-Z0-9_\-]{1,24})\s*$/);
      if (pair && !/^[A-Z][a-z]/.test(pair[1])) {
        codes.push(pair[1].trim());
        descLines++;
        // The description's first phrase on the code's own line (before a dash or colon).
        // Where the PDF misaligns a list this can be another option's text, so it's only
        // used to match a condition's wording exactly, never shown as the meaning.
        labels[pair[1].trim()] = clean(pair[2]).split(/\s[–-]\s|:/)[0].trim();
      }
      else if (alone) codes.push(alone[1]);
      else if (l.trim() && /^\s{15,}\S/.test(l)) descLines++;
    }
    out.options = [...new Set(codes)];
    out.optionLabels = labels;
    // Certain when every code had its description on the same line.
    // Lists of plain-English labels (e.g. "Livable wage") instead of codes can't be read
    // reliably from the PDF text, so they're advisory.
    const region = t.slice(optStart, optStart + 40);
    const labelList = out.multiSelect || region.some((l) => /^\s{0,24}[A-Z][a-z]+(?: [A-Za-z&\/]+)*\s{2,}[A-Z]/.test(l));
    out.optionsCertain = !labelList && out.options.length > 0 && codes.every((c) => t.some((l) => new RegExp(`^\\s{0,12}${c.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&")}\\s{2,}\\S`).test(l)));
  }
  return out;
}

const fields = blocks.map(parseBlock);

// Join to the catalog by AMIS object and column letter, which match one-for-one.
const catSrc = fs.readFileSync(path.join(here, "../src/lib/tlrFieldCatalog.ts"), "utf8");
const json = catSrc.slice(catSrc.indexOf("export const TLR_CATALOG")).replace(/^[^=]*=\s*/, "");
const catalog = JSON.parse(json.slice(0, json.lastIndexOf("]") + 1));
const codeOf = new Map(catalog.flatMap((o) => o.fields.map((f) => [`${o.amisObject}:${f.column}`, f.fieldCode])));
let unmatched = 0;
const rules = fields.map((f) => {
  const fieldCode = codeOf.get(`${f.object}:${f.column}`) ?? null;
  if (!fieldCode) unmatched++;
  return { fieldCode, ...f };
});

const header = `// GENERATED FILE — do not edit by hand.
// Produced by server/scripts/generate-tlr-guidance.mjs from the CDFI Fund's
// "NMTC TLR Reporting Instructions for AMIS" (May 2026, updated June 2026), Part II:
// https://www.cdfifund.gov/system/files/2026-06/NMTCAllocateeTLRGuidance_May2026_Updated_June2026.pdf
//
// ${rules.length} field blocks; joined to the catalog by AMIS object and column letter.
// Option lists are extracted from PDF text; \`optionsCertain: false\` marks lists whose layout
// didn't pair cleanly, and those are advisory only.

export interface TlrGuidanceRule {
  fieldCode: string | null;
  object: string;
  column: string;
  label: string;
  page: number | null;
  mandatory: boolean;
  conditions: string[];
  format: string | null;
  validations: string[];
  options: string[];
  optionsCertain: boolean;
  multiSelect?: boolean;
  optionLabels?: Record<string, string>;
  callouts: ("annual_update" | "thirty_six_month" | "compliance_check")[];
}

export const TLR_GUIDANCE_SOURCE = {
  title: "NMTC TLR Reporting Instructions for AMIS (May 2026, updated June 2026)",
  url: "https://www.cdfifund.gov/system/files/2026-06/NMTCAllocateeTLRGuidance_May2026_Updated_June2026.pdf",
};

export const TLR_GUIDANCE: TlrGuidanceRule[] = `;
fs.writeFileSync(path.join(here, "../src/lib/tlrGuidance.ts"), header + JSON.stringify(rules, null, 2) + ";\n");
const s = (p) => rules.filter(p).length;
console.log(`fields ${rules.length}, unmatched ${unmatched}, mandatory ${s((r) => r.mandatory)}, conditional ${s((r) => r.conditions.length)}, with format ${s((r) => r.format)}, picklists ${s((r) => r.options.length)} (uncertain ${s((r) => r.options.length && !r.optionsCertain)}), no page ${s((r) => r.page === null)}`);
