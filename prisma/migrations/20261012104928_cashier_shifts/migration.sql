-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "shiftSeq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "cashier_shifts" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "cashierId" TEXT NOT NULL,
    "shiftNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "openingCash" DECIMAL(14,2) NOT NULL,
    "expectedClosingCash" DECIMAL(14,2),
    "actualClosingCash" DECIMAL(14,2),
    "variance" DECIMAL(14,2),
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "reviewNotes" TEXT,
    "reviewAction" TEXT,
    "openNotes" TEXT,
    "closeNotes" TEXT,

    CONSTRAINT "cashier_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cashier_shifts_shiftNumber_key" ON "cashier_shifts"("shiftNumber");

-- CreateIndex
CREATE INDEX "cashier_shifts_businessId_openedAt_idx" ON "cashier_shifts"("businessId", "openedAt");

-- CreateIndex
CREATE INDEX "cashier_shifts_locationId_status_idx" ON "cashier_shifts"("locationId", "status");

-- CreateIndex
CREATE INDEX "cashier_shifts_cashierId_status_idx" ON "cashier_shifts"("cashierId", "status");

-- AddForeignKey
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_cashierId_fkey" FOREIGN KEY ("cashierId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
