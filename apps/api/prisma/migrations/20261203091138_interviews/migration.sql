-- CreateEnum
CREATE TYPE "InterviewType" AS ENUM ('phone', 'video', 'on_site');

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "permissions" SET DEFAULT 2023;

-- CreateTable
CREATE TABLE "interviews" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "type" "InterviewType" NOT NULL,
    "interviewer" VARCHAR(200),
    "location" VARCHAR(500),
    "preparation" VARCHAR(5000),
    "report" VARCHAR(5000),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "interviews_user_id_scheduled_at_idx" ON "interviews"("user_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "interviews_application_id_scheduled_at_idx" ON "interviews"("application_id", "scheduled_at");

-- AddForeignKey
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SPEC R205, R301: new bits 9 and 10 for the interviews module.
-- Whoever could read applications can now read interviews (512);
-- whoever could write applications can now write them (1024).
-- So demo 161 → 673, user 487 → 2023, admin 511 → 2047, suspended 0 → 0.
UPDATE "users"
SET "permissions" = "permissions"
  | (CASE WHEN "permissions" & 128 <> 0 THEN 512 ELSE 0 END)
  | (CASE WHEN "permissions" & 256 <> 0 THEN 1024 ELSE 0 END);
