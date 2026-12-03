-- CreateEnum
CREATE TYPE "AllocationStatus" AS ENUM ('active', 'fully_issued', 'closed');

-- CreateEnum
CREATE TYPE "CommitmentMetric" AS ENUM ('areas_of_higher_distress', 'non_metropolitan', 'flexible_terms', 'unrelated_qalicbs');

-- CreateEnum
CREATE TYPE "SubCdeStatus" AS ENUM ('planned', 'active', 'unwinding', 'ended');

-- CreateTable
CREATE TABLE "allocations" (
    "id" TEXT NOT NULL,
    "allocatee_organization_id" TEXT NOT NULL,
    "round" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "control_number" TEXT,
    "agreement_effective_date" DATE,
    "qei_issuance_deadline" DATE,
    "service_area" TEXT,
    "status" "AllocationStatus" NOT NULL DEFAULT 'active',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "allocation_commitments" (
    "id" TEXT NOT NULL,
    "allocation_id" TEXT NOT NULL,
    "metric" "CommitmentMetric" NOT NULL,
    "target_percent" DECIMAL(6,2) NOT NULL,
    "source_note" TEXT,

    CONSTRAINT "allocation_commitments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sub_cdes" (
    "id" TEXT NOT NULL,
    "allocation_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "legal_name" TEXT,
    "status" "SubCdeStatus" NOT NULL DEFAULT 'planned',
    "investor_name" TEXT,
    "certification_date" DATE,
    "cde_participation_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sub_cdes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qeis" (
    "id" TEXT NOT NULL,
    "sub_cde_id" TEXT NOT NULL,
    "qei_date" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "investor_name" TEXT,
    "is_planned" BOOLEAN NOT NULL DEFAULT false,
    "form_8874a_sent_at" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qeis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "substantially_all_tests" (
    "id" TEXT NOT NULL,
    "sub_cde_id" TEXT NOT NULL,
    "test_date" DATE NOT NULL,
    "qlici_amount" DECIMAL(18,2) NOT NULL,
    "qei_amount" DECIMAL(18,2) NOT NULL,
    "percent" DECIMAL(7,3) NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "note" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "substantially_all_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qlici_payments" (
    "id" TEXT NOT NULL,
    "qlici_id" TEXT NOT NULL,
    "payment_date" DATE NOT NULL,
    "principal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "interest" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qlici_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "allocations_allocatee_organization_id_round_key" ON "allocations"("allocatee_organization_id", "round");

-- CreateIndex
CREATE UNIQUE INDEX "allocation_commitments_allocation_id_metric_key" ON "allocation_commitments"("allocation_id", "metric");

-- CreateIndex
CREATE UNIQUE INDEX "sub_cdes_cde_participation_id_key" ON "sub_cdes"("cde_participation_id");

-- CreateIndex
CREATE UNIQUE INDEX "sub_cdes_allocation_id_code_key" ON "sub_cdes"("allocation_id", "code");

-- CreateIndex
CREATE INDEX "qeis_sub_cde_id_qei_date_idx" ON "qeis"("sub_cde_id", "qei_date");

-- CreateIndex
CREATE UNIQUE INDEX "substantially_all_tests_sub_cde_id_test_date_key" ON "substantially_all_tests"("sub_cde_id", "test_date");

-- CreateIndex
CREATE INDEX "qlici_payments_qlici_id_payment_date_idx" ON "qlici_payments"("qlici_id", "payment_date");

-- AddForeignKey
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_allocatee_organization_id_fkey" FOREIGN KEY ("allocatee_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "allocation_commitments" ADD CONSTRAINT "allocation_commitments_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_cdes" ADD CONSTRAINT "sub_cdes_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_cdes" ADD CONSTRAINT "sub_cdes_cde_participation_id_fkey" FOREIGN KEY ("cde_participation_id") REFERENCES "cde_participations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qeis" ADD CONSTRAINT "qeis_sub_cde_id_fkey" FOREIGN KEY ("sub_cde_id") REFERENCES "sub_cdes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "substantially_all_tests" ADD CONSTRAINT "substantially_all_tests_sub_cde_id_fkey" FOREIGN KEY ("sub_cde_id") REFERENCES "sub_cdes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qlici_payments" ADD CONSTRAINT "qlici_payments_qlici_id_fkey" FOREIGN KEY ("qlici_id") REFERENCES "qlicis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
