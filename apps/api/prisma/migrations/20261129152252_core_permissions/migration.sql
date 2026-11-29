-- AlterTable
ALTER TABLE "users" ALTER COLUMN "permissions" SET DEFAULT 487;

-- SPEC R205, R301: new bits 5-8 for the offers and applications modules.
-- Whoever could read companies can now read offers (32) and applications (128);
-- whoever could write companies can now write them (64 + 256).
-- So demo 1 → 161, user 7 → 487, admin 31 → 511, suspended 0 → 0.
UPDATE "users"
SET "permissions" = "permissions"
  | (CASE WHEN "permissions" & 1 <> 0 THEN 160 ELSE 0 END)
  | (CASE WHEN "permissions" & 2 <> 0 THEN 320 ELSE 0 END);
