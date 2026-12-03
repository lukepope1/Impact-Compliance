-- AlterTable
ALTER TABLE "ilr_reports" ADD COLUMN     "carried_from_year" INTEGER,
ADD COLUMN     "carried_keys" TEXT[] DEFAULT ARRAY[]::TEXT[];
