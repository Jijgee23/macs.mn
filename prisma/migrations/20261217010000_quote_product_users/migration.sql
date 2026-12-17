-- AlterTable
ALTER TABLE "QuoteRequest" ADD COLUMN "productUsers" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "QuoteRequest" ADD COLUMN "productPeriods" TEXT[] DEFAULT ARRAY[]::TEXT[];
