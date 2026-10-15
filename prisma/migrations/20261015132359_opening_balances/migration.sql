-- AlterTable
ALTER TABLE "customer_payment_allocations" ADD COLUMN     "openingBalanceId" TEXT,
ALTER COLUMN "saleId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "unallocatedCredit" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "supplier_payment_allocations" ADD COLUMN     "openingBalanceId" TEXT,
ALTER COLUMN "goodsReceiptId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "suppliers" ADD COLUMN     "unallocatedCredit" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "customer_opening_balances" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "asOfDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_opening_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_opening_balances" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "asOfDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_opening_balances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "customer_opening_balances_businessId_customerId_idx" ON "customer_opening_balances"("businessId", "customerId");

-- CreateIndex
CREATE INDEX "customer_opening_balances_customerId_idx" ON "customer_opening_balances"("customerId");

-- CreateIndex
CREATE INDEX "supplier_opening_balances_businessId_supplierId_idx" ON "supplier_opening_balances"("businessId", "supplierId");

-- CreateIndex
CREATE INDEX "supplier_opening_balances_supplierId_idx" ON "supplier_opening_balances"("supplierId");

-- CreateIndex
CREATE INDEX "customer_payment_allocations_openingBalanceId_idx" ON "customer_payment_allocations"("openingBalanceId");

-- CreateIndex
CREATE INDEX "supplier_payment_allocations_openingBalanceId_idx" ON "supplier_payment_allocations"("openingBalanceId");

-- AddForeignKey
ALTER TABLE "customer_payment_allocations" ADD CONSTRAINT "customer_payment_allocations_openingBalanceId_fkey" FOREIGN KEY ("openingBalanceId") REFERENCES "customer_opening_balances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "supplier_payment_allocations_openingBalanceId_fkey" FOREIGN KEY ("openingBalanceId") REFERENCES "supplier_opening_balances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_opening_balances" ADD CONSTRAINT "customer_opening_balances_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_opening_balances" ADD CONSTRAINT "customer_opening_balances_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_opening_balances" ADD CONSTRAINT "customer_opening_balances_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_opening_balances" ADD CONSTRAINT "supplier_opening_balances_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_opening_balances" ADD CONSTRAINT "supplier_opening_balances_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_opening_balances" ADD CONSTRAINT "supplier_opening_balances_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
