/**
 * The QEI Closeout Report, from the CDFI Fund's "QEI Closeout Report Guidance" (February 2022).
 *
 * A closeout is required once a QEI reaches the end of its seven-year tax credit compliance
 * period, and it's filed after the TLR and ILR for that fiscal year (p.3). AMIS creates it for
 * FY2017 onward (p.4). For each QEI it asks:
 *   - QEI detail: Loan Loss Reserves and what happened to them (p.7);
 *   - per project: Business Description Expanded, 300 characters or less (p.8);
 *   - per transaction: questions that depend on the note's Loan Status and Purpose in the most
 *     recent TLR (pp.9–10).
 * The guidance gives no deadline beyond "after the TLR and ILR", so none is invented here.
 */

export const GUIDE = {
  title: "QEI Closeout Report Guidance (February 2022)",
  url: "https://www.cdfifund.gov/system/files/2022-03/QEI_Closeout_Report_CDFIFUND_Guidance_February_2022_C2L.pdf",
};

export const COMPLIANCE_YEARS = 7;

type Options = Record<string, string>;

// The PDF's bullet for the second option reads "Retained by the CDE or an affiliate Distributed
// to Investor": two dropdown choices run together, so they're listed separately here.
export const LLR_USAGE: Options = {
  retained_llr: "Retained as Loan Loss Reserves (for an active loan or additional loans)",
  retained_cde: "Retained by the CDE or an affiliate",
  distributed_investor: "Distributed to Investor",
  provided_borrower: "Provided to Borrower",
  other: "Other",
};
export const PERFORMANCE: Options = {
  performing: "Performing (payments made in full and on time)",
  non_performing: "Non-Performing (no payments for at least 90 days)",
};
export const REFINANCED_OR_SOLD: Options = {
  sold_affiliated: "Sold to Affiliated (with the CDE) Entity",
  sold_unaffiliated: "Sold to Non-Affiliated (with the CDE) Entity",
  refi_affiliated: "Refinanced by Affiliated (with the CDE) Entity",
  refi_unaffiliated: "Refinanced by Non-Affiliated (with the CDE) Entity",
};
export const REFINANCE_SOURCE: Options = {
  private: "Financing provided by private sector sources",
  philanthropic: "Financing provided by philanthropic or other non-governmental sources",
  state_local: "Financing provided by state or local government program",
  federal: "Financing provided by federal program",
  multiple: "Financing provided by multiple types of sources",
  other: "Other",
};
export const QALICB_STATUS_RE: Options = {
  placed_in_service: "Placed into service",
  not_placed_in_service: "Not placed into service",
};
export const QALICB_STATUS_BUSINESS: Options = {
  going_concern: "Continues as a going concern",
  no_longer_in_existence: "No longer in existence",
};
export const OPTIONS = { LLR_USAGE, PERFORMANCE, REFINANCED_OR_SOLD, REFINANCE_SOURCE, QALICB_STATUS_RE, QALICB_STATUS_BUSINESS };

export const LIMITS = { businessDescriptionExpanded: 300, refinanceSourceOther: 50 };

/** End of the seven-year compliance period: the seventh anniversary of the QEI. */
export function compliancePeriodEnd(qeiDate: Date) {
  const d = new Date(qeiDate);
  d.setUTCFullYear(d.getUTCFullYear() + COMPLIANCE_YEARS);
  return d;
}

/** The allocatee's fiscal year containing a date (named by the calendar year it ends in). */
export function fiscalYearOf(date: Date, fyeMonth: number, fyeDay: number) {
  const y = date.getUTCFullYear();
  const fyeThisYear = Date.UTC(y, fyeMonth - 1, fyeDay);
  return date.getTime() <= fyeThisYear ? y : y + 1;
}

