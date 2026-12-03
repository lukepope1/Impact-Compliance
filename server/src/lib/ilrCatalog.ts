/**
 * The Institution Level Report (ILR) question catalog.
 *
 * Transcribed by hand from the CDFI Fund's "Allocatee Institution Level Report Guidance for
 * AMIS" (February 2022). Every question carries its number and page in that document (`ref`),
 * so a reviewer can check it against the source. Where the guidance says "select from the
 * picklist" without listing the options, the catalog says so in `note` and assumes Yes/No only
 * when the question itself is a yes/no question.
 *
 * Not included, because AMIS fills them in itself: the organization profile block, Q.2–Q.3
 * (contact details from the Q.1 picklist), Q.11 and Q.15 (calculated; Q.11 is computed here
 * too), Q.13 (auto-populated from TLR loans) and Table A's "Total $ Paid" (summed from Table B).
 *
 * The ILR is keyed into AMIS by hand — AMIS has no ILR upload. The platform prepares and checks
 * the answers and exports a worksheet to key from.
 */

export const DONT_KNOW = "dont_know";
export const NOT_APPLICABLE = "na";

export type IlrFieldType = "yesno" | "pick" | "multi" | "currency" | "number" | "percent" | "text" | "longtext" | "date";

export interface IlrField {
  key: string;
  ref: string;
  label: string;
  type: IlrFieldType;
  options?: string[];
  /** Extra answers AMIS accepts in place of a value. */
  allowDontKnow?: boolean;
  allowNa?: boolean;
  /** Only asked (and then required) when another answer matches. `includes` for multi answers. */
  when?: { key: string; equals?: string; includes?: string };
  optional?: boolean;
  maxLength?: number;
  help?: string;
  note?: string;
  /** Describes the organization rather than the year, so it may be carried from last year's ILR. */
  carry?: boolean;
}

export interface IlrTable {
  key: string;
  ref: string;
  label: string;
  kind: "table";
  columns: IlrField[];
  when?: { key: string; equals: string };
  help?: string;
  /** Columns carried from last year's rows; the rest (amounts, terms) are left blank. */
  carryColumns?: string[];
}

export type IlrItem = (IlrField & { kind?: "field" }) | IlrTable;

export interface IlrSection {
  key: string;
  title: string;
  page: number;
  items: IlrItem[];
}

export const SOURCE_DOCUMENT = "CDFI Fund, Allocatee Institution Level Report Guidance for AMIS (February 2022)";

const YES_NO = ["Yes", "No"];
const YES_NO_NA = ["Yes", "No", "Not Applicable"];

const CAPITAL_SOURCES = [
  "Bank or other Regulated Financial Institution",
  "CDFI Intermediary",
  "Corporation-Real Estate Developer or Investment Company",
  "Corporation-Utility company",
  "Corporation-Other",
  "Government-Federal - CDFI Fund",
  "Government-Federal - Other Sources",
  "Government - State or Local",
  "Government Sponsored Entity (GSE)",
  "Individuals",
  "Internal Funds",
  "Non Depository Financial Institution - Insurance company",
  "Non Depository Financial Institution - Investment bank",
  "Non Depository Financial Institution - Pension Fund",
  "Non Depository Financial Institution - Venture fund",
  "Philanthropic Organization - Foundation",
  "Philanthropic Organization - Other",
  "Religious Institution",
  "Other",
];

export const CAPITAL_TYPES = [
  "Deposits",
  "Debt-Secondary Capital (Credit Union Only)",
  "Debt-EQ2",
  "Debt-Other",
  "Equity-Non-QEI",
  "Net Assets-Grants",
  "Net Assets-Other OR Retained Earnings",
];

const SOFTWARE = [
  "CDeSolution",
  "Customized Database Created with Access",
  "Customized Database Created with Another Program",
  "DownHome Loan Manager",
  "Excel",
  "Fed Comp",
  "Grants Management System",
  "IMPLAN",
  "LoanBase",
  "Loan Ledger",
  "Manual or Paper Based System Only",
  "Portfol Software",
  "Nortridge",
  "Notesmith",
  "Nstep",
  "TEA (The Exceptional Assistant)",
  "Trakker - Loan Servicing Software",
  "Other",
];

