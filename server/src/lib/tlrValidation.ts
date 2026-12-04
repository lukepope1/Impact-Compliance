import { prisma } from "./prisma";
import { EDITABLE_TLR_OBJECTS, PROJECT_NUMBER_FIELD } from "./tlrScope";
import { crossFieldIssues, multiCdeIssues } from "./tlrMultiCde";
import { DATE_ORIGINATED, THIRTY_SIX_MONTH_FIELDS, checkValue, clauseMet, describeCondition, guidanceFor, isoDate, simpleConditionsFor } from "./tlrGuidanceRules";
import { compliancePeriodEnd } from "./qeiCloseout";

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
export type ValidationFamily = "field_rules" | "prior_year" | "format" | "multi_cde";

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
      valueDate: true,
      fieldDefinition: { select: { fieldCode: true } },
    },
  });
  const byDeal = new Map<string, Values>();
  for (const r of rows) {
    const value = r.valueBoolean ?? (r.valueNumber === null ? null : Number(r.valueNumber)) ?? r.valueDate ?? r.valueText;
    if (!byDeal.has(r.dealId)) byDeal.set(r.dealId, new Map());
    byDeal.get(r.dealId)!.set(key(r.fieldDefinition.fieldCode, r.qliciId), value);
  }
  return byDeal;
}

