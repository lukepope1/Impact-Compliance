import { TLR_GUIDANCE, TLR_GUIDANCE_SOURCE, type TlrGuidanceRule } from "./tlrGuidance";

/**
 * Field rules from the CDFI Fund's NMTC TLR guidance (May 2026), applied to entered values.
 *
 * The rules come from the generated `tlrGuidance.ts` (one block per field, with page refs).
 * Only what the guidance states plainly is enforced:
 *   - a value outside a picklist the PDF lists cleanly (`optionsCertain`);
 *   - text over a stated length; numbers with too many decimals, outside a stated range, or
 *     not digits where "up to eight digits" is required;
 *   - NA (or Don't Know) on a field that doesn't allow it;
 *   - a blank field that's conditionally required, where the condition is a plain
 *     "<field> = <values>" the platform can evaluate (warning).
 * Everything else — conditions that depend on dates or several fields, free-text rules — is
 * shown on the form as the guidance's own words, not guessed at.
 */

export const GUIDANCE_SOURCE = TLR_GUIDANCE_SOURCE;
export const NA = "NA";
export const DONT_KNOW = "Don't Know";

const byCode = new Map(TLR_GUIDANCE.filter((r) => r.fieldCode).map((r) => [r.fieldCode!, r]));
export const guidanceFor = (fieldCode: string) => byCode.get(fieldCode) ?? null;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function allowsNa(r: TlrGuidanceRule) {
  return /\bNA\b/.test(r.format ?? "") || r.validations.some((v) => /\bNA is allowed\b/i.test(v)) || (r.optionsCertain && r.options.includes("NA"));
}
export const allowsDontKnow = (r: TlrGuidanceRule) => /Don't Know/i.test(r.format ?? "");

/** A numeric range stated in the format or a validation bullet, e.g. "=> 0 AND <= 100". */
function rangeOf(r: TlrGuidanceRule) {
  for (const s of [r.format ?? "", ...r.validations]) {
    const m = s.match(/(=>|>=|>)\s*(-?\d+(?:\.\d+)?)\s*AND\s*(<=|=<|<)\s*(-?\d+(?:\.\d+)?)/i);
    if (m) return { minIncl: m[1] !== ">", min: Number(m[2]), maxIncl: m[3] !== "<", max: Number(m[4]) };
  }
  if (/greater than zero/i.test(r.format ?? "")) return { minIncl: false, min: 0, maxIncl: true, max: Infinity };
  return null;
}

function maxDecimals(r: TlrGuidanceRule) {
  const f = (r.format ?? "").toLowerCase();
  if (/up to three decimal/.test(f) || /up to three decimals/.test(f)) return 3;
  if (/up to two decimal/.test(f)) return 2;
  return null;
}

function maxLength(r: TlrGuidanceRule) {
  const m = (r.format ?? "").match(/up to (\d+) characters/i) ?? r.validations.join(" ").match(/up to (\d+) characters/i);
  return m ? Number(m[1]) : null;
}

const cite = (r: TlrGuidanceRule) => `TLR guidance p.${r.page}`;

