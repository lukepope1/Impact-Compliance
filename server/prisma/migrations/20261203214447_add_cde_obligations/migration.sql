-- CreateEnum
CREATE TYPE "CdeObligationKind" AS ENUM ('advisory_board', 'annual_amis_report', 'financial_audit', 'investor_reporting', 'certification', 'other');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "fiscal_year_end_day" INTEGER NOT NULL DEFAULT 31,
ADD COLUMN     "fiscal_year_end_month" INTEGER NOT NULL DEFAULT 12;

-- CreateTable
CREATE TABLE "cde_obligations" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "allocation_id" TEXT,
    "kind" "CdeObligationKind" NOT NULL,
    "title" TEXT NOT NULL,
    "frequency_months" INTEGER NOT NULL,
    "due_offset_days" INTEGER NOT NULL DEFAULT 0,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "owner_label" TEXT,
    "basis" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cde_obligations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cde_obligation_completions" (
    "id" TEXT NOT NULL,
    "obligation_id" TEXT NOT NULL,
    "period_end" DATE NOT NULL,
    "completed_on" DATE NOT NULL,
    "completed_by" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cde_obligation_completions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cde_obligations_organization_id_idx" ON "cde_obligations"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "cde_obligation_completions_obligation_id_period_end_key" ON "cde_obligation_completions"("obligation_id", "period_end");

-- AddForeignKey
ALTER TABLE "cde_obligations" ADD CONSTRAINT "cde_obligations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cde_obligations" ADD CONSTRAINT "cde_obligations_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cde_obligation_completions" ADD CONSTRAINT "cde_obligation_completions_obligation_id_fkey" FOREIGN KEY ("obligation_id") REFERENCES "cde_obligations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
