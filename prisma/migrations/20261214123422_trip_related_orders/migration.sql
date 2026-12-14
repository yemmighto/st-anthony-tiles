/*
  Trip → Order link moves from single FK (trips.relatedOrderId) to
  many-to-many via _TripRelatedOrders junction.

  Order matters: we must copy existing links into the junction BEFORE
  dropping relatedOrderId, otherwise the 2 currently-linked trips lose
  their order reference.
*/

-- 1. CreateTable junction
CREATE TABLE "_TripRelatedOrders" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TripRelatedOrders_AB_pkey" PRIMARY KEY ("A","B")
);

-- 2. CreateIndex on Trip side (A = orderId, B = tripId per Prisma implicit M2M)
CREATE INDEX "_TripRelatedOrders_B_index" ON "_TripRelatedOrders"("B");

-- 3. AddForeignKey both sides
ALTER TABLE "_TripRelatedOrders"
  ADD CONSTRAINT "_TripRelatedOrders_A_fkey"
  FOREIGN KEY ("A") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_TripRelatedOrders"
  ADD CONSTRAINT "_TripRelatedOrders_B_fkey"
  FOREIGN KEY ("B") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. BACKFILL existing single-order links into the junction
--    (must run before dropping relatedOrderId)
INSERT INTO "_TripRelatedOrders" ("A", "B")
SELECT "relatedOrderId", "id"
FROM "trips"
WHERE "relatedOrderId" IS NOT NULL;

-- 5. DropForeignKey — old single-FK constraint
ALTER TABLE "trips" DROP CONSTRAINT "trips_relatedOrderId_fkey";

-- 6. DropColumn — old single-FK column
ALTER TABLE "trips" DROP COLUMN "relatedOrderId";