/** The problem with one entered value, or null. `value` is as stored: boolean, number or text. */
export function checkValue(fieldCode: string, value: unknown): string | null {
  const r = guidanceFor(fieldCode);
  if (!r || value === null || value === undefined || value === "") return null;

  if (value === NA) return allowsNa(r) ? null : `NA isn't allowed for this field (${cite(r)}).`;
  if (value === DONT_KNOW) return allowsDontKnow(r) ? null : `"Don't Know" isn't allowed for this field (${cite(r)}).`;

  if (r.optionsCertain && r.options.length && typeof value === "string") {
    const ok = r.options.some((o) => o.toUpperCase() === value.trim().toUpperCase());
    if (!ok) return `"${value}" isn't one of the values AMIS accepts: ${r.options.join(", ")} (${cite(r)}).`;
  }

  if (typeof value === "string") {
    const len = maxLength(r);
    if (len && value.length > len) return `${value.length} characters; AMIS allows up to ${len} (${cite(r)}).`;
    if (/up to eight digits/i.test(r.format ?? "") && !/^\d{1,8}$/.test(value.trim())) return `Must be digits only, up to eight (${cite(r)}).`;
    // "Numeric" identifiers (ZIP, FIPS, TIN, NAICS, project numbers) are kept as text so leading
    // zeros survive; the guidance's rule means digits only. The note sheet's Project Number is the
    // id AMIS assigns ("TLRP-00021987"), so the rule doesn't fit it.
    if (/^Response must be numeric/i.test(r.format ?? "") && fieldCode !== "tlr_note.project_number" && !/^\d+$/.test(value.trim())) {
      return `Must be digits only (${cite(r)}).`;
    }
  }

  const n = typeof value === "number" ? value : typeof value === "string" && /^Response must be (in )?(numeric|dollar)/i.test(r.format ?? "") ? Number(value.replace(/[$,]/g, "")) : null;
  if (n !== null && Number.isFinite(n)) {
    const dp = maxDecimals(r);
    if (dp !== null) {
      const decimals = (String(n).split(".")[1] ?? "").length;
      if (decimals > dp) return `${n} has ${decimals} decimal places; AMIS allows up to ${dp} (${cite(r)}).`;
    }
    const range = rangeOf(r);
    if (range) {
      const lowOk = range.minIncl ? n >= range.min : n > range.min;
      const highOk = range.maxIncl ? n <= range.max : n < range.max;
      if (!lowOk || !highOk) {
        const lo = `${range.minIncl ? "≥" : ">"} ${range.min}`;
        const hi = range.max === Infinity ? "" : ` and ${range.maxIncl ? "≤" : "<"} ${range.max}`;
        return `${n} is out of range: must be ${lo}${hi} (${cite(r)}).`;
      }
    }
  }
  return null;
}

/**
 * Conditions the platform can evaluate. A condition is one or more clauses joined by "and",
 * each "<Label> = <v1>, <v2> or <v3>". The label is a field's guidance label on either sheet
 * (a note's condition can name a project field and vice versa); values are YES/NO, the
 * field's codes, the exact names the guidance gives those codes ("Term Loan" → TERM), or
 * "any Real Estate option" (Purpose codes starting RE). A sentence with a date, a "not", or
 * anything else the platform can't evaluate is left as help text.
 */
export interface ConditionClause {
  fieldCode: string;
  label: string;
  /** "tlr_project__c" or "tlr_note__c" etc.: where the named field lives. */
  object: string;
  values: string[];
}
export interface SimpleCondition {
  clauses: ConditionClause[];
}

const labelIndex = new Map<string, TlrGuidanceRule>();
for (const r of TLR_GUIDANCE) {
  if (!r.fieldCode) continue;
  labelIndex.set(`${r.object}:${norm(r.label)}`, r);
  if (!labelIndex.has(`*:${norm(r.label)}`)) labelIndex.set(`*:${norm(r.label)}`, r);
}
// The guidance spells a few labels differently in its conditions than in its headings.
const LABEL_ALIASES: Record<string, string> = { qlictype: "qlicitype" };

function resolveLabel(object: string, label: string) {
  const k = norm(label.replace(/\(.*?\)/g, ""));
  const key = LABEL_ALIASES[k] ?? k;
  return labelIndex.get(`${object}:${key}`) ?? labelIndex.get(`*:${key}`) ?? null;
}

