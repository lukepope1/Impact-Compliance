-- CreateTable
CREATE TABLE "qei_closeouts" (
    "id" TEXT NOT NULL,
    "qei_id" TEXT NOT NULL,
    "loan_loss_reserves" DECIMAL(18,2),
    "llr_usage" TEXT,
    "llr_usage_other" TEXT,
    "certified_in_amis_at" DATE,
    "certified_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qei_closeouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qei_closeout_projects" (
    "id" TEXT NOT NULL,
    "closeout_id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "business_description_expanded" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qei_closeout_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qei_closeout_transactions" (
    "id" TEXT NOT NULL,
    "closeout_id" TEXT NOT NULL,
    "qlici_id" TEXT NOT NULL,
    "performance" TEXT,
    "refinanced_or_sold" TEXT,
    "refinance_source" TEXT,
    "refinance_source_other" TEXT,
    "converted_to_equity" BOOLEAN,
    "charge_off_reason" TEXT,
    "package_intended_residual" BOOLEAN,
    "note_structured_residual" BOOLEAN,
    "value_acquired_by_qalicb" DECIMAL(18,2),
    "qalicb_status" TEXT,
    "qalicb_status_comments" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qei_closeout_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "qei_closeouts_qei_id_key" ON "qei_closeouts"("qei_id");

-- CreateIndex
CREATE UNIQUE INDEX "qei_closeout_projects_closeout_id_deal_id_key" ON "qei_closeout_projects"("closeout_id", "deal_id");

-- CreateIndex
CREATE UNIQUE INDEX "qei_closeout_transactions_closeout_id_qlici_id_key" ON "qei_closeout_transactions"("closeout_id", "qlici_id");

-- AddForeignKey
ALTER TABLE "qei_closeouts" ADD CONSTRAINT "qei_closeouts_qei_id_fkey" FOREIGN KEY ("qei_id") REFERENCES "qeis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qei_closeout_projects" ADD CONSTRAINT "qei_closeout_projects_closeout_id_fkey" FOREIGN KEY ("closeout_id") REFERENCES "qei_closeouts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qei_closeout_projects" ADD CONSTRAINT "qei_closeout_projects_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qei_closeout_transactions" ADD CONSTRAINT "qei_closeout_transactions_closeout_id_fkey" FOREIGN KEY ("closeout_id") REFERENCES "qei_closeouts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qei_closeout_transactions" ADD CONSTRAINT "qei_closeout_transactions_qlici_id_fkey" FOREIGN KEY ("qlici_id") REFERENCES "qlicis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
