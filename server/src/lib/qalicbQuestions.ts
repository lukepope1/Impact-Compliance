import { prisma } from "./prisma";
import { EDITABLE_FIELD_BY_CODE } from "./tlrScope";
import { DONT_KNOW, allowsDontKnow, guidanceFor } from "./tlrGuidanceRules";
import { QALICB_STATUS_BUSINESS, QALICB_STATUS_RE, compliancePeriodEnd, purposeGroup } from "./qeiCloseout";

/**
 * Questions the QALICB answers for its CDE: facts only the business knows that the CDE
 * has to report. The answers are suggestions for the CDE, never the filing itself.
 *
 * TLR facts are TLR project fields, asked with the field's own name and the TLR guidance's
 * validations (May 2026, updated June 2026; page per field). Closeout facts are the QEI
 * Closeout Report's QALICB status question (QEI Closeout Report guidance, February 2022,
 * p.10), asked for each QEI funding the deal once its seven-year period ends by the end of
 * next year.
 */
export const QALICB_TLR_FIELDS: { section: string; fieldCodes: string[] }[] = [
  { section: "Project cost", fieldCodes: ["tlr_project.total_project_cost", "tlr_project.total_project_cost_public_sources", "tlr_project.total_project_cost_private_investment"] },
  {
    section: "The business",
    fieldCodes: [
      "tlr_project.date_business_established",
      "tlr_project.jobs_at_time_of_loan_investment",
      "tlr_project.minority_owned_or_controlled",
      "tlr_project.native_owned_or_controlled_businesses",
      "tlr_project.women_owned_or_controlled",
      "tlr_project.low_income_owned_or_controlled",
    ],
  },
  { section: "Real estate", fieldCodes: ["tlr_project.square_feet_of_real_estate_manufacture", "tlr_project.square_feet_of_real_estate_office", "tlr_project.square_feet_of_real_estate_retail"] },
  {
    section: "Housing",
    fieldCodes: ["tlr_project.housing_units_sale", "tlr_project.housing_units_rental", "tlr_project.affordable_housing_units_sale", "tlr_project.affordable_housing_units_rental"],
  },
  {
    section: "Community facility",
    fieldCodes: [
      "tlr_project.community_facility",
      "tlr_project.capacity_of_educational_community",
      "tlr_project.capacity_of_childcare_community_facility",
      "tlr_project.capacity_of_healthcare_community",
      "tlr_project.capacity_of_arts_center_community",
    ],
  },
];
export const QALICB_TLR_FIELD_SET = new Set(QALICB_TLR_FIELDS.flatMap((s) => s.fieldCodes));

export const CLOSEOUT_STATUS = "closeout.qalicb_status";
export const CLOSEOUT_COMMENTS = "closeout.qalicb_status_comments";
/** Statuses that need the comments (QEI Closeout Report guidance p.10). */
export const STATUS_NEEDS_COMMENTS = new Set(["not_placed_in_service", "no_longer_in_existence"]);

export type FactKind = "currency" | "integer" | "decimal" | "date" | "boolean" | "choice" | "text";

export interface QalicbQuestion {
  fieldCode: string;
  label: string;
  kind: FactKind;
  /** Guidance validations, as help. */
  help: string[];
  page: number | null;
  /** True/false questions that also allow these answers (e.g. Don't Know). */
  extraChoices?: string[];
  options?: Record<string, string>;
}

const KIND: Record<string, FactKind> = { currency: "currency", integer: "integer", decimal: "decimal", percent: "decimal", date: "date", boolean: "boolean", text: "text" };

export function tlrQuestion(fieldCode: string): QalicbQuestion {
  const spec = EDITABLE_FIELD_BY_CODE.get(fieldCode)!;
  const g = guidanceFor(fieldCode);
  const validations = (g?.validations ?? []).filter((v) => !/^Response (must|cannot)|^See the Date Formatting/i.test(v));
  const extra = g && allowsDontKnow(g) ? [DONT_KNOW] : undefined;
  // Square footage is typed as currency in the 2023 workbook, but it's a count of feet.
  const kind = /square_feet/.test(fieldCode) ? "decimal" : (KIND[spec.dataType] ?? "text");
  return { fieldCode, label: g?.label ?? spec.amisFieldName, kind, help: validations.slice(0, 4), page: g?.page ?? null, extraChoices: extra };
}

