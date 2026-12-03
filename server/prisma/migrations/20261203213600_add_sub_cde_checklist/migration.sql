-- CreateEnum
CREATE TYPE "QeiChecklistStep" AS ENUM ('form_entity', 'sub_allocation');

-- CreateTable
CREATE TABLE "sub_cde_checklist_items" (
    "id" TEXT NOT NULL,
    "sub_cde_id" TEXT NOT NULL,
    "step" "QeiChecklistStep" NOT NULL,
    "completed_on" DATE NOT NULL,
    "completed_by" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sub_cde_checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sub_cde_checklist_items_sub_cde_id_step_key" ON "sub_cde_checklist_items"("sub_cde_id", "step");

-- AddForeignKey
ALTER TABLE "sub_cde_checklist_items" ADD CONSTRAINT "sub_cde_checklist_items_sub_cde_id_fkey" FOREIGN KEY ("sub_cde_id") REFERENCES "sub_cdes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
