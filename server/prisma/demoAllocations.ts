import type { PrismaClient } from "@prisma/client";
import { SUBSTANTIALLY_ALL_THRESHOLD, substantiallyAllPercent, testDates } from "../src/lib/allocationMetrics";

/**
 * Demo allocation data for the review environment: one CY2022 allocation for the demo CDE,
 * a sub-CDE and QEI for each demo deal it invests in, one planned sub-CDE, the Allocation
 * Agreement targets, the commitment flags those targets are measured against, recorded
 * substantially-all tests, and one principal prepayment so the reinvestment tracker has
 * something to show.
 *
 * Demo data only, like the rest of the seed — every figure here is invented. It runs
 * outside the main seed's "already seeded" guard so an existing review environment picks it
 * up on its next boot, and it no-ops once any allocation exists, so it never touches real
 * allocation records.
 */
export async function seedDemoAllocations(prisma: PrismaClient) {
  if ((await prisma.allocation.count()) > 0) return { skipped: "allocations already exist" };

  const cde = await prisma.organization.findFirst({ where: { organizationType: "cde", legalName: { startsWith: "Enterprise Financial" } } });
  if (!cde) return { skipped: "demo CDE not found" };

  const participations = await prisma.cdeParticipation.findMany({
    where: { cdeOrganizationId: cde.id },
    include: { deal: true, qlicis: true },
    orderBy: { deal: { closingDate: "asc" } },
  });
  if (participations.length === 0) return { skipped: "demo CDE has no deals" };

  const allocation = await prisma.allocation.create({
    data: {
      allocateeOrganizationId: cde.id,
      round: "CY2022",
      amount: 50_000_000,
      controlNumber: "22NMA-DEMO",
      agreementEffectiveDate: new Date("2023-06-15"),
      serviceArea: "National",
      notes: "Demo allocation for the review environment.",
    },
  });

  await prisma.allocationCommitment.createMany({
    data: [
      { allocationId: allocation.id, metric: "areas_of_higher_distress", targetPercent: 75, sourceNote: "Allocation Agreement §3.2(a) (demo)" },
      { allocationId: allocation.id, metric: "non_metropolitan", targetPercent: 20, sourceNote: "Allocation Agreement §3.2(b) (demo)" },
      { allocationId: allocation.id, metric: "flexible_terms", targetPercent: 100, sourceNote: "Allocation Agreement §3.2(c) (demo)" },
      { allocationId: allocation.id, metric: "unrelated_qalicbs", targetPercent: 80, sourceNote: "Allocation Agreement §3.2(d) (demo)" },
    ],
  });

  // Commitment flags per deal, entered as the TLR would carry them. One deal is
  // deliberately non-metro and one is not, so the non-metro commitment shows a shortfall.
  const flagSets: Record<number, Record<string, boolean>> = {
    0: { poverty_rates_greater_than_30: true, non_metropolitan_census_tract: false, more_flexible_borrower_credit_standards: true, related_entity: false },
    1: { unemployment_rates_1_5x_national_average: true, non_metropolitan_census_tract: true, more_flexible_borrower_credit_standards: true, related_entity: false },
    2: { other_areas_of_higher_distress: false, non_metropolitan_census_tract: false, more_flexible_borrower_credit_standards: true, related_entity: false },
  };
  const definitions = await prisma.fieldDefinition.findMany({ where: { module: "amis", version: 1 }, select: { id: true, fieldCode: true } });
  const defId = new Map(definitions.map((d) => [d.fieldCode, d.id]));

  const now = new Date();
  let created = 0;
  for (const [i, p] of participations.entries()) {
    const qliciTotal = p.qlicis.reduce((s, q) => s + Number(q.originalPrincipal ?? 0), 0);
    if (!p.deal.closingDate || qliciTotal === 0) continue;
    // QLICIs at ~95% of the QEI, as the concept's sub-CDEs run, unless a QEI is recorded.
    const qeiAmount = Number(p.qeiAmount ?? 0) > 0 ? Number(p.qeiAmount) : Math.round(qliciTotal / 0.952 / 10_000) * 10_000;
    const code = `22-${String(i + 1).padStart(2, "0")}`;

    const sub = await prisma.subCde.create({
      data: {
        allocationId: allocation.id,
        code,
        legalName: `Enterprise Sub-CDE ${code} LLC`,
        status: "active",
        investorName: i % 2 === 0 ? "[Investor A]" : "[Investor B]",
        certificationDate: new Date(p.deal.closingDate.getTime() - 45 * 86_400_000),
        cdeParticipationId: p.id,
      },
    });
    await prisma.qei.create({
      data: {
        subCdeId: sub.id,
        qeiDate: p.deal.closingDate,
        amount: qeiAmount,
        investorName: sub.investorName,
        form8874aSentAt: new Date(p.deal.closingDate.getTime() + 30 * 86_400_000),
      },
    });

    // Recorded tests for every past six-monthly date.
    for (const t of testDates(p.deal.closingDate, now)) {
      const percent = substantiallyAllPercent(qliciTotal, qeiAmount) ?? 0;
      await prisma.substantiallyAllTest.create({
        data: { subCdeId: sub.id, testDate: t, qliciAmount: qliciTotal, qeiAmount, percent, passed: percent >= SUBSTANTIALLY_ALL_THRESHOLD },
      });
    }

    const flags = flagSets[i] ?? {};
    const year = p.deal.closingDate.getUTCFullYear();
    for (const [field, value] of Object.entries(flags)) {
      const id = defId.get(`tlr_project.${field}`);
      if (!id) continue;
      await prisma.structuredValue.create({
        data: {
          dealId: p.dealId,
          fieldDefinitionId: id,
          valueBoolean: value,
          reportingPeriodStart: new Date(Date.UTC(year, 0, 1)),
          reportingPeriodEnd: new Date(Date.UTC(year, 11, 31)),
          entryMethod: "manual",
        },
      });
    }
    created++;
  }

  // A prepayment on the first deal, inside the compliance period, to open a reinvestment window.
  const first = participations.find((p) => p.qlicis.length > 0 && p.deal.closingDate);
  if (first) {
    await prisma.qliciPayment.create({
      data: { qliciId: first.qlicis[0].id, paymentDate: new Date("2026-08-15"), principal: 500_000, interest: 0, note: "Partial prepayment (demo)" },
    });
  }

  // A planned sub-CDE with no project yet, as in the concept.
  const planned = await prisma.subCde.create({
    data: { allocationId: allocation.id, code: `22-${String(created + 1).padStart(2, "0")}`, status: "planned", notes: "Project to be matched (demo)." },
  });
  await prisma.qei.create({ data: { subCdeId: planned.id, qeiDate: new Date("2027-02-15"), amount: 8_000_000, isPlanned: true } });

  return { allocation: allocation.round, subCdes: created + 1 };
}
