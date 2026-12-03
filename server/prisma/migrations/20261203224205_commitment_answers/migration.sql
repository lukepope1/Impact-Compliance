-- CreateTable
CREATE TABLE "commitment_answers" (
    "id" TEXT NOT NULL,
    "commitment_id" TEXT NOT NULL,
    "fiscal_year" INTEGER NOT NULL,
    "explanation" TEXT,
    "snapshot" JSONB,
    "confirmed_by_id" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commitment_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "commitment_answers_commitment_id_fiscal_year_key" ON "commitment_answers"("commitment_id", "fiscal_year");

-- AddForeignKey
ALTER TABLE "commitment_answers" ADD CONSTRAINT "commitment_answers_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "allocation_commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
