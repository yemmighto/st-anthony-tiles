-- ─── Part A: SaleLine schema reshape ───
ALTER TABLE "sale_lines" DROP COLUMN IF EXISTS "soldAs";
ALTER TABLE "sale_lines" ADD COLUMN "soldCartons" INTEGER;
ALTER TABLE "sale_lines" ADD COLUMN "soldPieces" INTEGER;
ALTER TABLE "sale_lines" ADD COLUMN "piecePriceUsed" DECIMAL(14,2);

-- ─── Part B: Convert stock from cartons to integer pieces for piece-tracked variants ───
UPDATE inventory_balances ib
SET "onHandQty"   = floor(ib."onHandQty" * pv."piecesPerCarton"),
    "reservedQty" = floor(ib."reservedQty" * pv."piecesPerCarton"),
    "damagedQty"  = floor(ib."damagedQty" * pv."piecesPerCarton")
FROM product_variants pv
WHERE ib."productVariantId" = pv.id
  AND pv."piecesPerCarton" IS NOT NULL;

UPDATE stock_movements sm
SET "quantityDelta" = round(sm."quantityDelta" * pv."piecesPerCarton"),
    "beforeQty"     = round(sm."beforeQty" * pv."piecesPerCarton"),
    "afterQty"      = round(sm."afterQty" * pv."piecesPerCarton")
FROM product_variants pv
WHERE sm."productVariantId" = pv.id
  AND pv."piecesPerCarton" IS NOT NULL;
