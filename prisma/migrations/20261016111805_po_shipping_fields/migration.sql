-- DropForeignKey
ALTER TABLE "purchase_orders" DROP CONSTRAINT "purchase_orders_destinationLocationId_fkey";

-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN     "shippingAddress" TEXT,
ADD COLUMN     "shippingState" TEXT,
ALTER COLUMN "destinationLocationId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_destinationLocationId_fkey" FOREIGN KEY ("destinationLocationId") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
