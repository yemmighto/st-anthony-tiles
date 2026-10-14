-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "salesReversalSeq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "sales_reversals" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "originalSaleId" TEXT NOT NULL,
    "reversalNumber" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "totalReversed" DECIMAL(14,2) NOT NULL,
    "paidReversed" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "creditIssued" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_reversals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sales_reversals_originalSaleId_key" ON "sales_reversals"("originalSaleId");

-- CreateIndex
CREATE UNIQUE INDEX "sales_reversals_reversalNumber_key" ON "sales_reversals"("reversalNumber");

-- CreateIndex
CREATE INDEX "sales_reversals_businessId_createdAt_idx" ON "sales_reversals"("businessId", "createdAt");

-- AddForeignKey
ALTER TABLE "sales_reversals" ADD CONSTRAINT "sales_reversals_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_reversals" ADD CONSTRAINT "sales_reversals_originalSaleId_fkey" FOREIGN KEY ("originalSaleId") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_reversals" ADD CONSTRAINT "sales_reversals_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
