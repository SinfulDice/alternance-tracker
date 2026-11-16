-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('APPRENTICESHIP', 'PROFESSIONALIZATION');

-- CreateTable
CREATE TABLE "job_offers" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "url" VARCHAR(500),
    "description" VARCHAR(20000),
    "contract_type" "ContractType",
    "location" VARCHAR(100),
    "published_at" DATE,
    "source" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_offers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_offers_url_key" ON "job_offers"("url");

-- CreateIndex
CREATE INDEX "job_offers_company_id_idx" ON "job_offers"("company_id");

-- CreateIndex
CREATE INDEX "job_offers_created_at_idx" ON "job_offers"("created_at");

-- AddForeignKey
ALTER TABLE "job_offers" ADD CONSTRAINT "job_offers_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