/** yyyy-mm-dd plus whole months. */
function addMonths(iso: string, months: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

const LOAN_STATUS = "tlr_note.loan_status";
const LOAN_STATUS_PAGE = guidanceFor(LOAN_STATUS)?.page ?? 50;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export async function validateTlr(dealIds: string[], year: number): Promise<ValidationIssue[]> {
  if (dealIds.length === 0) return [];

  const [current, prior, qlicis] = await Promise.all([
    loadValues(dealIds, year),
    loadValues(dealIds, year - 1),
    prisma.qlici.findMany({ where: { dealId: { in: dealIds } }, select: { id: true, dealId: true, qliciCode: true, cdeParticipationId: true } }),
  ]);
  // When each note's seven-year compliance period ends: seven years from the QEI of the
  // Sub-CDE that made it (the Sub-CDE is tied to the note through its CDE participation).
  const participationIds = [...new Set(qlicis.map((q) => q.cdeParticipationId).filter((x): x is string => !!x))];
  const qeis = participationIds.length
    ? await prisma.qei.findMany({ where: { isPlanned: false, subCde: { cdeParticipationId: { in: participationIds } } }, select: { qeiDate: true, subCde: { select: { cdeParticipationId: true } } } })
    : [];
  const periodEndByParticipation = new Map<string, string>();
  for (const q of qeis) {
    const end = isoDate(compliancePeriodEnd(q.qeiDate))!;
    const p = q.subCde.cdeParticipationId!;
    // A Sub-CDE with more than one QEI: the note is in period until the last one ends.
    if (!periodEndByParticipation.has(p) || end > periodEndByParticipation.get(p)!) periodEndByParticipation.set(p, end);
  }
  // Every draw on the deal is in the workbook, so every draw is checked.
  const draws = await prisma.disbursement.findMany({
    where: { qlici: { dealId: { in: dealIds } } },
    select: { qliciId: true, qeiName: true, sourceType: true, amisNumber: true, disbursementDate: true, sourceAmount: true, qlici: { select: { dealId: true, qliciCode: true } } },
  });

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
      // TLR guidance (May 2026) p.132: "Response must be text, up to 20 characters".
      if (typeof txn === "string" && txn.length > 20) {
        issues.push({
          level: "error",
          family: "format",
          dealId,
          qliciCode: q.qliciCode,
          field: "Originator Transaction ID",
          message: `"${txn}" is ${txn.length} characters. AMIS allows up to 20.`,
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

  // ---- Field rules from the TLR guidance (May 2026), per deal and per note ----
  for (const dealId of dealIds) {
    const v = current.get(dealId) ?? new Map<string, unknown>();
    if (v.size === 0) continue; // nothing entered yet: no completeness noise
    const notes = qlicis.filter((x) => x.dealId === dealId);
    // A clause names a field on either sheet: project fields are read once per deal; a
    // note field is met if any note on the deal meets it.
    const read = (fieldCode: string, object: string, qliciId: string | null) =>
      object === "tlr_note__c" ? (qliciId ? [v.get(key(fieldCode, qliciId))] : notes.map((n) => v.get(key(fieldCode, n.id)))) : [v.get(key(fieldCode, null))];

    // Dates the guidance measures from: each note's Date Originated, and the earliest of them
    // for the project's "report within 36 months of origination" fields.
    const originated = notes.map((n) => ({ n, d: isoDate(v.get(key(DATE_ORIGINATED, n.id))) })).filter((x): x is { n: typeof notes[number]; d: string } => !!x.d);
    const today = new Date().toISOString().slice(0, 10);
    for (const { n, d } of originated) {
      if (d > today) issues.push({ level: "error", family: "field_rules", dealId, qliciCode: n.qliciCode, field: "Date Originated", message: `Date Originated (${d}) must be before today (TLR guidance p.51).` });
    }
    // Hot Zone "Must be NO or NA if Date Originated is after 12/31/12" (TLR guidance p.119).
    if (v.get(key("tlr_project.located_in_a_hot_zone", null)) === true && originated.some((x) => x.d > "2012-12-31")) {
      issues.push({ level: "error", family: "field_rules", dealId, field: "Located in a Hot Zone", message: "Must be NO or NA for a note originated after 12/31/2012 (TLR guidance p.119)." });
    }
    // Loan Status ACTIVE END: "Active but the financial note has reached the end of its
    // seven-year compliance reporting period" (TLR guidance p.50). Not an AMIS
    // validation, so these are warnings: the period end is worked out from the QEI date.
    for (const n of notes) {
      const status = String(v.get(key(LOAN_STATUS, n.id)) ?? "").toUpperCase().replace(/[^A-Z]/g, "");
      const end = n.cdeParticipationId ? periodEndByParticipation.get(n.cdeParticipationId) : undefined;
      if (!status || !end) continue;
      const reached = end <= `${year}-12-31`;
      if (status === "ACTIVE" && reached) {
        issues.push({ level: "warning", family: "field_rules", dealId, qliciCode: n.qliciCode, field: "Loan Status", message: `The note's seven-year compliance period ended ${end}, so an open note is reported as ACTIVE END, not ACTIVE (TLR guidance p.${LOAN_STATUS_PAGE}).` });
      }
      if (status === "ACTIVEEND" && !reached) {
        issues.push({ level: "warning", family: "field_rules", dealId, qliciCode: n.qliciCode, field: "Loan Status", message: `ACTIVE END is for a note past its seven-year compliance period, which for this note ends ${end}. Report it as ACTIVE until then (TLR guidance p.${LOAN_STATUS_PAGE}).` });
      }
    }
    const earliest = originated.map((x) => x.d).sort()[0] ?? null;
    const deadline = earliest ? addMonths(earliest, 36) : null;
    const thisEnd = `${year}-12-31`;
    const nextEnd = `${year + 1}-12-31`;
    const overdue36: string[] = [];
    const due36: string[] = [];

    for (const o of EDITABLE_TLR_OBJECTS) {
      const scopes: (string | null)[] = o.scope === "qlici" ? notes.map((n) => n.id) : [null];
      for (const qliciId of scopes) {
        const qliciCode = qliciId ? notes.find((n) => n.id === qliciId)?.qliciCode : undefined;
        const blankMandatory: string[] = [];
        const blankConditional: string[] = [];
        for (const f of o.fields) {
          const value = v.get(key(f.fieldCode, qliciId));
          const problem = checkValue(f.fieldCode, value);
          if (problem) issues.push({ level: "error", family: "format", dealId, qliciCode, field: f.amisFieldName, message: problem });
          if (value !== undefined && value !== null && value !== "") continue;
          const rule = guidanceFor(f.fieldCode);
          // The project number has its own check above; the note sheet's Project Number is assigned by AMIS.
          if (rule?.mandatory && f.fieldCode !== PROJECT_NUMBER_FIELD && f.fieldCode !== "tlr_note.project_number") blankMandatory.push(f.amisFieldName);
          const conditions = simpleConditionsFor(f.fieldCode);
          const met = conditions.find((c) => c.clauses.every((cl) => read(cl.fieldCode, cl.object, qliciId).some((x) => clauseMet(cl, x))));
          // "Report within 36 months of origination": may stay blank until the deadline (TLR pp.92–103).
          if (THIRTY_SIX_MONTH_FIELDS.has(f.fieldCode)) {
            const required = guidanceFor(f.fieldCode)?.conditions.length ? !!met : true;
            if (required && deadline && deadline <= thisEnd) overdue36.push(f.amisFieldName);
            else if (required && deadline && deadline <= nextEnd) due36.push(f.amisFieldName);
            continue;
          }
          if (met) blankConditional.push(`${f.amisFieldName} (because ${describeCondition(met)})`);
        }
        const sheet = o.amisObject.replace(/^tlr_|__c$/g, "");
        if (blankMandatory.length) {
          issues.push({
            level: "warning",
            family: "field_rules",
            dealId,
            qliciCode,
            field: `Mandatory ${sheet} fields`,
            message: `${blankMandatory.length} mandatory ${sheet} ${blankMandatory.length === 1 ? "field is" : "fields are"} blank: ${blankMandatory.slice(0, 6).join(", ")}${blankMandatory.length > 6 ? `, and ${blankMandatory.length - 6} more` : ""}.`,
          });
        }
        if (blankConditional.length) {
          issues.push({
            level: "warning",
            family: "field_rules",
            dealId,
            qliciCode,
            field: `Required by other answers (${sheet})`,
            message: `Required because of other answers, and blank: ${blankConditional.slice(0, 5).join("; ")}${blankConditional.length > 5 ? `; and ${blankConditional.length - 5} more` : ""}.`,
          });
        }
      }
    }
    const list = (xs: string[]) => `${xs.slice(0, 6).join(", ")}${xs.length > 6 ? `, and ${xs.length - 6} more` : ""}`;
    if (overdue36.length) {
      issues.push({ level: "error", family: "field_rules", dealId, field: "36-month reporting", message: `Due within 36 months of origination (${earliest}), so by ${deadline}, and still blank: ${list(overdue36)} (TLR guidance pp.92–103).` });
    }
    if (due36.length) {
      issues.push({ level: "warning", family: "field_rules", dealId, field: "36-month reporting", message: `Due by ${deadline}, 36 months after origination (${earliest}); next year's TLR is the last before then: ${list(due36)} (TLR guidance pp.92–103).` });
    }
  }

  // ---- Cross-field rules (Total Project Cost, housing, jobs) and Multi-CDE set-up ----
  for (const dealId of dealIds) {
    const noteIds = qlicis.filter((x) => x.dealId === dealId).map((x) => x.id);
    issues.push(...crossFieldIssues(dealId, current.get(dealId) ?? new Map(), prior.get(dealId) ?? new Map(), noteIds));
  }
  issues.push(...(await multiCdeIssues(dealIds, current)));

  // ---- Loan Source and Disbursement rules (TLR guidance May 2026, pp.132–133) ----
  for (const d of draws) {
    const base = { family: "field_rules" as const, dealId: d.qlici.dealId, qliciCode: d.qlici.qliciCode };
    const when = d.disbursementDate ? ` dated ${d.disbursementDate.toISOString().slice(0, 10)}` : "";
    if (!d.sourceType) {
      issues.push({ ...base, level: "error", field: "Record Type of New Record", message: `A draw${when} has no Loan Source Type. Choose QEI, RQI or Other.` });
    }
    if (!d.disbursementDate) {
      issues.push({ ...base, level: "error", field: "Disbursement Date", message: "A draw has no disbursement date. It's mandatory." });
    }
    if (d.sourceType === "qei") {
      if (!d.qeiName) issues.push({ ...base, level: "error", field: "QEI Name", message: `A QEI draw${when} has no QEI Name.` });
      else if (!/^QEI\d{8}$/.test(d.qeiName)) {
        issues.push({ ...base, level: "error", family: "format", field: "QEI Name", message: `"${d.qeiName}" isn't a QEI identifier. AMIS expects "QEI" followed by eight digits, e.g. QEI12345678.` });
      }
    }
    if (d.sourceType === "rqi" && !d.amisNumber) {
      issues.push({ ...base, level: "error", field: "AMIS Number", message: `An RQI draw${when} needs the Allocation's AMIS Number.` });
    }
  }

  return issues;
}
