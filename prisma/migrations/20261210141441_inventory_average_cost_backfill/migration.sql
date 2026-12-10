-- Backfill averageCost for piece-tracked variants where it was never set.
--
-- Root cause: /api/inventory/opening called postStockMovement WITHOUT
-- unitCost, so the WAC update branch (which requires unitCost != null)
-- never ran. Result: opening stock left averageCost = 0, and every
-- subsequent receipt then computed WAC from a 0 baseline.
--
-- Fix: for piece-tracked variants with stock on hand and zero WAC,
-- seed from the variant's current purchaseCost / piecesPerCarton.
-- This is correct for opening-stock-only histories. If a variant had
-- multiple purchases at different costs before this fix, WAC will be
-- approximate until the next receipt recomputes it from real inputs.

UPDATE inventory_balances ib
SET "averageCost" = ROUND(pv."purchaseCost" / pv."piecesPerCarton", 2)
FROM product_variants pv
WHERE ib."productVariantId" = pv.id
  AND pv."piecesPerCarton" IS NOT NULL
  AND pv."piecesPerCarton" > 0
  AND pv."purchaseCost" IS NOT NULL
  AND pv."purchaseCost" > 0
  AND ib."averageCost" = 0
  AND ib."onHandQty" > 0;