const ASSUMED_YES_NO = "The guidance says to pick from a list without listing it; Yes/No assumed from the question.";

export const ILR_SECTIONS: IlrSection[] = [
  {
    key: "org",
    title: "Section I. Organization Information",
    page: 9,
    items: [
      { key: "q1_responsible", carry: true, ref: "Q.1", label: "Name of person responsible for completing the ILR", type: "text", help: "Picked from the organization's AMIS contacts; AMIS fills in their phone and email (Q.2–Q.3)." },
      { key: "q4_faith_based", carry: true, ref: "Q.4", label: "Is the Organization (or any Sub-Allocatee) a faith-based organization?", type: "yesno", options: YES_NO, note: ASSUMED_YES_NO },
      { key: "q5_religious_qlici", ref: "Q.5", label: "Did any QLICIs made during the reporting period finance or provide services to religious institutions or faith-based organizations?", type: "yesno", options: YES_NO, help: "Covers the Allocatee, Sub-Allocatees and CDE investees.", note: ASSUMED_YES_NO },
      {
        key: "q6_other_credits",
        carry: true,
        ref: "Q.6",
        label: "Other tax credit programs used, or intended, with the NMTC strategy",
        type: "multi",
        optional: true,
        options: ["Historic Tax Credit", "Empowerment Zone, Enterprise Community, or Renewal Community Tax Credits", "Other Federal Tax Credit Program", "State Tax Credit Program", "Local Tax Credit Program"],
        help: "Tick all that apply; leave empty if none.",
      },
      { key: "q6_federal_name", carry: true, ref: "Q.6", label: "Name of the other federal tax credit program", type: "text", when: { key: "q6_other_credits", includes: "Other Federal Tax Credit Program" } },
      { key: "q6_state_name", carry: true, ref: "Q.6", label: "Name of the state tax credit program", type: "text", when: { key: "q6_other_credits", includes: "State Tax Credit Program" } },
      {
        key: "q7_geographies",
        ref: "Q.7",
        label: "Geographic areas financed with QEI proceeds during the reporting period",
        type: "multi",
        optional: true,
        options: ["Appalachia", "Colonias", "Hot Zones", "Lower Mississippi Delta", "Native American Areas", "Rural Areas", "Major Urban Area", "Minor Urban Area"],
      },
      { key: "q8_fte_lending", ref: "Q.8", label: "FTEs dedicated to lending/investing (at period end)", type: "number", help: "One FTE is 35+ hours a week; combine part-time staff. Include the Parent, Sub-Allocatees and ongoing contractors; exclude temporary staff and outside professional services." },
      { key: "q9_fte_fcos", ref: "Q.9", label: "FTEs dedicated to Financial Counseling and Other Services (FCOS)", type: "number" },
      { key: "q10_fte_admin", ref: "Q.10", label: "FTEs dedicated to administration and other activities", type: "number" },
      { key: "q12_fte_contractors", ref: "Q.12", label: "Consultant/contractor FTEs included in total FTEs", type: "number", help: "Total FTEs (Q.11) is calculated from Q.8–Q.10." },
    ],
  },
  {
    key: "financial",
    title: "Section II. Financial Position",
    page: 12,
    items: [
      {
        key: "q14_non_qei_capital",
        carryColumns: ["source", "type"],
        ref: "Q.14",
        label: "Non-QEI Investment Capital",
        kind: "table",
        help: "One row per capital source with the same rate and term. Balance-sheet capital only; excludes NMTC leverage-model investments and debt. Q.13 (QEI capital) is filled in by AMIS from the TLR.",
        columns: [
          { key: "source", ref: "Q.14", label: "Source of capital", type: "pick", options: CAPITAL_SOURCES },
          { key: "type", ref: "Q.14", label: "Type of capital", type: "pick", options: CAPITAL_TYPES },
          { key: "amount", ref: "Q.14", label: "Amount at period end", type: "currency" },
          { key: "rate", ref: "Q.14", label: "Interest rate (%)", type: "percent", allowNa: true, help: "Required for debt other than EQ2; optional for deposits; not applicable otherwise." },
          { key: "termMonths", ref: "Q.14", label: "Remaining term (months)", type: "number", allowNa: true },
        ],
      },
      { key: "q16_off_balance", ref: "Q.16", label: "Off-balance-sheet resources committed for NMTC-related lending/investing", type: "currency", help: "Grants, equity, debt and undrawn lines expected for lending; excludes verbal or conditional commitments." },
      { key: "q17_leveraged", ref: "Q.17", label: "Additional funds attracted because of QEIs during the period", type: "currency", help: "On-balance-sheet funds only." },
      { key: "q18_committed", ref: "Q.18", label: "Total financing committed for QLICIs (except FCOS), not yet disbursed, at period end", type: "currency", allowDontKnow: true, allowNa: true },
      {
        key: "q19_contributions",
        ref: "Q.19",
        label: "Non-QEI Contributions (available for NMTC operating expenses)",
        kind: "table",
        columns: [
          { key: "contributor", ref: "Q.19", label: "Type of contributor", type: "pick", options: CAPITAL_SOURCES.filter((s) => s !== "Internal Funds") },
          { key: "amount", ref: "Q.19", label: "Amount", type: "currency" },
        ],
      },
    ],
  },
  {
    key: "purchases",
    title: "Section III. Loan Purchases",
    page: 16,
    items: [
      {
        key: "q20_purchases",
        ref: "Q.20 Table A",
        label: "Loan purchases",
        kind: "table",
        help: "One row per loan purchase event. Exclude advance commitment loan purchases (report those as QALICBs in the TLR).",
        columns: [
          { key: "purchaseDate", ref: "Q.20", label: "Purchase date", type: "date" },
          { key: "seller", ref: "Q.20", label: "Seller CDE certification control number", type: "text" },
          { key: "loanCount", ref: "Q.20", label: "Total # loans", type: "number" },
          { key: "presaleBookValue", ref: "Q.20", label: "Presale book value", type: "currency" },
        ],
      },
      {
        key: "q20_sources",
        ref: "Q.20 Table B",
        label: "Loan purchase sources of funds",
        kind: "table",
        help: "At least one row for every purchase in Table A. Total $ paid for each purchase is the sum of its rows.",
        columns: [
          { key: "purchase", ref: "Q.20", label: "Purchase (row # in Table A)", type: "number" },
          { key: "qei", ref: "Q.20", label: "Source of funds (QEI, or None)", type: "text" },
          { key: "amount", ref: "Q.20", label: "Actual $ used", type: "currency" },
        ],
      },
      { key: "q21_re_amount", ref: "Q.21", label: "Real estate business loans purchased — amount paid", type: "currency", when: { key: "q20_purchases", equals: "__rows" } },
      { key: "q21_re_count", ref: "Q.21", label: "Real estate business loans purchased — number", type: "number", when: { key: "q20_purchases", equals: "__rows" } },
      { key: "q21_nre_amount", ref: "Q.21", label: "Non-real estate business loans purchased — amount paid", type: "currency", when: { key: "q20_purchases", equals: "__rows" } },
      { key: "q21_nre_count", ref: "Q.21", label: "Non-real estate business loans purchased — number", type: "number", when: { key: "q20_purchases", equals: "__rows" } },
      { key: "q21_other_amount", ref: "Q.21", label: "Other/unknown loans purchased — amount paid", type: "currency", when: { key: "q20_purchases", equals: "__rows" } },
      { key: "q21_other_count", ref: "Q.21", label: "Other/unknown loans purchased — number", type: "number", when: { key: "q20_purchases", equals: "__rows" } },
      { key: "q22_reinvest_required", ref: "Q.22", label: "Did you require each selling CDE to reinvest at least the Allocation Agreement percentage of sale proceeds in QLICIs?", type: "yesno", options: YES_NO_NA },
    ],
  },
  {
    key: "fcos",
    title: "Section IV. Financial Counseling and Other Services (FCOS)",
    page: 19,
    items: [
      {
        key: "q23_fcos_qeis",
        ref: "Q.23",
        label: "QEIs used for FCOS",
        kind: "table",
        columns: [
          { key: "qei", ref: "Q.23", label: "QEI", type: "text" },
          { key: "setAside", ref: "Q.23", label: "Amount set aside for FCOS", type: "currency" },
          { key: "used", ref: "Q.23", label: "Amount used during the period", type: "currency" },
        ],
      },
      { key: "q24_clients", ref: "Q.24", label: "QEI-funded group training — clients", type: "number", allowDontKnow: true },
      { key: "q24_hours", ref: "Q.24", label: "QEI-funded group training — hours", type: "number", allowDontKnow: true },
      { key: "q25_clients", ref: "Q.25", label: "QEI-funded one-on-one technical assistance — clients", type: "number", allowDontKnow: true },
      { key: "q25_hours", ref: "Q.25", label: "QEI-funded one-on-one technical assistance — hours", type: "number", allowDontKnow: true },
      { key: "q26_non_qei_fcos", ref: "Q.26", label: "Non-QEI dollars used for FCOS", type: "currency", allowDontKnow: true },
      { key: "q27_clients", ref: "Q.27", label: "Non-QEI group training — clients", type: "number", allowDontKnow: true },
      { key: "q27_hours", ref: "Q.27", label: "Non-QEI group training — hours", type: "number", allowDontKnow: true },
      { key: "q28_clients", ref: "Q.28", label: "Non-QEI one-on-one technical assistance — clients", type: "number", allowDontKnow: true },
      { key: "q28_hours", ref: "Q.28", label: "Non-QEI one-on-one technical assistance — hours", type: "number", allowDontKnow: true },
    ],
  },
  {
    key: "rates",
    title: "Sections V–IX. Rates, impacts, compliance, systems, credit reporting",
    page: 20,
    items: [
      { key: "q29_comparables", carry: true, ref: "Q.29", label: "Comparables used to determine better rates & terms", type: "multi", options: ["CDE's Non-NMTC transaction", "CDE's Parent/Affiliate", "Banks", "Other"] },
      { key: "q30_comparables_comments", carry: true, ref: "Q.30", label: "Comments on comparables", type: "longtext", optional: true },
      { key: "q31_other_cdes", ref: "Q.31", label: "Lending/investing with other CDEs", type: "longtext", optional: true },
      { key: "q32_cdfis", ref: "Q.32", label: "Lending/investing with certified CDFIs", type: "longtext", optional: true },
      { key: "q33_creditor_compliance", carry: true, ref: "Q.33", label: "At fiscal year end, were the CDE and its subsidiaries in full compliance with all creditor loan and investment agreements?", type: "yesno", options: YES_NO, note: ASSUMED_YES_NO },
      { key: "q34_portfolio_software", carry: true, ref: "Q.34", label: "Loan portfolio software", type: "pick", options: SOFTWARE },
      { key: "q35_borrower_software", carry: true, ref: "Q.35", label: "Borrower characteristics software", type: "pick", options: SOFTWARE },
      { key: "q36_impact_software", carry: true, ref: "Q.36", label: "Community development impact software", type: "pick", options: SOFTWARE },
      { key: "q36_other", carry: true, ref: "Q.36", label: "Name of other impact software", type: "text", when: { key: "q36_impact_software", equals: "Other" } },
      { key: "q37_credit_scores", carry: true, ref: "Q.37", label: "Does the organization collect credit scores?", type: "yesno", options: YES_NO, note: ASSUMED_YES_NO },
      { key: "q38_agencies", carry: true, ref: "Q.38", label: "Credit reporting agencies used", type: "multi", options: ["Equifax", "Experian", "TransUnion"], when: { key: "q37_credit_scores", equals: "Yes" } },
      { key: "success_story", ref: "Section X", label: "Your organization's success story", type: "longtext", optional: true, maxLength: 2000 },
    ],
  },
  {
    key: "irs",
    title: "Section XI. IRS Compliance Questions",
    page: 22,
    items: [
      { key: "irs1_investor_notified", ref: "IRS 1", label: "For each QEI received in the fiscal year, did you notify the investor that it qualifies for the NMTC?", type: "yesno", options: YES_NO },
      { key: "irs2_exceeded", ref: "IRS 2", label: "At any time in the fiscal year did total QEIs received exceed the allocation awarded?", type: "yesno", options: YES_NO },
      { key: "irs2a_excess", ref: "IRS 2a", label: "Amount of QEIs received above the allocation", type: "currency", when: { key: "irs2_exceeded", equals: "Yes" } },
      { key: "irs3_recapture", ref: "IRS 3", label: "Was there an uncorrected recapture event (26 CFR 1.45D-1T(e)(2)) during the fiscal year?", type: "yesno", options: YES_NO },
      {
        key: "irs3a_recaptures",
        ref: "IRS 3a",
        label: "QEIs subject to recapture",
        kind: "table",
        when: { key: "irs3_recapture", equals: "Yes" },
        columns: [
          { key: "qei", ref: "IRS 3a", label: "QEI", type: "text" },
          { key: "date", ref: "IRS 3a", label: "Date recapture was triggered", type: "date" },
          { key: "reason", ref: "IRS 3a", label: "Reason", type: "pick", options: ["Cease to be a CDE", "Failed Substantially All", "Redeemed QEI", "More than one reason"] },
          { key: "amount", ref: "IRS 3a", label: "Amount subject to recapture", type: "currency" },
          { key: "informed", ref: "IRS 3a", label: "Investors informed?", type: "yesno", options: YES_NO },
        ],
      },
      { key: "irs4_twelve_months", ref: "IRS 4", label: "Was each QLICI made in the fiscal year made within 12 months of receiving the QEI (including allowable corrections)?", type: "yesno", options: YES_NO_NA, help: "If Not Applicable, explain in IRS 11." },
      { key: "irs4a_late_amount", ref: "IRS 4a", label: "Aggregate QLICIs not made within the required time", type: "currency", when: { key: "irs4_twelve_months", equals: "No" } },
      { key: "irs5_repayments", ref: "IRS 5", label: "Were QLICI principal repayments left un-reinvested so that the organization failed substantially-all?", type: "yesno", options: YES_NO_NA },
      { key: "irs5a_amount", ref: "IRS 5a", label: "Aggregate repayments not reinvested in time", type: "currency", when: { key: "irs5_repayments", equals: "Yes" } },
      { key: "irs6_qalicb", ref: "IRS 6", label: "Did each business receiving a QLICI in the fiscal year qualify as a QALICB at the initial investment?", type: "yesno", options: YES_NO_NA },
      { key: "irs6a_explain", ref: "IRS 6a", label: "Describe", type: "longtext", when: { key: "irs6_qalicb", equals: "No" } },
      { key: "irs7a_certified", ref: "IRS 7a", label: "If you invested in or lent to other CDEs: were they certified CDEs?", type: "yesno", options: YES_NO_NA },
      { key: "irs7b_eligible", ref: "IRS 7b", label: "If you invested in or lent to other CDEs: did they invest the funds in eligible QALICBs?", type: "yesno", options: YES_NO_NA },
      { key: "irs8_purchase_criteria", ref: "IRS 8", label: "Did loans purchased from other CDEs meet the loan-purchase criteria (26 CFR 1.45D-1T(d)(1)(ii))?", type: "yesno", options: YES_NO_NA },
      { key: "irs9_reserves", ref: "IRS 9", label: "Did you establish reserves under 26 CFR 1.45D-1T(d)(3)?", type: "yesno", options: YES_NO },
      { key: "irs9a_amount", ref: "IRS 9a", label: "Aggregate reserves established", type: "currency", when: { key: "irs9_reserves", equals: "Yes" } },
      {
        key: "irs10_methodology",
        carryColumns: ["cde", "method"],
        ref: "IRS 10",
        label: "Substantially-all methodology, per active CDE",
        kind: "table",
        help: "AMIS lists every active CDE; pick the method used for each.",
        columns: [
          { key: "cde", ref: "IRS 10", label: "CDE", type: "text" },
          { key: "method", ref: "IRS 10", label: "Methodology", type: "pick", options: ["Direct Tracing", "Safe Harbor", "Non-Applicable"] },
        ],
      },
      { key: "irs11_narrative", ref: "IRS 11", label: "Further information on IRS questions 1–10", type: "longtext", optional: true },
    ],
  },
  {
    key: "admin",
    title: "Section XII. Survey Administration",
    page: 26,
    items: [
      { key: "release_ilr", carry: true, ref: "XII a", label: "May the CDFI Fund release your identity with ILR data?", type: "yesno", options: YES_NO_NA },
      { key: "release_tlr", carry: true, ref: "XII b", label: "May the CDFI Fund release your identity with TLR data?", type: "pick", options: ["Yes", "No", "TLR Incomplete", "Not Applicable"] },
      { key: "hours_ilr", ref: "XII", label: "Hours to complete the ILR", type: "number", allowDontKnow: true },
      { key: "hours_tlr", ref: "XII", label: "Hours to complete the TLR", type: "number", allowDontKnow: true },
    ],
  },
];

