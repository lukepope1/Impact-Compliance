-- CreateEnum
CREATE TYPE "DisbursementSourceType" AS ENUM ('qei', 'rqi', 'other');

-- AlterTable
ALTER TABLE "disbursements" ADD COLUMN     "source_type" "DisbursementSourceType";

-- Existing draws that name a QEI were QEI draws.
UPDATE "disbursements" SET "source_type" = 'qei' WHERE "qei_name" IS NOT NULL AND "source_type" IS NULL;
