-- AlterTable
ALTER TABLE "export_batches" ADD COLUMN     "tlr_sign_off_id" TEXT;

-- CreateTable
CREATE TABLE "tlr_sign_offs" (
    "id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "reporting_year" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "cell_count" INTEGER NOT NULL,
    "signed_by" TEXT NOT NULL,
    "signed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "withdrawn_at" TIMESTAMP(3),
    "withdrawn_by" TEXT,

    CONSTRAINT "tlr_sign_offs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tlr_sign_offs_deal_id_reporting_year_idx" ON "tlr_sign_offs"("deal_id", "reporting_year");
