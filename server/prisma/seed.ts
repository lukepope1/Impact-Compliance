import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedAdditionalQalicbs } from "./additionalQalicbs";
import { seedPortfolioDemoData } from "./portfolioDemoData";
import { seedTlrCatalog } from "./seedTlrCatalog";
import { seedDemoAllocations } from "./demoAllocations";
import { seedDemoObligations } from "./demoObligations";
import { seedDemoLoanStatus } from "./demoLoanStatus";
import { repairImpactDealAccess } from "./repairDealAccess";

const prisma = new PrismaClient();

// One shared dev password across all seeded demo users — fine for local dev only, never
// reuse this pattern anywhere real credentials matter.
const DEV_PASSWORD = "password123";

async function main() {
  // The TLR catalog is reference data, not demo data: it describes the AMIS report format
  // itself, so it belongs in every environment and must load even when the demo guard
  // below bails out. It's all upserts, so re-running it on each boot is how a regenerated
  // catalog reaches a deployed environment.
  const catalog = await seedTlrCatalog(prisma);
  console.log("TLR catalog:", catalog);

  // Everything below creates rows unconditionally, so a second run would duplicate every
  // organization, user and deal. Local dev always starts from a fresh database, but a
  // deployed review environment re-runs this on each boot (see SEED_ON_START in
  // docs/DEPLOYMENT.md), so bail out if the data is already there rather than doubling it.
  const alreadySeeded = await prisma.organization.findFirst({ where: { organizationType: "impact_marketplace" } });
  if (alreadySeeded) {
    console.log("Database already seeded — skipping.");
    // Allocations arrived after the first review deployments, so an environment seeded
    // before them still gets the demo set. It no-ops once any allocation exists.
    console.log("Demo allocations:", await seedDemoAllocations(prisma));
    console.log("Demo CDE obligations:", await seedDemoObligations(prisma));
    console.log("Demo Loan Status/Purpose:", await seedDemoLoanStatus(prisma));
    console.log("Impact deal access repair:", await repairImpactDealAccess(prisma));
    console.log("Demo super admin:", await ensureDemoSuperAdmin(prisma));
    return;
  }

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);
  const impact = await prisma.organization.create({
    data: { organizationType: "impact_marketplace", legalName: "Impact Marketplace LLC" },
  });
  const qalicb = await prisma.organization.create({
    data: { organizationType: "qalicb", legalName: "Millennium Holdings LLC" },
  });
  const enterpriseCde = await prisma.organization.create({
    data: { organizationType: "cde", legalName: "Enterprise Financial CDE" },
  });
  const hrvCde = await prisma.organization.create({
    data: { organizationType: "cde", legalName: "HRV Sub-CDE 62" },
  });

  const complianceManager = await prisma.user.create({
    data: {
      externalAuthSubject: "seed|compliance-manager",
      email: "compliance@impactmarketplace.com",
      passwordHash,
      firstName: "Impact",
      lastName: "Manager",
      // Demo account: compliance manager plus super admin, so the demo can grant super admin.
      memberships: { create: [{ organizationId: impact.id, roleCode: "impact_compliance_manager" }, { organizationId: impact.id, roleCode: "impact_super_admin" }] },
    },
  });

  await prisma.user.create({
    data: {
      externalAuthSubject: "seed|qalicb-admin",
      email: "jane.doe@millenniumholdings.example",
      passwordHash,
      firstName: "Jane",
      lastName: "Doe",
      memberships: { create: { organizationId: qalicb.id, roleCode: "qalicb_admin" } },
    },
  });

  await prisma.user.create({
    data: {
      externalAuthSubject: "seed|cde-reviewer",
      email: "reviewer@enterprisecde.example",
      passwordHash,
      firstName: "Enterprise",
      lastName: "Reviewer",
      memberships: { create: { organizationId: enterpriseCde.id, roleCode: "cde_reviewer" } },
    },
  });

  const deal = await prisma.deal.create({
    data: {
      dealCode: "MILL-2025",
      legalName: "Millennium Holdings",
      projectName: "Millennium Holdings",
      closingDate: new Date("2025-10-06"),
      complianceStartDate: new Date("2025-10-06"),
      complianceEndDate: new Date("2032-10-06"),
      isMultiCde: true,
      createdById: complianceManager.id,
      organizationAccess: {
        create: [
          { organizationId: impact.id, dealRole: "impact_manager", canViewSharedEvidence: true, canSubmit: true, canReview: true, canApprove: true, canExport: true },
          { organizationId: qalicb.id, dealRole: "qalicb", canViewSharedEvidence: true, canSubmit: true },
          { organizationId: enterpriseCde.id, dealRole: "cde", canViewSharedEvidence: true, canReview: true, canApprove: true, canExport: true },
          { organizationId: hrvCde.id, dealRole: "cde", canViewSharedEvidence: true, canReview: true, canApprove: true },
        ],
      },
      cdeParticipations: {
        create: [
          { cdeOrganizationId: enterpriseCde.id, subCdeName: "Enterprise Sub-CDE 45", allocationControlNumber: "22NMA003551", isLeadCde: false },
          { cdeOrganizationId: hrvCde.id, subCdeName: "HRV Sub-CDE 62", isLeadCde: true },
        ],
      },
    },
    include: { cdeParticipations: true },
  });

  const enterpriseParticipation = deal.cdeParticipations.find((p) => p.cdeOrganizationId === enterpriseCde.id)!;
  await prisma.qlici.createMany({
    data: [
      {
        dealId: deal.id,
        cdeParticipationId: enterpriseParticipation.id,
        qliciCode: "QLICI-A",
        qliciType: "loan",
        noteClass: "A",
        originalPrincipal: 5524000,
        currentPrincipal: 5524000,
        interestRate: 0.0125,
        qliciDate: new Date("2025-10-06"),
        maturityDate: new Date("2032-10-06"),
        status: "active",
      },
      {
        dealId: deal.id,
        cdeParticipationId: enterpriseParticipation.id,
        qliciCode: "QLICI-B",
        qliciType: "loan",
        noteClass: "B",
        originalPrincipal: 2396000,
        currentPrincipal: 2396000,
        interestRate: 0.01,
        qliciDate: new Date("2025-10-06"),
        maturityDate: new Date("2032-10-06"),
        status: "active",
      },
    ],
  });

  await prisma.dealParty.createMany({
    data: [
      { dealId: deal.id, organizationId: qalicb.id, legalName: "Millennium Holdings LLC", partyRole: "borrower", isReportingParty: true },
      { dealId: deal.id, legalName: "Separate project business", partyRole: "project_business" },
    ],
  });

  const requirementDef = await prisma.requirementDefinition.create({
    data: {
      dealId: deal.id,
      requirementCode: "QUARTERLY_FINANCIALS",
      version: 1,
      title: "Quarterly Financial Statements",
      category: "document_collection",
      cadence: "quarterly",
      appliesToPartyRoles: ["borrower"],
      dueRule: { type: "days_after_period_end", days: 45 },
      evidenceSchema: { requiredDocumentTypes: ["balance_sheet", "income_statement", "cash_flow_statement"] },
      severity: "normal",
      status: "published",
      createdById: complianceManager.id,
      publishedById: complianceManager.id,
      publishedAt: new Date(),
      sources: {
        create: [{ sourceDocumentName: "QLICI Loan Agreement", sectionReference: "§7.11(e)", sourcePriority: 100 }],
      },
    },
  });

  await prisma.requirementInstance.create({
    data: {
      dealId: deal.id,
      requirementDefinitionId: requirementDef.id,
      definitionVersion: 1,
      reportingPeriodStart: new Date("2026-04-01"),
      reportingPeriodEnd: new Date("2026-06-30"),
      dueDate: new Date("2026-09-30"),
      status: "upcoming",
    },
  });

  const additional = await seedAdditionalQalicbs(prisma, {
    passwordHash,
    impactId: impact.id,
    enterpriseCdeId: enterpriseCde.id,
    complianceManagerId: complianceManager.id,
  });

  // Gives Riverside and Harbor QLICIs, jobs, services and impact commitments, so the CDE
  // portfolio dashboard aggregates across three real deals rather than one plus two
  // columns of zeros.
  const portfolio = await seedPortfolioDemoData(prisma);
  portfolio.forEach((line) => console.log(`  portfolio demo data — ${line}`));

  console.log("Seeded:", { deals: 3, organizations: 7, users: 5 });
  console.log("Demo allocations:", await seedDemoAllocations(prisma));
  console.log("Demo CDE obligations:", await seedDemoObligations(prisma));
  console.log("Demo Loan Status/Purpose:", await seedDemoLoanStatus(prisma));
  console.log(`Demo login password for all seeded users: ${DEV_PASSWORD}`);
  console.log("  compliance@impactmarketplace.com  (Impact compliance manager)");
  console.log("  jane.doe@millenniumholdings.example  (QALICB admin — MILL-2025)");
  console.log(`  mchen@riversidemfg.example  (QALICB admin — ${additional.riversideDeal.dealCode})`);
  console.log(`  rpatel@harborhealth.example  (QALICB admin — ${additional.harborDeal.dealCode})`);
  console.log("  reviewer@enterprisecde.example  (CDE reviewer — sees all three above)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/** Gives the demo Impact account the super admin role on databases seeded before it had one. */
async function ensureDemoSuperAdmin(db: PrismaClient) {
  const m = await db.organizationMembership.findFirst({ where: { user: { email: "compliance@impactmarketplace.com" }, roleCode: "impact_compliance_manager" } });
  if (!m) return "demo account not found";
  await db.organizationMembership.upsert({
    where: { organizationId_userId_roleCode: { organizationId: m.organizationId, userId: m.userId, roleCode: "impact_super_admin" } },
    create: { organizationId: m.organizationId, userId: m.userId, roleCode: "impact_super_admin" },
    update: { status: "active" },
  });
  return "ok";
}
