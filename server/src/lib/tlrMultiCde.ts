import { prisma } from "./prisma";
import { key, type ValidationIssue } from "./tlrValidation";

/**
 * Multi-CDE checks and the cross-field TLR rules they share.
 *
 * Sources: the NMTC TLR Reporting Instructions for AMIS (May 2026), section 8 (pp.35–43) and
 * Part II; and the CDFI Fund's Multi-CDE Reporting Guidance (September 2024).
 *
 * A Multi-CDE Project is one project financed by several Allocatees. One Lead CDE creates the
 * Multi-CDE Project record in AMIS, which assigns its number; each participant then links its
 * TLR Project to that number and its TLR Address to a Multi-CDE Address. Once linked, AMIS
 * overwrites the TLR's key outcome fields with the Lead's project-wide figures (TLR guidance
 * p.42). So the platform checks the set-up it can see — a lead, the number, the address link —
 * and marks the key outcome fields on the form; it can't see the AMIS record itself.
 */

/** Fields AMIS copies from the Multi-CDE Project record into each linked TLR Project (TLR p.35; Multi-CDE guidance p.3). */
export const KEY_OUTCOME_FIELDS = new Set([
  "tlr_project.total_project_cost",
  "tlr_project.total_project_cost_public_sources",
  "tlr_project.total_project_cost_private_investment",
  "tlr_project.jobs_at_time_of_loan_investment",
  "tlr_project.projected_jobs_construction",
  "tlr_project.projected_permanent_jobs_financed",
  "tlr_project.projected_permanent_jobs_tenant",
  "tlr_project.actual_jobs_created_construction",
  "tlr_project.actual_jobs_created_financed",
  "tlr_project.actual_jobs_created_tenant",
  "tlr_project.square_feet_of_real_estate_office",
  "tlr_project.square_feet_of_real_estate_manufacture",
  "tlr_project.square_feet_of_real_estate_retail",
  "tlr_project.housing_units_sale",
  "tlr_project.housing_units_rental",
  "tlr_project.affordable_housing_units_sale",
  "tlr_project.affordable_housing_units_rental",
  "tlr_project.capacity_of_arts_center_community",
  "tlr_project.capacity_of_childcare_community_facility",
  "tlr_project.capacity_of_healthcare_community",
  "tlr_project.capacity_of_educational_community",
  "tlr_project.business_description_primary",
  "tlr_project.naics_code",
]);

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const PROJECTED = ["tlr_project.projected_jobs_construction", "tlr_project.projected_permanent_jobs_financed", "tlr_project.projected_permanent_jobs_tenant"];
const ACTUAL = ["tlr_project.actual_jobs_created_construction", "tlr_project.actual_jobs_created_financed", "tlr_project.actual_jobs_created_tenant"];

type Values = Map<string, unknown>;

/**
 * Cross-field rules on the project sheet, for every deal (they're the same on a Multi-CDE
 * Project record, TLR p.135). Only fire on values that are present.
 */
