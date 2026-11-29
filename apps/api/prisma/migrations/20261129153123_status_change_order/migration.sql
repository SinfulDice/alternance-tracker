-- DropIndex
DROP INDEX "status_changes_application_id_at_idx";

-- AlterTable
ALTER TABLE "status_changes" ADD COLUMN     "seq" SERIAL NOT NULL;

-- CreateIndex
CREATE INDEX "status_changes_application_id_seq_idx" ON "status_changes"("application_id", "seq");