function parseClause(r: TlrGuidanceRule, clause: string): ConditionClause | null {
  const m = clause.match(/^(.+?)\s*=\s*(.+)$/);
  if (!m) return null;
  const [, label, rawRhs] = m;
  if (/\b(date|not|originated|part of|one or more|primary address)\b|[<>]/i.test(clause)) return null;
  const target = resolveLabel(r.object, label);
  if (!target?.fieldCode) return null;
  // Drop trailing remarks: "(Investee Type = BUS)", ", regardless of …", "Guidance:".
  const rhs = rawRhs.replace(/\(.*$/, "").replace(/,?\s*regardless\b.*$/i, "").replace(/\s*Guidance:.*$/i, "").replace(/[.;]\s*$/, "").trim();
  const values = rhs.split(/\s*,\s*(?:or\s+)?|\s+or\s+/i).map((v) => v.trim()).filter(Boolean);
  const toCodes = (v: string): string[] | null => {
    if (/^(YES|NO)$/i.test(v)) return [v.toUpperCase()];
    if (!target.optionsCertain) return null;
    if (/^(any )?Real Estate( option)?$/i.test(v)) {
      const re = target.options.filter((o) => /^RE/.test(o));
      return re.length ? re : null;
    }
    const code = target.options.find((o) => o.toUpperCase() === v.toUpperCase());
    if (code) return [code.toUpperCase()];
    const byName = Object.entries(target.optionLabels ?? {}).filter(([, name]) => norm(name) === norm(v));
    return byName.length === 1 ? [byName[0][0].toUpperCase()] : null;
  };
  const codes = values.map(toCodes);
  if (!codes.length || codes.some((c) => c === null)) return null;
  return { fieldCode: target.fieldCode, label: target.label, object: target.object, values: [...new Set((codes as string[][]).flat())] };
}

function parseCondition(r: TlrGuidanceRule, text: string): SimpleCondition | null {
  const m = text.match(/^Conditionally required (?:if|when) (.+?)\.?\s*$/i);
  if (!m) return null;
  const parts = m[1].split(/;?\s+and\s+/i);
  const clauses = parts.map((p) => parseClause(r, p.trim()));
  if (clauses.some((c) => c === null)) return null;
  return { clauses: clauses as ConditionClause[] };
}

const conditionsByCode = new Map(
  TLR_GUIDANCE.filter((r) => r.fieldCode).map((r) => [r.fieldCode!, r.conditions.map((c) => parseCondition(r, c)).filter((c): c is SimpleCondition => !!c)])
);
export const simpleConditionsFor = (fieldCode: string) => conditionsByCode.get(fieldCode) ?? [];

/** Does one stored value meet a clause? Booleans compare as YES/NO. */
export function clauseMet(c: ConditionClause, value: unknown) {
  if (value === null || value === undefined || value === "") return false;
  const v = typeof value === "boolean" ? (value ? "YES" : "NO") : String(value).trim().toUpperCase();
  return c.values.includes(v);
}

/** A readable form of a condition, for messages and the form. */
export const describeCondition = (c: SimpleCondition) => c.clauses.map((x) => `${x.label} = ${x.values.join("/")}`).join(" and ");

/** What the entry form shows for a field. */
export function formGuidance(fieldCode: string) {
  const r = guidanceFor(fieldCode);
  if (!r) return null;
  return {
    label: r.label,
    page: r.page,
    mandatory: r.mandatory,
    format: r.format,
    conditions: r.conditions,
    validations: r.validations,
    options: r.optionsCertain ? r.options : [],
    advisoryOptions: !r.optionsCertain && r.options.length ? r.options : [],
    multiSelect: !!r.multiSelect,
    allowsNa: allowsNa(r),
    allowsDontKnow: allowsDontKnow(r),
    callouts: r.callouts,
    checkedConditions: simpleConditionsFor(fieldCode).map(describeCondition),
  };
}

export const RULE_COUNTS = {
  fields: TLR_GUIDANCE.length,
  mandatory: TLR_GUIDANCE.filter((r) => r.mandatory).length,
  conditional: TLR_GUIDANCE.filter((r) => r.conditions.length).length,
  checkedConditions: [...conditionsByCode.values()].filter((c) => c.length).length,
  picklists: TLR_GUIDANCE.filter((r) => r.optionsCertain).length,
};