export const ALL_ITEMS: IlrItem[] = ILR_SECTIONS.flatMap((s) => s.items);
export const isTable = (i: IlrItem): i is IlrTable => (i as IlrTable).kind === "table";

export type IlrAnswers = Record<string, unknown>;
type Row = Record<string, unknown>;

export interface IlrIssue {
  key: string;
  ref: string;
  level: "error" | "warning";
  message: string;
}

const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)) ? Number(v) : null);
const rows = (a: IlrAnswers, key: string): Row[] => (Array.isArray(a[key]) ? (a[key] as Row[]) : []);

/** Whether a conditional item is asked, given the other answers. */
export function isAsked(item: { when?: IlrField["when"] }, a: IlrAnswers): boolean {
  if (!item.when) return true;
  const v = a[item.when.key];
  if (item.when.equals === "__rows") return Array.isArray(v) && v.length > 0;
  if (item.when.includes) return Array.isArray(v) && v.includes(item.when.includes);
  return v === item.when.equals;
}

function checkValue(f: IlrField, v: unknown, where: string): string | null {
  if (empty(v)) return f.optional ? null : `${where} is required.`;
  if (f.allowDontKnow && v === DONT_KNOW) return null;
  if (f.allowNa && v === NOT_APPLICABLE) return null;
  switch (f.type) {
    case "currency":
    case "number":
    case "percent": {
      const n = num(v);
      if (n === null) return `${where} must be a number.`;
      if (n < 0) return `${where} can't be negative.`;
      return null;
    }
    case "yesno":
    case "pick":
      return f.options && !f.options.includes(String(v)) ? `${where}: "${v}" isn't one of the options.` : null;
    case "multi":
      return Array.isArray(v) && f.options && v.some((x) => !f.options!.includes(String(x))) ? `${where} has an option that isn't on the list.` : null;
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? null : `${where} must be a date.`;
    default:
      return f.maxLength && String(v).length > f.maxLength ? `${where} is limited to ${f.maxLength.toLocaleString()} characters (now ${String(v).length.toLocaleString()}).` : null;
  }
}

