import { prisma } from "./prisma";
import { guidanceFor } from "./tlrGuidanceRules";

/**
 * TLR values the QALICB has already given in its Community Benefits Report (CBR) for the
 * same calendar year, offered to the CDE in the TLR editor so it reviews them rather than
 * retyping them.
 *
 * Only fields whose TLR definition the CBR figure actually meets are mapped (TLR guidance,
 * May 2026, updated June 2026). The CBR is Impact's own format, not a CDFI Fund one, so
 * anything that doesn't match exactly is left out rather than approximated:
 *
 * - Annual Gross Revenue (Loan/Investment), Column AE, is at origination. The CBR gives
 *   the year's revenue, which is Column AF, so only AF is offered.
 * - Actual FTE Jobs – Tenant Businesses: the CBR records tenants' employee headcounts, not
 *   FTEs, so it isn't offered.
 * - People served: CBR services can count the same person twice, so it's only offered when
 *   the CBR lists exactly one service. Otherwise the per-service figures are shown as a
 *   reference only.
 * - The CBR job form doesn't record an employer, so every CBR job is the QALICB's own.
 *
 * Suggestions never write anything. The CDE applies them in the editor and saves, and a
 * value saved that way is marked as from the CBR only while it still equals the CBR figure.
 */
export interface CbrSuggestion {
  fieldCode: string;
  value: number | null;
  /** False: shown for reference, can't be applied (see `note`). */
  fillable: boolean;
  /** Where the figure came from, for the CDE to check. */
  basis: string;
  note: string | null;
  page: number | null;
}

export interface CbrPrefill {
  cbrPeriodId: string;
  calendarYear: number;
  status: string;
  suggestions: CbrSuggestion[];
}

const n = (d: unknown) => (d === null || d === undefined ? null : Number(d));
const round = (x: number) => Math.round(x * 100) / 100;

export async function cbrPrefill(dealId: string, year: number): Promise<CbrPrefill | null> {
  const period = await prisma.cbrReportingPeriod.findFirst({
    where: { dealId, calendarYear: year },
    include: { projectProfile: true, jobRecords: true, serviceOutcomes: true },
  });
  if (!period) return null;
  const out: CbrSuggestion[] = [];
  const add = (fieldCode: string, value: number | null, basis: string, fillable = true, note: string | null = null) => {
    if (value === null) return;
    out.push({ fieldCode, value: round(value), fillable, basis, note, page: guidanceFor(fieldCode)?.page ?? null });
  };

  const p = period.projectProfile;
  add("tlr_project.annual_gross_revenue_reporting_period", n(p?.annualGrossRevenue), `CBR ${year} project profile: annual gross revenue`);
  add("tlr_project.estimated_annual_net_operating_income", n(p?.annualNetOperatingIncome), `CBR ${year} project profile: annual net operating income`);

  const jobs = period.jobRecords.filter((j) => !j.employerPartyId);
  const fte = (statuses: string[]) => {
    const rows = jobs.filter((j) => statuses.includes(j.jobStatus ?? ""));
    return rows.length ? rows.reduce((s, j) => s + Number(j.fteCount), 0) : null;
  };
  const permanent = fte(["created", "retained"]);
  add("tlr_project.actual_jobs_created_financed", permanent, `CBR ${year} jobs: FTEs of the QALICB's created and retained positions`, true,
    "AMIS won't let Actual Jobs change once entered. Confirm it's the cumulative figure due to this financing before saving.");
  add("tlr_project.actual_jobs_created_construction", fte(["construction"]), `CBR ${year} jobs: FTEs of construction positions`, true,
    "AMIS won't let Actual Jobs change once entered. Confirm it's the cumulative figure before saving.");

  const served = period.serviceOutcomes.filter((s) => s.peopleServedCurrent !== null);
  if (served.length === 1) {
    add("tlr_project.num_served_community_goods_or_services", n(served[0].peopleServedCurrent), `CBR ${year} services: people served by ${served[0].serviceName}`, true,
      "Only count community goods or services (e.g. health care, food pantries, education), not commercial ones.");
  } else if (served.length > 1) {
    const list = served.map((s) => `${s.serviceName} ${Number(s.peopleServedCurrent).toLocaleString("en-US")}`).join("; ");
    out.push({
      fieldCode: "tlr_project.num_served_community_goods_or_services",
      value: null,
      fillable: false,
      basis: `CBR ${year} services: ${list}`,
      note: "Several services, and one person can use more than one, so these can't simply be added up. Enter the number of people served.",
      page: guidanceFor("tlr_project.num_served_community_goods_or_services")?.page ?? null,
    });
  }
  return { cbrPeriodId: period.id, calendarYear: year, status: period.status, suggestions: out };
}
