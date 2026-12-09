-- GoodsReceiptLine moves from carton semantics to piece semantics for
-- piece-tracked variants (piecesPerCarton set). Legacy variants unchanged.

-- 1. Widen unitCost so cartonCost / ppc preserves precision
ALTER TABLE "goods_receipt_lines"
  ALTER COLUMN "unitCost" TYPE DECIMAL(18, 6);

-- 2. Snapshot piecesPerCarton for historical accuracy
ALTER TABLE "goods_receipt_lines"
  ADD COLUMN "piecesPerCartonSnap" INTEGER;

-- 3. Convert existing receipt lines for piece-tracked variants
UPDATE "goods_receipt_lines" grl
SET "acceptedQty"          = grl."acceptedQty" * pv."piecesPerCarton",
    "damagedQty"           = grl."damagedQty"  * pv."piecesPerCarton",
    "unitCost"             = grl."unitCost"    / pv."piecesPerCarton",
    "piecesPerCartonSnap"  = pv."piecesPerCarton"
FROM "product_variants" pv
WHERE grl."productVariantId" = pv.id
  AND pv."piecesPerCarton" IS NOT NULL;