/** Which loan-status group a TLR Loan Status code belongs to (p.9). */
export function statusGroup(loanStatus: string | null): "active" | "refi_sold" | "closed" | "charged_off" | null {
  const s = (loanStatus ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  if (s === "ACTIVE" || s === "ACTIVEEND") return "active";
  if (s === "REFIN" || s === "SOLD") return "refi_sold";
  if (s === "CLOSED") return "closed";
  // "Charged-Off or Restructured with Charge-Off": TLR codes CHARGEDOFF and RESTRUCT.
  if (s === "CHARGEDOFF" || s === "CHARGED" || s === "RESTRUCT") return "charged_off";
  return null;
}

/** Real estate purposes get "placed into service"; BUSINESS and MICRO "going concern" (p.10). */
export function purposeGroup(purpose: string | null): "real_estate" | "business" | null {
  const p = (purpose ?? "").toUpperCase();
  if (/^RE/.test(p)) return "real_estate";
  if (p === "BUSINESS" || p === "MICRO") return "business";
  return null;
}

export interface TransactionAnswers {
  performance: string | null;
  refinancedOrSold: string | null;
  refinanceSource: string | null;
  refinanceSourceOther: string | null;
  convertedToEquity: boolean | null;
  chargeOffReason: string | null;
  packageIntendedResidual: boolean | null;
  noteStructuredResidual: boolean | null;
  valueAcquiredByQalicb: number | null;
  qalicbStatus: string | null;
  qalicbStatusComments: string | null;
}

export interface Question {
  key: keyof TransactionAnswers;
  label: string;
  kind: "choice" | "boolean" | "text" | "amount";
  options?: Options;
  page: number;
  max?: number;
}

const blank = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/** The questions a transaction has to answer, given its TLR Loan Status and Purpose and its answers so far. */
export function questionsFor(loanStatus: string | null, purpose: string | null, a: Partial<TransactionAnswers>): Question[] {
  const q: Question[] = [];
  const group = statusGroup(loanStatus);
  if (group === "active") q.push({ key: "performance", label: "Is this a Performing or Non-Performing Loan?", kind: "choice", options: PERFORMANCE, page: 9 });
  if (group === "refi_sold") {
    q.push({ key: "refinancedOrSold", label: "Refinanced or Sold", kind: "choice", options: REFINANCED_OR_SOLD, page: 9 });
    if (a.refinancedOrSold === "refi_affiliated" || a.refinancedOrSold === "refi_unaffiliated") {
      q.push({ key: "refinanceSource", label: "Source of capital used for refinancing", kind: "choice", options: REFINANCE_SOURCE, page: 9 });
      if (a.refinanceSource === "other") q.push({ key: "refinanceSourceOther", label: "Other source of capital", kind: "text", page: 9, max: LIMITS.refinanceSourceOther });
    }
  }
  if (group === "closed") q.push({ key: "convertedToEquity", label: "Converted to Equity (No means paid in full)", kind: "boolean", page: 9 });
  if (group === "charged_off") q.push({ key: "chargeOffReason", label: "Reason for the QLICI Charge-Off or Restructuring", kind: "text", page: 10 });
  q.push(
    { key: "packageIntendedResidual", label: "Was the overall financing package to this QALICB intended to allow it to acquire all or part of the residual value of the tax credit equity?", kind: "boolean", page: 10 },
    { key: "noteStructuredResidual", label: "Was this financial note structured to allow the QALICB to acquire all or part of the residual value of the tax credit equity?", kind: "boolean", page: 10 },
    { key: "valueAcquiredByQalicb", label: "Value of the investment acquired by the QALICB at the end of the 7-year period (value received less put price and exit fees)", kind: "amount", page: 10 },
  );
  const pg = purposeGroup(purpose);
  if (pg) {
    q.push({ key: "qalicbStatus", label: "Status of QALICB at end of tax credit period or date of dissolution, termination, or write-off", kind: "choice", options: pg === "real_estate" ? QALICB_STATUS_RE : QALICB_STATUS_BUSINESS, page: 10 });
    if (a.qalicbStatus === "not_placed_in_service" || a.qalicbStatus === "no_longer_in_existence") {
      q.push({ key: "qalicbStatusComments", label: "Comments on QALICB status (legal name of the business(es) and their state)", kind: "text", page: 10 });
    }
  }
  return q;
}

export interface Problem {
  level: "error" | "warning";
  message: string;
}

/** What's missing or wrong on one transaction. */
export function transactionProblems(loanStatus: string | null, purpose: string | null, a: Partial<TransactionAnswers>, qeiAmount: number): Problem[] {
  const out: Problem[] = [];
  if (!statusGroup(loanStatus)) {
    out.push({ level: "error", message: loanStatus ? `Loan Status "${loanStatus}" in the TLR isn't one the closeout recognises.` : "No Loan Status in a TLR yet: the closeout's questions depend on it." });
  }
  if (!purposeGroup(purpose)) {
    out.push({ level: "warning", message: purpose ? `Purpose "${purpose}" has no QALICB status question in the guidance.` : "No Purpose in a TLR yet, so the QALICB status question can't be chosen." });
  }
  const qs = questionsFor(loanStatus, purpose, a);
  const missing = qs.filter((q) => blank(a[q.key]));
  if (missing.length) out.push({ level: "error", message: `Unanswered: ${missing.map((q) => q.label.split("?")[0].split(" (")[0]).join("; ")}.` });
  for (const q of qs) {
    const v = a[q.key];
    if (q.options && typeof v === "string" && v && !(v in q.options)) out.push({ level: "error", message: `${q.label}: "${v}" isn't one of the options.` });
    if (q.max && typeof v === "string" && v.length > q.max) out.push({ level: "error", message: `${q.label}: ${v.length} characters; up to ${q.max} (p.${q.page}).` });
  }
  if (typeof a.valueAcquiredByQalicb === "number" && a.valueAcquiredByQalicb > qeiAmount) {
    out.push({ level: "error", message: `Value acquired by the QALICB can't exceed the original QEI amount (p.10).` });
  }
  return out;
}

export interface QeiDetail {
  loanLossReserves: number | null;
  llrUsage: string | null;
  llrUsageOther: string | null;
}

export function qeiDetailProblems(d: QeiDetail, qeiAmount: number): Problem[] {
  const out: Problem[] = [];
  if (d.loanLossReserves === null) out.push({ level: "error", message: "Loan Loss Reserves not entered (enter 0 if none)." });
  else {
    if (d.loanLossReserves > 0 && !d.llrUsage) out.push({ level: "error", message: "Loan Loss Reserves Usage at Closeout not chosen." });
    if (d.llrUsage === "other" && blank(d.llrUsageOther)) out.push({ level: "error", message: "Usage is Other: the explanation is mandatory (p.7)." });
    if (d.loanLossReserves > qeiAmount * 0.05) out.push({ level: "warning", message: "Loan Loss Reserves exceed 5% of the QEI: AMIS shows a warning, so check the amount (p.7)." });
  }
  return out;
}

export function projectProblems(description: string | null): Problem[] {
  if (blank(description)) return [{ level: "error", message: "Business Description Expanded is required (p.8)." }];
  if (description!.length > LIMITS.businessDescriptionExpanded) return [{ level: "error", message: `Business Description Expanded is ${description!.length} characters; up to 300 (p.8).` }];
  return [];
}
