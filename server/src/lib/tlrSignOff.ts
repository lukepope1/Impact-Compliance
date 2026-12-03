import crypto from "crypto";
import type { RoleCode } from "@prisma/client";
import { prisma } from "./prisma";
import { buildTlrExport, type TlrExportResult } from "./tlrExport";
import { validateTlr } from "./tlrValidation";

/**
 * TLR sign-off: a compliance officer approves a deal's TLR for a year before the workbook is
 * generated.
 *
 * What is approved is the workbook's exact contents, captured as a fingerprint of every cell.
 * Any later change to the data — a value, a note, a disbursement — changes the fingerprint,
 * so the sign-off shows as out of date and export needs a fresh one. That holds however the
 * data changed, without every write path having to remember to clear the sign-off.
 */

// Approving is a compliance officer's act: Impact's two admin roles and the CDE's admin.
// Analysts and reviewers prepare and validate, but don't approve their own work for filing.
export const SIGN_OFF_ROLES: RoleCode[] = ["impact_super_admin", "impact_compliance_manager", "cde_admin"];

// Identifiers and results AMIS assigns. Recording them after an upload isn't a change to
// what the CDE asserted, so it must not knock an approved, filed TLR out of sign-off.
const AMIS_ASSIGNED = new Set(["tlr_note.project_number", "tlr_disbursement.amis_number"]);
const isAmisAssigned = (c: TlrExportResult["cells"][number]) =>
  AMIS_ASSIGNED.has(c.fieldCode) || /^(Result|Record Type of New Record)$/.test(c.amisFieldName);

export function fingerprint(cells: TlrExportResult["cells"]): string {
  const canonical = cells
    .filter((c) => !isAmisAssigned(c))
    .map((c) => `${c.amisObject}\u0001${c.amisFieldName}\u0001${c.value}`)
    .sort()
    .join("\u0002");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export type SignOffState = "none" | "current" | "stale";

/** The latest sign-off still in force, whether it matches the data now, and what blocks a new one. */
export async function signOffStatus(dealId: string, year: number, built?: TlrExportResult) {
  const [latest, b, issues] = await Promise.all([
    prisma.tlrSignOff.findFirst({ where: { dealId, reportingYear: year, withdrawnAt: null }, orderBy: { signedAt: "desc" } }),
    built ? Promise.resolve(built) : buildTlrExport(dealId, year),
    validateTlr([dealId], year),
  ]);
  const current = fingerprint(b.cells);
  const state: SignOffState = !latest ? "none" : latest.fingerprint === current ? "current" : "stale";
  const errors = issues.filter((i) => i.level === "error");
  // The builder and the validator both flag a missing project number; list each problem once.
  const flagged = errors.map((e) => e.field).filter((f): f is string => !!f);
  const blockers = [
    ...b.blockers.filter((x) => !flagged.some((f) => x.startsWith(f))),
    ...errors.map((e) => `${e.field ? `${e.field}: ` : ""}${e.message}`),
    ...(b.cells.length === 0 ? ["There's no TLR data for this year yet."] : []),
  ];
  return { latest, state, fingerprint: current, cellCount: b.cells.length, blockers, warnings: issues.length - errors.length, built: b };
}
