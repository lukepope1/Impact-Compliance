-- AlterTable
ALTER TABLE "qlicis" ADD COLUMN     "amis_project_number" TEXT;

-- CreateTable
CREATE TABLE "tlr_amis_filings" (
    "id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "reporting_year" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "file_name" TEXT,
    "results" JSONB NOT NULL DEFAULT '[]',
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "ids_recorded" INTEGER NOT NULL DEFAULT 0,
    "recorded_by" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tlr_amis_filings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tlr_amis_filings_deal_id_reporting_year_idx" ON "tlr_amis_filings"("deal_id", "reporting_year");
