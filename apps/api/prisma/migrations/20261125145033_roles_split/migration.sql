-- AlterTable
ALTER TABLE "users" ALTER COLUMN "permissions" SET DEFAULT 3;

-- SPEC R303: the permissions are now declared by their context, and the bits
-- of contexts that do not exist yet (2 documents, 5 insights, 6 sharing) are
-- only reserved. Clear them from the existing accounts: 4 + 32 + 64 = 100.
-- user 7 becomes 3, admin 127 becomes 27; demo (1) and suspended (0) stay.
UPDATE "users" SET "permissions" = "permissions" & ~100;
