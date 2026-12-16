-- AlterTable
ALTER TABLE "ContractRequest" ADD COLUMN "businessArea" TEXT NOT NULL DEFAULT '',
ADD COLUMN "approverEmail" TEXT,
ADD COLUMN "repEmail" TEXT NOT NULL DEFAULT '',
ADD COLUMN "invoiceEmail" TEXT NOT NULL DEFAULT '',
ADD COLUMN "smsPhone" TEXT NOT NULL DEFAULT '',
ADD COLUMN "billingPeriod" TEXT NOT NULL DEFAULT 'MONTH',
ADD COLUMN "totalPrice" INTEGER;

-- CreateTable
CREATE TABLE "ContractLogo" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractLogo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContractLogo_requestId_key" ON "ContractLogo"("requestId");

-- AddForeignKey
ALTER TABLE "ContractLogo" ADD CONSTRAINT "ContractLogo_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ContractRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
