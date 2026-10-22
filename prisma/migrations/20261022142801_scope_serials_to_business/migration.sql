/*
  Warnings:

  - A unique constraint covering the columns `[businessId,shiftNumber]` on the table `cashier_shifts` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,reference]` on the table `expenses` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,receiptNumber]` on the table `goods_receipts` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,orderNumber]` on the table `orders` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,orderNumber]` on the table `purchase_orders` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,returnNumber]` on the table `returns` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,invoiceNumber]` on the table `sales` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,reversalNumber]` on the table `sales_reversals` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,reference]` on the table `stock_counts` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,transferNumber]` on the table `stock_transfers` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[businessId,reference]` on the table `supplier_returns` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "cashier_shifts_shiftNumber_key";

-- DropIndex
DROP INDEX "expenses_reference_key";

-- DropIndex
DROP INDEX "goods_receipts_receiptNumber_key";

-- DropIndex
DROP INDEX "orders_orderNumber_key";

-- DropIndex
DROP INDEX "purchase_orders_orderNumber_key";

-- DropIndex
DROP INDEX "returns_returnNumber_key";

-- DropIndex
DROP INDEX "sales_invoiceNumber_key";

-- DropIndex
DROP INDEX "sales_reversals_reversalNumber_key";

-- DropIndex
DROP INDEX "stock_counts_reference_key";

-- DropIndex
DROP INDEX "stock_transfers_transferNumber_key";

-- DropIndex
DROP INDEX "supplier_returns_reference_key";

-- CreateIndex
CREATE UNIQUE INDEX "cashier_shifts_businessId_shiftNumber_key" ON "cashier_shifts"("businessId", "shiftNumber");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_businessId_reference_key" ON "expenses"("businessId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipts_businessId_receiptNumber_key" ON "goods_receipts"("businessId", "receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "orders_businessId_orderNumber_key" ON "orders"("businessId", "orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_businessId_orderNumber_key" ON "purchase_orders"("businessId", "orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "returns_businessId_returnNumber_key" ON "returns"("businessId", "returnNumber");

-- CreateIndex
CREATE UNIQUE INDEX "sales_businessId_invoiceNumber_key" ON "sales"("businessId", "invoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "sales_reversals_businessId_reversalNumber_key" ON "sales_reversals"("businessId", "reversalNumber");

-- CreateIndex
CREATE UNIQUE INDEX "stock_counts_businessId_reference_key" ON "stock_counts"("businessId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_businessId_transferNumber_key" ON "stock_transfers"("businessId", "transferNumber");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_returns_businessId_reference_key" ON "supplier_returns"("businessId", "reference");
