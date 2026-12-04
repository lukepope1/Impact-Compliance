-- CreateTable
CREATE TABLE "qalicb_facts" (
    "id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "field_code" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT '',
    "value" JSONB NOT NULL,
    "answered_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qalicb_facts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "qalicb_facts_deal_id_year_field_code_scope_key" ON "qalicb_facts"("deal_id", "year", "field_code", "scope");

-- AddForeignKey
ALTER TABLE "qalicb_facts" ADD CONSTRAINT "qalicb_facts_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qalicb_facts" ADD CONSTRAINT "qalicb_facts_answered_by_fkey" FOREIGN KEY ("answered_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