export function crossFieldIssues(dealId: string, v: Values, prior: Values, noteIds: string[]): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const get = (c: string, q: string | null = null) => num(v.get(key(c, q)));
  const push = (level: ValidationIssue["level"], family: ValidationIssue["family"], field: string, message: string) => out.push({ level, family, dealId, field, message });

  // Total Project Cost "cannot be less than" (TLR p.76).
  const tpc = get("tlr_project.total_project_cost");
  if (tpc !== null) {
    const pub = get("tlr_project.total_project_cost_public_sources");
    const priv = get("tlr_project.total_project_cost_private_investment");
    const other = get("tlr_project.total_project_cost_other_cdes");
    const origs = noteIds.map((q) => get("tlr_note.original_loan_investment_amount", q)).filter((x): x is number => x !== null);
    const orig = origs.length ? origs.reduce((a, b) => a + b, 0) : null;
    if (pub !== null && tpc < pub) push("error", "field_rules", "Total Project Cost", `Total Project Cost (${usd(tpc)}) is less than Public Sources (${usd(pub)}) (TLR guidance p.76).`);
    if (priv !== null && tpc < priv) push("error", "field_rules", "Total Project Cost", `Total Project Cost (${usd(tpc)}) is less than Private Investment (${usd(priv)}) (TLR guidance p.76).`);
    if (orig !== null && tpc < (other ?? 0) + orig) {
      push("error", "field_rules", "Total Project Cost", `Total Project Cost (${usd(tpc)}) is less than Other CDEs plus the notes' Original Loan/Investment Amounts (${usd((other ?? 0) + orig)}) (TLR guidance p.76).`);
    }
    const parts = [pub, other, orig, priv];
    if (parts.filter((x) => x !== null).length >= 2) {
      const sum = parts.reduce<number>((a, b) => a + (b ?? 0), 0);
      if (tpc < sum) push("error", "field_rules", "Total Project Cost", `Total Project Cost (${usd(tpc)}) is less than Public Sources + Other CDEs + Original Loan/Investment Amounts + Private Investment (${usd(sum)}) (TLR guidance p.76).`);
    }
  }

  // Housing units include the affordable ones (TLR p.99).
  for (const [all, affordable, label] of [
    ["tlr_project.housing_units_sale", "tlr_project.affordable_housing_units_sale", "Sale"],
    ["tlr_project.housing_units_rental", "tlr_project.affordable_housing_units_rental", "Rental"],
  ] as const) {
    const a = get(all);
    const b = get(affordable);
    if (a !== null && b !== null && a < b) push("error", "field_rules", `Housing Units – ${label}`, `Housing Units – ${label} (${a}) must be at least Affordable Housing Units – ${label} (${b}) (TLR guidance p.99).`);
  }

  // Either all three Projected Jobs fields or all three Actual Jobs fields (TLR pp.90–93).
  if (v.size > 0) {
    const has = (codes: string[]) => codes.every((c) => get(c) !== null);
    if (!has(PROJECTED) && !has(ACTUAL)) {
      push("warning", "field_rules", "Projected / Actual Jobs", "Enter all three Projected Jobs fields or all three Actual Jobs fields (TLR guidance pp.90–93).");
    }
  }

  // Projected jobs "must not change after the transaction's initial year of being reported" (TLR pp.90–91).
  for (const c of PROJECTED) {
    const now = get(c);
    const before = num(prior.get(key(c, null)));
    if (now !== null && before !== null && now !== before) {
      const label = c === PROJECTED[0] ? "Projected Jobs (Construction)" : c === PROJECTED[1] ? "Projected Permanent Jobs (Financed)" : "Projected Permanent Jobs (Tenant)";
      push("error", "prior_year", label, `${label} changed from ${before} last year to ${now}; projected jobs can't change after the first year reported (TLR guidance pp.90–91).`);
    }
  }
  return out;
}

/** Set-up checks for deals financed by more than one CDE. */
export async function multiCdeIssues(dealIds: string[], current: Map<string, Values>): Promise<ValidationIssue[]> {
  const deals = await prisma.deal.findMany({
    where: { id: { in: dealIds } },
    select: {
      id: true,
      isMultiCde: true,
      multiCdeProjectNumber: true,
      multiCdeAddressId: true,
      cdeParticipations: { select: { cdeOrganizationId: true, isLeadCde: true } },
    },
  });
  const out: ValidationIssue[] = [];
  for (const d of deals) {
    const cdes = new Set(d.cdeParticipations.map((p) => p.cdeOrganizationId)).size;
    const push = (level: ValidationIssue["level"], field: string, message: string) => out.push({ level, family: "multi_cde", dealId: d.id, field, message });
    if (!d.isMultiCde && cdes > 1) {
      push("warning", "Multi-CDE", `${cdes} CDEs participate but the deal isn't marked Multi-CDE. A project financed by several Allocatees is reported as a Multi-CDE Project (TLR guidance p.35).`);
    }
    if (!d.isMultiCde && cdes <= 1) continue;
    if (d.isMultiCde && cdes <= 1) push("warning", "Multi-CDE", `Marked Multi-CDE but ${cdes === 0 ? "no CDEs participate" : "only one CDE participates"} on the platform. Add the participating CDEs, or clear the flag.`);
    if (!d.cdeParticipations.some((p) => p.isLeadCde)) {
      push("warning", "Lead CDE", "No Lead CDE chosen. All participating CDEs must agree on one Lead, who creates the Multi-CDE Project record and enters the project-wide key outcomes (TLR guidance p.35).");
    }
    const started = (current.get(d.id)?.size ?? 0) > 0;
    if (!d.multiCdeProjectNumber) {
      push(started ? "error" : "warning", "Multi-CDE Project ID", "No Multi-CDE Project Number. AMIS assigns it when the Lead creates the Multi-CDE Project record and marks Key Outcomes Complete; each CDE's TLR Project must then link to it (TLR guidance pp.36–41).");
    }
    if (!d.multiCdeAddressId) {
      push("warning", "Multi-CDE Address", "No Multi-CDE Address linked. The TLR Address must point to a Multi-CDE Address on the linked project; AMIS won't link a TLR Project that shares no address with it (TLR guidance pp.42–43; Multi-CDE guidance p.16).");
    }
    if (started) {
      push("warning", "Key outcomes", "Once linked, AMIS replaces this TLR's key outcome fields (Total Project Cost, jobs, square footage, housing, community facility capacity, NAICS, business description) with the Lead's project-wide figures. Enter totals for the whole project, matching the Lead's record (TLR guidance p.42).");
    }
  }
  return out;
}
