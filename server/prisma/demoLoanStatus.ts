import type { PrismaClient } from "@prisma/client";

/**
 * Demo TLR Loan Status and Purpose for the seeded QLICIs, so the QEI Closeout Report and the
 * TLR's Purpose-dependent rules have something to work from in the review environment.
 *
 * Codes are from the TLR guidance (May 2026, updated June 2026): Purpose p.51, Loan Status
 * p.52. Every demo note is ACTIVE, since all the seeded QEIs are inside their seven years.
 * Purpose is a demo choice per note. MILL-2025 gets one note of each kind so both closeout
 * question sets (going concern and placed into service, guidance p.10) show.
 *
 * Invented demo data. No-ops once any Loan Status or Purpose value exists, so it never
 * overwrites real TLR entries.
 */
const DEMO_PURPOSE: Record<string, string> = {
  "RIVER-QLICI-A": "BUSINESS",
  "QLICI-A": "BUSINESS",
  "QLICI-B": "RECOCOM",
  "HARBOR-QLICI-A": "RECOCOM",
};

export async function seedDemoLoanStatus(prisma: PrismaClient) {
  const codes = ["tlr_note.loan_status", "tlr_note.purpose"];
  if ((await prisma.structuredValue.count({ where: { fieldDefinition: { fieldCode: { in: codes } } } })) > 0) {
    // An environment seeded before the Demo tag existed: tag the rows this seeder wrote. They're
    // the only ones on these notes with no user and the exact demo value.
    let tagged = 0;
    for (const [qliciCode, purpose] of Object.entries(DEMO_PURPOSE)) {
      for (const [code, value] of [["tlr_note.loan_status", "ACTIVE"], ["tlr_note.purpose", purpose]]) {
        const r = await prisma.structuredValue.updateMany({
          where: { isDemo: false, enteredById: null, entryMethod: "manual", valueText: value, qlici: { qliciCode }, fieldDefinition: { fieldCode: code } },
          data: { isDemo: true },
        });
        tagged += r.count;
      }
    }
    return { skipped: "Loan Status or Purpose already entered", tagged };
  }
  const defs = await prisma.fieldDefinition.findMany({ where: { fieldCode: { in: codes } } });
  const status = defs.find((d) => d.fieldCode === "tlr_note.loan_status");
  const purpose = defs.find((d) => d.fieldCode === "tlr_note.purpose");
  if (!status || !purpose) return { skipped: "TLR catalog not seeded" };

  const list = await prisma.qlici.findMany({ where: { qliciCode: { in: Object.keys(DEMO_PURPOSE) } } });
  let created = 0;
  for (const n of list) {
    // The note's TLR year: the year it closed, and no earlier than the first reporting year seeded.
    const closed = n.qliciDate;
    const year = Math.max(closed ? closed.getUTCFullYear() : 2025, 2025);
    const period = { reportingPeriodStart: new Date(Date.UTC(year, 0, 1)), reportingPeriodEnd: new Date(Date.UTC(year, 11, 31)) };
    for (const [def, value] of [[status, "ACTIVE"], [purpose, DEMO_PURPOSE[n.qliciCode]]] as const) {
      await prisma.structuredValue.create({
        data: { dealId: n.dealId, qliciId: n.id, fieldDefinitionId: def.id, valueText: value, entryMethod: "manual", isDemo: true, ...period },
      });
      created++;
    }
  }
  return { notes: list.length, created };
}
