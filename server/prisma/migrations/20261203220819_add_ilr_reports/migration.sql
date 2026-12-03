-- CreateTable
CREATE TABLE "ilr_reports" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "fiscal_year" INTEGER NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "updated_by" TEXT,
    "certified_on" DATE,
    "certified_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ilr_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ilr_reports_organization_id_fiscal_year_key" ON "ilr_reports"("organization_id", "fiscal_year");

-- AddForeignKey
ALTER TABLE "ilr_reports" ADD CONSTRAINT "ilr_reports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
