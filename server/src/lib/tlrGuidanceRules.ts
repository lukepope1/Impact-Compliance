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
 * "any Real Estate option" (Purpose codes starting RE). Two other clause shapes are read too:
 *   - "Date Originated > | ≥ | is after <mm/dd/yyyy>" (the ≥ only survives a UTF-8 extraction);
 *   - "<Label> is not "NA"" (answered, and not NA).
 * A validation bullet "Mandatory field for TLR Notes originated on or after <date>" is read as a
 * condition on Date Originated as well. Anything else is left as help text.
 */
export interface ConditionClause {
  fieldCode: string;
  label: string;
  /** "tlr_project__c" or "tlr_note__c" etc.: where the named field lives. */
  object: string;
  /** "in": the value is one of `values`; "not_in": answered and none of them; "date": on or after / after `date`. */
  op?: "in" | "not_in" | "date";
  values: string[];
  /** ISO date for op "date". */
  date?: string;
  /** For op "date": true means on or after (≥), false strictly after (>). */
  inclusive?: boolean;
}

export const DATE_ORIGINATED = "tlr_note.date_originated";

function dateClause(op: string, mdy: string): ConditionClause {
  const [m, d, y] = mdy.split("/");
  return { fieldCode: DATE_ORIGINATED, label: "Date Originated", object: "tlr_note__c", op: "date", values: [], date: `${y}-${m}-${d}`, inclusive: /≥|>=|on or after/i.test(op) };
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
const LABEL_ALIASES: Record<string, string> = {
  qlictype: "qlicitype",
  jobsqualitymeasure: "jobqualitymeasure",
  accessiblejobsmeasures: "jobsaccessibilitymeasure",
};

function resolveLabel(object: string, label: string) {
  const k = norm(label.replace(/\(.*?\)/g, ""));
  const key = LABEL_ALIASES[k] ?? k;
  return labelIndex.get(`${object}:${key}`) ?? labelIndex.get(`*:${key}`) ?? null;
}

function parseClause(r: TlrGuidanceRule, clause: string): ConditionClause | null {
  const d = clause.match(/^Date Originated\s+(?:is\s+)?(≥|>=|>|after|on or after)\s+(\d{2}\/\d{2}\/\d{4})\.?$/i);
  if (d) return dateClause(d[1], d[2]);
  const n = clause.match(/^(.+?)\s+is not "NA"\.?$/i);
  if (n) {
    const target = resolveLabel(r.object, n[1].replace(/^(the)\s+/i, ""));
    return target?.fieldCode ? { fieldCode: target.fieldCode, label: target.label, object: target.object, op: "not_in", values: ["NA"] } : null;
  }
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

/** "Mandatory field for TLR Notes originated on or after 10/01/2023" (fees, ownership fields). */
function originatedOnOrAfter(r: TlrGuidanceRule): SimpleCondition | null {
  for (const v of r.validations) {
    const m = v.match(/^(?:Mandatory field|Required) for TLR Notes originated (on or after|after)\s+(\d{2}\/\d{2}\/\d{4})/i);
    if (m) return { clauses: [dateClause(m[1], m[2])] };
  }
  return null;
}

const conditionsByCode = new Map(
  TLR_GUIDANCE.filter((r) => r.fieldCode).map((r) => {
    const parsed = r.conditions.map((c) => parseCondition(r, c)).filter((c): c is SimpleCondition => !!c);
    const dated = originatedOnOrAfter(r);
    return [r.fieldCode!, dated ? [...parsed, dated] : parsed];
  })
);
export const simpleConditionsFor = (fieldCode: string) => conditionsByCode.get(fieldCode) ?? [];

/** A stored date as yyyy-mm-dd, or null. */
export function isoDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return null;
}

/** Does one stored value meet a clause? Booleans compare as YES/NO; dates as yyyy-mm-dd. */
export function clauseMet(c: ConditionClause, value: unknown) {
  if (value === null || value === undefined || value === "") return false;
  if (c.op === "date") {
    const d = isoDate(value);
    return !!d && (c.inclusive ? d >= c.date! : d > c.date!);
  }
  const v = typeof value === "boolean" ? (value ? "YES" : "NO") : String(value).trim().toUpperCase();
  return c.op === "not_in" ? !c.values.includes(v) : c.values.includes(v);
}

const mdy = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const describeClause = (x: ConditionClause) =>
  x.op === "date" ? `${x.label} ${x.inclusive ? "≥" : ">"} ${mdy(x.date!)}` : x.op === "not_in" ? `${x.label} is not NA` : `${x.label} = ${x.values.join("/")}`;

/** A readable form of a condition, for messages and the form. */
export const describeCondition = (c: SimpleCondition) => c.clauses.map(describeClause).join(" and ");

/**
 * Fields the guidance says to report "within 36 months of (loan) origination": actual jobs and
 * the 2023 outcome measures. They may stay blank until then.
 */
export const THIRTY_SIX_MONTH_FIELDS = new Set(
  TLR_GUIDANCE.filter((r) => r.fieldCode && r.validations.some((v) => /(?:reported|Report) within 36 months of (?:loan )?origination/i.test(v))).map((r) => r.fieldCode!)
);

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
  checkedConditions: TLR_GUIDANCE.filter((r) => r.conditions.some((c) => parseCondition(r, c))).length,
  picklists: TLR_GUIDANCE.filter((r) => r.optionsCertain).length,
};
