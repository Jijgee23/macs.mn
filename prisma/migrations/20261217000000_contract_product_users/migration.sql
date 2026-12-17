-- AlterTable
ALTER TABLE "ContractRequest" ADD COLUMN "productUsers" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "ContractRequest" ADD COLUMN "productPeriods" TEXT[] DEFAULT ARRAY[]::TEXT[];
