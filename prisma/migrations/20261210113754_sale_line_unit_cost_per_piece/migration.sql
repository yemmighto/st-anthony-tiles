-- Piece-era sale lines stored unitCostSnapshot as PER-CARTON while
-- quantity is PER-PIECE. This makes (quantity * unitCostSnapshot) = 7x
-- the true COGS for a 7-piece carton. Fix by dividing unitCostSnapshot
-- by piecesPerCartonSnap so it becomes PER-PIECE.
--
-- Only affects piece-era sales (piecesPerCartonSnap IS NOT NULL).
-- Legacy carton sales (piecesPerCartonSnap IS NULL) are unaffected.

UPDATE "sale_lines"
SET "unitCostSnapshot" = "unitCostSnapshot" / "piecesPerCartonSnap"
WHERE "piecesPerCartonSnap" IS NOT NULL
  AND "piecesPerCartonSnap" > 0
  AND "unitCostSnapshot" IS NOT NULL;
