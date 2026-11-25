-- AlterTable
ALTER TABLE "users" ALTER COLUMN "permissions" SET DEFAULT 7,
ALTER COLUMN "permissions" SET DATA TYPE BIGINT;

-- SPEC R300, R303: the catalog now names permissions by domain (course
-- slides). Convert the existing masks, bit by bit:
--   old bit 0 DATA_READ    → new bit 0 COMPANY_READ               (same bit)
--   old bit 1 DATA_WRITE   → new bits 1 COMPANY_WRITE + 2 PROFILE_WRITE (2 + 4 = 6)
--   old bit 3 USERS_READ   → new bit 3 USER_READ                  (same bit)
--   old bit 4 USERS_MANAGE → new bit 4 USER_MANAGE                (same bit)
-- (old bit 2 was already cleared by roles_split.) 1 + 8 + 16 = 25.
-- So user 3 → 7, admin 27 → 31, demo 1 → 1, suspended 0 → 0.
UPDATE "users"
SET "permissions" = ("permissions" & 25)
  | (CASE WHEN "permissions" & 2 <> 0 THEN 6 ELSE 0 END);
