import { prisma } from "./prisma";
import { PROJECT_NUMBER_FIELD } from "./tlrScope";

/**
 * Validation of saved TLR values, run before a workbook is produced.
 *
 * Each rule is one the CDFI Fund's templates or AMIS itself enforces, so a failure here is
 * a rejection avoided rather than a style preference. Two families:
 *
 *   - field rules, which look at one year's values on their own;
 *   - prior-year checks, which compare against the previous filing, because AMIS refuses
 *     some values that move the wrong way between years (a delinquency count that drops,
 *     a note term that changes).
 *
 * Rules only fire when the values they compare are present. A blank field is not an error
 * here — completeness is reported separately — so a half-filled report shows what is
 * wrong with what has been entered, not a wall of "missing" noise.
 */

export type ValidationLevel = "error" | "warning";
export type ValidationFamily = "field_rules" | "prior_year" | "format";

export interface ValidationIssue {
  level: ValidationLevel;
  family: ValidationFamily;
  dealId: string;
  /** The AMIS column the issue is about, as it appears in the workbook header. */
  field: string;
  /** Set when the issue belongs to one note rather than the project. */
  qliciCode?: string;
  message: string;
}

type Values = Map<string, unknown>;
export const key = (fieldCode: string, qliciId: string | null) => `${qliciId ?? "deal"}::${fieldCode}`;

function periodEnd(year: number) {
  return new Date(Date.UTC(year, 11, 31));
}

export async function loadValues(dealIds: string[], year: number) {
  const rows = await prisma.structuredValue.findMany({
    where: { dealId: { in: dealIds }, reportingPeriodEnd: periodEnd(year) },
    select: {
      dealId: true,
      qliciId: true,
      valueText: true,
      valueNumber: true,
      valueBoolean: true,
      fieldDefinition: { select: { fieldCode: true } },
    },
  });
  const byDeal = new Map<string, Values>();
  for (const r of rows) {
    const value = r.valueBoolean ?? (r.valueNumber === null ? null : Number(r.valueNumber)) ?? r.valueText;
    if (!byDeal.has(r.dealId)) byDeal.set(r.dealId, new Map());
    byDeal.get(r.dealId)!.set(key(r.fieldDefinition.fieldCode, r.qliciId), value);
  }
  return byDeal;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export async function validateTlr(dealIds: string[], year: number): Promise<ValidationIssue[]> {
  if (dealIds.length === 0) return [];

  const [current, prior, qlicis] = await Promise.all([
    loadValues(dealIds, year),
    loadValues(dealIds, year - 1),
    prisma.qlici.findMany({ where: { dealId: { in: dealIds } }, select: { id: true, dealId: true, qliciCode: true } }),
  ]);

  const issues: ValidationIssue[] = [];

  for (const dealId of dealIds) {
    const v = current.get(dealId) ?? new Map();
    const p = prior.get(dealId) ?? new Map();
    const get = (code: string, q: string | null = null) => v.get(key(code, q));
    const getPrior = (code: string, q: string | null = null) => p.get(key(code, q));
    const hasAnyValue = v.size > 0;

    // Without the project number the sheets cannot be joined, so the workbook is unusable.
    // Only reported once someone has started the report, so untouched deals don't each
    // contribute an error before anyone has opened them.
    if (hasAnyValue && !get(PROJECT_NUMBER_FIELD)) {
      issues.push({ level: "error", family: "field_rules", dealId, field: "Project Number", message: "Project Number is missing. It joins the project, address and note sheets." });
    }

    // ---- Field rules ----
    const quality = num(get("tlr_project.number_of_quality_jobs"));
    const actualFinanced = num(get("tlr_project.actual_jobs_created_financed"));
    if (quality !== null && actualFinanced !== null && quality > actualFinanced) {
      issues.push({
        level: "error",
        family: "field_rules",
        dealId,
        field: "Number of Quality Jobs",
        message: `Quality jobs (${fmt(quality)}) exceed actual jobs created (${fmt(actualFinanced)}).`,
      });
    }

    const lowerDscr = get("tlr_project.lower_than_standard_debt_service_ratio");
    const standardDscr = num(get("tlr_project.standard_debt_service_coverage_ratio"));
    const projectedDscr = num(get("tlr_project.projected_debt_service_coverage_ratio"));
    if (lowerDscr === true && standardDscr !== null && projectedDscr !== null && standardDscr <= projectedDscr) {
      issues.push({
        level: "error",
        family: "field_rules",
        dealId,
        field: "Standard Debt Service Coverage Ratio",
        message: `Standard DSCR (${fmt(standardDscr)}) must be greater than projected DSCR (${fmt(projectedDscr)}) when "lower than standard" is YES.`,
      });
    }

    const projectedFinanced = num(get("tlr_project.projected_permanent_jobs_financed"));
    if (actualFinanced !== null && projectedFinanced !== null && projectedFinanced > 0 && actualFinanced < projectedFinanced * 0.75) {
      const pct = Math.round((1 - actualFinanced / projectedFinanced) * 100);
      issues.push({
        level: "warning",
        family: "field_rules",
        dealId,
        field: "Actual Jobs Created (Financed)",
        message: `${pct}% below projection (${fmt(actualFinanced)} of ${fmt(projectedFinanced)}). Once reported, AMIS won't allow edits.`,
      });
    }

    // ---- Per-note checks ----
    for (const q of qlicis.filter((x) => x.dealId === dealId)) {
      const txn = get("tlr_note.originator_transaction_id", q.id);
      if (typeof txn === "string" && txn !== "" && !/^[A-Za-z0-9-]+$/.test(txn)) {
        issues.push({
          level: "error",
          family: "format",
          dealId,
          qliciCode: q.qliciCode,
          field: "Originator Transaction ID",
          message: `"${txn}" contains a special character. Use letters, numbers and dashes only.`,
        });
      }

      // Prior-year: AMIS rejects a delinquency count that goes down between filings.
      const delinquent = num(get("tlr_note.number_of_60_days_or_more_delinquent", q.id));
      const delinquentPrior = num(getPrior("tlr_note.number_of_60_days_or_more_delinquent", q.id));
      if (delinquent !== null && delinquentPrior !== null && delinquent < delinquentPrior) {
        issues.push({
          level: "error",
          family: "prior_year",
          dealId,
          qliciCode: q.qliciCode,
          field: "Number of 60 Days or More Delinquent",
          message: `Reported ${fmt(delinquent)}, but ${year - 1} reported ${fmt(delinquentPrior)}. This count can't go down.`,
        });
      }

      // Prior-year: the term is the original term of the note, so it should not change.
      const term = num(get("tlr_note.term", q.id));
      const termPrior = num(getPrior("tlr_note.term", q.id));
      if (term !== null && termPrior !== null && term !== termPrior) {
        issues.push({
          level: "error",
          family: "prior_year",
          dealId,
          qliciCode: q.qliciCode,
          field: "Term",
          message: `Term changed from ${fmt(termPrior)} to ${fmt(term)} months vs ${year - 1}. Report the full original term, not the remaining term.`,
        });
      }

      const balance = num(get("tlr_note.principal_balance_outstanding", q.id));
      const balancePrior = num(getPrior("tlr_note.principal_balance_outstanding", q.id));
      if (balance !== null && balancePrior !== null && balance < balancePrior) {
        issues.push({
          level: "warning",
          family: "prior_year",
          dealId,
          qliciCode: q.qliciCode,
          field: "Principal Balance Outstanding",
          message: `Balance fell by $${fmt(balancePrior - balance)} since ${year - 1}. Confirm the repayment and check whether it must be reinvested.`,
        });
      }
    }
  }

  return issues;
}
