import type { CdeObligationKind } from "@prisma/client";

/**
 * Turns a CDE obligation rule into dated occurrences.
 *
 * Periods are aligned to the CDE's fiscal year end: an annual obligation's periods end on the
 * FYE, a semiannual one's on the FYE and six months before it, and so on. Each occurrence is
 * due a fixed number of days after its period ends. Nothing here is stored — occurrences are
 * recalculated from the rule, and only completions are kept.
 */

const DAY = 86_400_000;

function daysInMonth(year: number, month0: number) {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

/** The period end `n` months after an anchor, keeping month-end anchors at month end. */
function shiftPeriodEnd(anchorYear: number, anchorMonth0: number, anchorDay: number, monthsAhead: number) {
  const total = anchorMonth0 + monthsAhead;
  const year = anchorYear + Math.floor(total / 12);
  const month0 = ((total % 12) + 12) % 12;
  // A FYE on the 30th or 31st means "the last day of the month" for the shifted periods too.
  const anchorIsMonthEnd = anchorDay >= daysInMonth(anchorYear, anchorMonth0);
  const day = anchorIsMonthEnd ? daysInMonth(year, month0) : Math.min(anchorDay, daysInMonth(year, month0));
  return new Date(Date.UTC(year, month0, day));
}

export interface ObligationRule {
  frequencyMonths: number;
  dueOffsetDays: number;
  startDate: Date;
  endDate: Date | null;
}

export interface Occurrence {
  periodStart: Date;
  periodEnd: Date;
  dueDate: Date;
}

/** Every occurrence whose period ends on or after the rule's start and is due on or before `until`. */
export function occurrences(rule: ObligationRule, fyeMonth: number, fyeDay: number, until: Date): Occurrence[] {
  const freq = Math.max(1, Math.min(12, rule.frequencyMonths));
  const anchorYear = rule.startDate.getUTCFullYear() - 1;
  const out: Occurrence[] = [];
  // 600 periods is 50 years at monthly frequency: a guard, not a limit anyone will reach.
  for (let k = 0; k < 600; k++) {
    const periodEnd = shiftPeriodEnd(anchorYear, fyeMonth - 1, fyeDay, k * freq);
    const dueDate = new Date(periodEnd.getTime() + rule.dueOffsetDays * DAY);
    if (dueDate > until) break;
    if (rule.endDate && periodEnd > rule.endDate) break;
    if (periodEnd < rule.startDate) continue;
    // A period starts the day after the previous one ends.
    const previousEnd = shiftPeriodEnd(anchorYear, fyeMonth - 1, fyeDay, (k - 1) * freq);
    out.push({ periodStart: new Date(previousEnd.getTime() + DAY), periodEnd, dueDate });
  }
  return out;
}

export function frequencyLabel(months: number) {
  return ({ 12: "Annual", 6: "Semiannual", 3: "Quarterly", 1: "Monthly" } as Record<number, string>)[months] ?? `Every ${months} months`;
}

export function timingLabel(months: number, offsetDays: number) {
  const f = frequencyLabel(months).toLowerCase();
  if (offsetDays === 0) return `${frequencyLabel(months)}, within each period`;
  const anchor = months === 12 ? "fiscal year end" : months === 3 ? "quarter end" : "period end";
  return `${f.charAt(0).toUpperCase() + f.slice(1)}, ${offsetDays} days after ${anchor}`;
}

/**
 * Starting templates for the obligations the concept shows. They are added only when a user
 * asks for them. Each says where its timing comes from: the annual AMIS report's 180 days is
 * stated in the CDFI Fund's TLR guidance (May 2026, pp.8–9); the others are common practice,
 * not read from this CDE's own certification or agreements, and say "template — confirm".
 */
export const STANDARD_OBLIGATIONS: {
  kind: CdeObligationKind;
  title: string;
  frequencyMonths: number;
  dueOffsetDays: number;
  ownerLabel: string;
  basis: string;
  perAllocation?: boolean;
}[] = [
  {
    kind: "advisory_board",
    title: "Advisory board meeting (accountability)",
    frequencyMonths: 6,
    dueOffsetDays: 0,
    ownerLabel: "Executive director",
    basis: "CDE certification · accountability to low-income communities (template — confirm against CDE policy)",
  },
  {
    kind: "annual_amis_report",
    title: "Annual report to the CDFI Fund in AMIS (TLR, ILR, audit)",
    frequencyMonths: 12,
    dueOffsetDays: 180,
    ownerLabel: "Compliance officer",
    basis: "TLR guidance (May 2026) pp.8–9 · Final Certification due within 180 days after fiscal year end",
  },
  {
    kind: "financial_audit",
    title: "Audited financial statements",
    frequencyMonths: 12,
    dueOffsetDays: 120,
    ownerLabel: "CFO",
    basis: "Allocation Agreement · audit ahead of the annual report (template — confirm)",
  },
  {
    kind: "investor_reporting",
    title: "Investor reporting",
    frequencyMonths: 3,
    dueOffsetDays: 30,
    ownerLabel: "Asset management",
    basis: "Operating agreements · quarterly, 30 days after quarter end (template — confirm)",
    perAllocation: true,
  },
];
