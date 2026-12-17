-- CreateTable
CREATE TABLE "ContractDraft" (
    "requestId" TEXT NOT NULL,
    "values" JSONB NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractDraft_pkey" PRIMARY KEY ("requestId")
);