/** Closeout facts are asked for QEIs whose seven years end by December 31 of next year. */
export async function closeoutQeis(dealId: string, year: number) {
  const notes = await prisma.qlici.findMany({ where: { dealId }, select: { id: true, cdeParticipationId: true } });
  const parts = [...new Set(notes.map((n) => n.cdeParticipationId).filter((x): x is string => !!x))];
  if (parts.length === 0) return [];
  const qeis = await prisma.qei.findMany({
    where: { isPlanned: false, subCde: { cdeParticipationId: { in: parts } } },
    include: { subCde: { include: { allocation: { include: { allocateeOrganization: true } } } }, closeout: { select: { certifiedInAmisAt: true } } },
    orderBy: { qeiDate: "asc" },
  });
  // The note's latest TLR Purpose decides the status options: placed into service for real
  // estate, going concern for business (p.10). Unknown or mixed: both sets.
  const purposes = await prisma.structuredValue.findMany({
    where: { qliciId: { in: notes.map((n) => n.id) }, fieldDefinition: { fieldCode: "tlr_note.purpose" } },
    select: { valueText: true },
  });
  const groups = new Set(purposes.map((p) => purposeGroup(p.valueText)).filter(Boolean));
  const options = groups.size === 1 ? (groups.has("real_estate") ? QALICB_STATUS_RE : QALICB_STATUS_BUSINESS) : { ...QALICB_STATUS_RE, ...QALICB_STATUS_BUSINESS };
  const horizon = Date.UTC(year + 1, 11, 31);
  return qeis
    .map((q) => ({ q, end: compliancePeriodEnd(q.qeiDate) }))
    .filter(({ end }) => end.getTime() <= horizon)
    .map(({ q, end }) => ({
      qeiId: q.id,
      label: `${q.subCde.allocation.allocateeOrganization.legalName} · Sub-CDE ${q.subCde.code} · QEI of ${q.qeiDate.toISOString().slice(0, 10)}`,
      periodEnd: end.toISOString().slice(0, 10),
      certified: !!q.closeout?.certifiedInAmisAt,
      options,
    }));
}

/** Checks and normalises an answer for its kind. Returns an error message for a bad one. */
export function normaliseFact(q: QalicbQuestion, raw: unknown): { value: unknown } | { error: string } {
  if (q.kind === "boolean") {
    if (raw === true || raw === false) return { value: raw };
    if (typeof raw === "string" && q.extraChoices?.includes(raw)) return { value: raw };
    return { error: `${q.label}: answer Yes or No` };
  }
  if (q.kind === "date") {
    if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw))) return { value: raw };
    return { error: `${q.label}: give a date` };
  }
  if (q.kind === "choice") {
    if (typeof raw === "string" && q.options && raw in q.options) return { value: raw };
    return { error: `${q.label}: pick one of the options` };
  }
  if (q.kind === "text") {
    if (typeof raw === "string" && raw.trim() && raw.length <= 1000) return { value: raw.trim() };
    return { error: `${q.label}: give an answer of up to 1,000 characters` };
  }
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n < 0) return { error: `${q.label}: give a number of 0 or more` };
  if (q.kind === "integer" && !Number.isInteger(n)) return { error: `${q.label}: give a whole number` };
  return { value: n };
}

/**
 * The compliance task that reminds the QALICB to answer these questions each year. A
 * standard annual requirement, added to a deal from the requirement builder, due a set
 * number of days after each calendar year ends so the CDE has time to review the answers
 * before its TLR is due (Final Certification, 180 days after the allocatee's fiscal year
 * end: TLR guidance p.8). The QALICB completes it from the questions page.
 */
export const QUESTIONS_TASK_CODE = "QALICB_REPORTING_QUESTIONS";
export const QUESTIONS_TASK_DEFAULT_DAYS = 90;
export const QUESTIONS_TASK_TITLE = "Answer reporting questions for the CDE's TLR";

export async function ensureQuestionsTask(dealId: string, userId: string, dueDays: number) {
  const existing = await prisma.requirementDefinition.findFirst({
    where: { dealId, requirementCode: QUESTIONS_TASK_CODE, status: "published" },
    orderBy: { version: "desc" },
  });
  if (existing) return { def: existing, created: false };
  const latest = await prisma.requirementDefinition.findFirst({ where: { dealId, requirementCode: QUESTIONS_TASK_CODE }, orderBy: { version: "desc" } });
  const def = await prisma.requirementDefinition.create({
    data: {
      dealId,
      requirementCode: QUESTIONS_TASK_CODE,
      version: (latest?.version ?? 0) + 1,
      title: QUESTIONS_TASK_TITLE,
      category: "structured_reporting",
      cadence: "annual",
      appliesToPartyRoles: [],
      dueRule: { type: "days_after_period_end", days: dueDays },
      evidenceSchema: { questionsPage: true, requiredDocumentTypes: [] },
      status: "published",
      createdById: userId,
      publishedById: userId,
      publishedAt: new Date(),
    },
  });
  return { def, created: true };
}