/** Every rule the guidance states, applied to a set of answers. */
export function validateIlr(a: IlrAnswers): IlrIssue[] {
  const issues: IlrIssue[] = [];
  const add = (key: string, ref: string, message: string, level: "error" | "warning" = "error") => issues.push({ key, ref, level, message });

  for (const item of ALL_ITEMS) {
    if (!isAsked(item, a)) continue;
    if (isTable(item)) {
      rows(a, item.key).forEach((row, i) => {
        for (const c of item.columns) {
          // Interest rate and term: required for debt other than EQ2 (p.14).
          if (item.key === "q14_non_qei_capital" && (c.key === "rate" || c.key === "termMonths")) {
            const type = String(row.type ?? "");
            const needed = type.startsWith("Debt") && type !== "Debt-EQ2";
            if (!needed) continue;
          }
          const msg = checkValue(c, row[c.key], `${item.label}, row ${i + 1}: ${c.label}`);
          if (msg) add(item.key, item.ref, msg);
        }
      });
      continue;
    }
    const msg = checkValue(item, a[item.key], `${item.ref} ${item.label}`);
    if (msg) add(item.key, item.ref, msg);
  }

  // Q.12 is part of Q.11 (p.11).
  const total = totalFtes(a);
  const contractors = num(a.q12_fte_contractors);
  if (total !== null && contractors !== null && contractors > total) {
    add("q12_fte_contractors", "Q.12", `Contractor FTEs (${contractors}) can't exceed total FTEs (${total}).`);
  }

  // Table B: a row for every Table A purchase, pointing at a real purchase (p.17).
  const purchases = rows(a, "q20_purchases");
  const sources = rows(a, "q20_sources");
  purchases.forEach((_, i) => {
    if (!sources.some((s) => num(s.purchase) === i + 1)) add("q20_sources", "Q.20", `Purchase ${i + 1} has no source-of-funds row in Table B.`);
  });
  sources.forEach((s, i) => {
    const p = num(s.purchase);
    if (p !== null && (p < 1 || p > purchases.length || !Number.isInteger(p))) add("q20_sources", "Q.20", `Table B row ${i + 1} points at purchase ${p}, which isn't in Table A.`);
  });

  // Q.21 sector amounts must add up to the Q.20 total paid (p.18).
  if (purchases.length) {
    const paid = sources.reduce((s, r) => s + (num(r.amount) ?? 0), 0);
    const sectors = ["q21_re_amount", "q21_nre_amount", "q21_other_amount"].reduce((s, k) => s + (num(a[k]) ?? 0), 0);
    if (Math.abs(paid - sectors) > 0.5) add("q21_re_amount", "Q.21", `Sector amounts total ${usd(sectors)} but Table B totals ${usd(paid)}; they must match.`);
    const loans = purchases.reduce((s, r) => s + (num(r.loanCount) ?? 0), 0);
    const counts = ["q21_re_count", "q21_nre_count", "q21_other_count"].reduce((s, k) => s + (num(a[k]) ?? 0), 0);
    if (loans !== counts) add("q21_re_count", "Q.21", `Sector loan counts total ${counts} but Table A lists ${loans} loans.`, "warning");
  }

  // Q.23: used can't exceed set aside (p.19).
  rows(a, "q23_fcos_qeis").forEach((r, i) => {
    const set = num(r.setAside);
    const used = num(r.used);
    if (set !== null && used !== null && used > set) add("q23_fcos_qeis", "Q.23", `QEIs used for FCOS, row ${i + 1}: amount used exceeds the amount set aside.`);
  });

  // IRS 3a needs at least one row when IRS 3 is Yes; IRS 4 = N/A needs an IRS 11 explanation (p.23–24).
  if (a.irs3_recapture === "Yes" && rows(a, "irs3a_recaptures").length === 0) add("irs3a_recaptures", "IRS 3a", "Add a row for each QEI subject to recapture.");
  if (a.irs4_twelve_months === "Not Applicable" && empty(a.irs11_narrative)) add("irs11_narrative", "IRS 4b", "IRS 4 is Not Applicable, so explain why in IRS 11.");
  if (rows(a, "irs10_methodology").length === 0) add("irs10_methodology", "IRS 10", "Add a methodology row for each active CDE.");

  return issues;
}

