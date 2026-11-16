-- CreateEnum
CREATE TYPE "CompanySize" AS ENUM ('TPE', 'PME', 'ETI', 'GE');

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "sector" VARCHAR(100),
    "city" VARCHAR(100),
    "website" VARCHAR(500),
    "size" "CompanySize",
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "companies_city_idx" ON "companies"("city");

-- Added by hand (SPEC R66): two companies cannot share the same name,
-- ignoring letter case ("Acme" = "acme"). Prisma cannot express an index
-- on an expression, so it lives only in this SQL file.
CREATE UNIQUE INDEX "companies_name_lower_key" ON "companies" (lower("name"));
