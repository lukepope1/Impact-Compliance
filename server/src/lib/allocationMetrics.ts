import type { CommitmentMetric } from "@prisma/client";

/**
 * Calculations behind the Allocations & QEIs screen. Kept as pure functions over loaded
 * records so the rules are in one place and can be tested without a database.
 *
 * Statutory figures used here:
 *   - Credit: 39% of the QEI over seven years — 5% on the QEI date and each of the next
 *     two anniversaries, then 6% on each of the following four.
 *   - Substantially all: at least 85% of QEI proceeds invested in QLICIs (the CDFI Fund's
 *     safe harbour), tested every six months.
 *   - Reinvestment: principal returned before the final year must be reinvested within 12
 *     months, or the substantially-all test can fail. Principal repaid in year 7 need not be.
 */

export const CREDIT_SCHEDULE = [5, 5, 5, 6, 6, 6, 6] as const;
export const SUBSTANTIALLY_ALL_THRESHOLD = 85;
export const COMPLIANCE_YEARS = 7;
const DAY = 86_400_000;

const addYears = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear() + n, d.getUTCMonth(), d.getUTCDate()));
const addMonths = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate()));

export interface CreditDate {
  year: number;
  date: Date;
  percent: number;
  amount: number;
  allowed: boolean;
}

/** The seven credit allowance dates for one QEI. */
export function creditSchedule(qeiDate: Date, qeiAmount: number, now = new Date()): CreditDate[] {
  return CREDIT_SCHEDULE.map((percent, i) => {
    const date = addYears(qeiDate, i);
    return { year: i + 1, date, percent, amount: (qeiAmount * percent) / 100, allowed: date <= now };
  });
}

/**
 * Where a sub-CDE sits in its seven years, counted from its QEI. Year n runs from the
 * (n-1)th anniversary to the nth, so the QEI date itself is the start of year 1.
 */
export function compliancePeriod(qeiDate: Date | null, now = new Date()) {
  if (!qeiDate) return { year: null as number | null, end: null as Date | null, complete: false };
  const end = addYears(qeiDate, COMPLIANCE_YEARS);
  if (now >= end) return { year: null, end, complete: true };
  let year = 1;
  while (year < COMPLIANCE_YEARS && addYears(qeiDate, year) <= now) year++;
  return { year, end, complete: false };
}

/** QLICIs held divided by QEI proceeds, as a percentage. */
export function substantiallyAllPercent(qliciAmount: number, qeiAmount: number) {
  if (!qeiAmount) return null;
  return Math.round((qliciAmount / qeiAmount) * 100_000) / 1_000;
}

/** The six-monthly test dates (30 June and 31 December) from the QEI up to a limit. */
export function testDates(qeiDate: Date, until: Date) {
  const dates: Date[] = [];
  let y = qeiDate.getUTCFullYear();
  for (; y <= until.getUTCFullYear() + 1; y++) {
    for (const [m, d] of [[5, 30], [11, 31]] as const) {
      const t = new Date(Date.UTC(y, m, d));
      if (t >= qeiDate && t <= until) dates.push(t);
    }
  }
  return dates;
}

/**
 * Which TLR flags count towards each commitment. A deal counts if any of its listed flags
 * is YES in its most recent filing. Defined here, rather than buried in a query, because
 * these definitions are a policy choice that should be easy to review against the
 * Allocation Agreement wording.
 */
export const COMMITMENT_DEFINITION: Record<CommitmentMetric, { label: string; fields: string[]; invert?: boolean }> = {
  areas_of_higher_distress: {
    label: "Areas of higher distress",
    fields: [
      "tlr_project.poverty_rates_greater_than_30",
      "tlr_project.median_income_60_70_area_median_income",
      "tlr_project.unemployment_rates_1_5x_national_average",
      "tlr_project.high_migration_rural_county",
      "tlr_project.other_areas_of_higher_distress",
    ],
  },
  non_metropolitan: { label: "Non-metropolitan counties", fields: ["tlr_project.non_metropolitan_census_tract"] },
  flexible_terms: {
    label: "Flexible or non-traditional terms",
    fields: ["tlr_project.more_flexible_borrower_credit_standards", "tlr_note.nontraditional_forms_of_collateral"],
  },
  // Counts deals whose Related Entity flag is NO.
  unrelated_qalicbs: { label: "Unrelated QALICBs", fields: ["tlr_project.related_entity"], invert: true },
};

export const ALL_METRIC_FIELDS = [...new Set(Object.values(COMMITMENT_DEFINITION).flatMap((d) => d.fields))];

export interface DealForCommitments {
  dealId: string;
  qliciDollars: number;
  /** Latest saved value of each TLR flag for the deal; undefined when never entered. */
  flags: Map<string, boolean | undefined>;
}

/**
 * Position against one commitment, QLICI-dollar weighted. Deals with none of the metric's
 * flags entered are counted as unknown rather than as "no": an unanswered question is not
 * the same as a negative answer, and folding it in would understate the position.
 */
export function commitmentPosition(metric: CommitmentMetric, deals: DealForCommitments[]) {
  const def = COMMITMENT_DEFINITION[metric];
  let qualifying = 0;
  let known = 0;
  let unknownDeals = 0;
  let qualifyingDeals = 0;
  for (const d of deals) {
    const values = def.fields.map((f) => d.flags.get(f)).filter((v): v is boolean => v !== undefined);
    if (values.length === 0) {
      unknownDeals++;
      continue;
    }
    known += d.qliciDollars;
    const meets = def.invert ? values.every((v) => v === false) : values.some((v) => v === true);
    if (meets) {
      qualifying += d.qliciDollars;
      qualifyingDeals++;
    }
  }
  const total = deals.reduce((s, d) => s + d.qliciDollars, 0);
  return {
    qualifyingDollars: qualifying,
    knownDollars: known,
    totalDollars: total,
    percent: total ? Math.round((qualifying / total) * 1000) / 10 : null,
    qualifyingDeals,
    unknownDeals,
  };
}

/** How much more qualifying QLICI money would reach the target, on the current base. */
export function shortfall(targetPercent: number, qualifying: number, total: number) {
  const needed = (targetPercent / 100) * total - qualifying;
  return needed > 0 ? needed : 0;
}

export interface ReinvestmentWindow {
  paymentDate: Date;
  principal: number;
  deadline: Date;
  daysLeft: number;
  exempt: boolean;
}

/** Principal repaid opens a 12-month window, unless it came back in the final year. */
export function reinvestmentWindow(paymentDate: Date, principal: number, qeiDate: Date | null, now = new Date()): ReinvestmentWindow {
  const deadline = addMonths(paymentDate, 12);
  const exempt = qeiDate ? paymentDate >= addYears(qeiDate, COMPLIANCE_YEARS - 1) : false;
  return { paymentDate, principal, deadline, daysLeft: Math.ceil((deadline.getTime() - now.getTime()) / DAY), exempt };
}