export function totalFtes(a: IlrAnswers): number | null {
  const parts = [a.q8_fte_lending, a.q9_fte_fcos, a.q10_fte_admin].map(num);
  return parts.every((p) => p !== null) ? Math.round(parts.reduce((s, p) => s + p!, 0) * 100) / 100 : null;
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Answers are only kept for catalog keys, so stray input can't accumulate in the record. */
export function cleanAnswers(input: Record<string, unknown>): IlrAnswers {
  const keys = new Set(ALL_ITEMS.map((i) => i.key));
  return Object.fromEntries(Object.entries(input).filter(([k]) => keys.has(k)));
}

/** Total question count and how many are answered, for progress. Conditional items count only when asked. */
export function progress(a: IlrAnswers) {
  const asked = ALL_ITEMS.filter((i) => isAsked(i, a) && !(!isTable(i) && i.optional));
  const answered = asked.filter((i) => !empty(a[i.key]));
  return { asked: asked.length, answered: answered.length };
}

/** Rows for the keying worksheet: one per question, then one sheet per table. */
export function worksheetRows(a: IlrAnswers) {
  const show = (f: IlrField, v: unknown) =>
    v === DONT_KNOW ? "Don't Know" : v === NOT_APPLICABLE ? "Not Applicable" : Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : (v as string | number);
  const answers: (string | number | null)[][] = [["Section", "Question", "Question text", "Answer"]];
  const tables: { name: string; rows: (string | number | null)[][] }[] = [];
  for (const s of ILR_SECTIONS) {
    for (const item of s.items) {
      if (!isAsked(item, a)) continue;
      if (isTable(item)) {
        const r = rows(a, item.key);
        answers.push([s.title, item.ref, item.label, r.length ? `See sheet "${item.ref}" (${r.length} ${r.length === 1 ? "row" : "rows"})` : "No rows"]);
        if (r.length) tables.push({ name: item.ref, rows: [["#", ...item.columns.map((c) => c.label)], ...r.map((row, i) => [i + 1, ...item.columns.map((c) => show(c, row[c.key]))])] });
        continue;
      }
      answers.push([s.title, item.ref, item.label, show(item, a[item.key])]);
      if (item.key === "q10_fte_admin") answers.push([s.title, "Q.11", "Total FTEs (AMIS calculates)", totalFtes(a)]);
    }
  }
  return { answers, tables };
}

/**
 * What last year's answers would add to this year's: only items marked `carry` (or a table's
 * `carryColumns`), and only where this year's answer is still empty — nothing typed this year
 * is ever overwritten. Conditional items carry only if they'd be asked once the rest is applied.
 */
export function carryForward(prior: IlrAnswers, current: IlrAnswers): { answers: IlrAnswers; keys: string[] } {
  const next: IlrAnswers = { ...current };
  const keys: string[] = [];
  for (const item of ALL_ITEMS) {
    if (!empty(current[item.key])) continue;
    if (isTable(item)) {
      if (!item.carryColumns) continue;
      const priorRows = rows(prior, item.key)
        .map((r) => Object.fromEntries(item.carryColumns!.filter((c) => !empty(r[c])).map((c) => [c, r[c]])))
        .filter((r) => Object.keys(r).length > 0);
      if (priorRows.length) {
        next[item.key] = priorRows;
        keys.push(item.key);
      }
    } else if (item.carry && !empty(prior[item.key])) {
      next[item.key] = prior[item.key];
      keys.push(item.key);
    }
  }
  // Drop follow-ups whose condition the carried answers don't meet (e.g. Q.36 "Other" name).
  const asked = keys.filter((k) => isAsked(ALL_ITEMS.find((i) => i.key === k)!, next));
  for (const k of keys) if (!asked.includes(k)) delete next[k];
  return { answers: next, keys: asked };
}
