-- SPEC R131, R135-R137: refresh tokens are grouped in families (one per login),
-- and a used token is kept (used_at) so that a replay can be recognised.

-- AlterTable
-- Added in three steps because the table may already hold sessions:
-- 1. the column is nullable at first;
ALTER TABLE "refresh_tokens" ADD COLUMN     "family_id" UUID,
ADD COLUMN     "used_at" TIMESTAMP(3);

-- 2. each existing session becomes the first token of its own family
--    (same rule as `openSession`: the family takes the id of its first session);
UPDATE "refresh_tokens" SET "family_id" = "id";

-- 3. then the column becomes required.
ALTER TABLE "refresh_tokens" ALTER COLUMN "family_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");
