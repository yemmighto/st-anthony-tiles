-- StockTransferLine quantities move from carton semantics to piece
-- semantics for piece-tracked variants (mirrors SaleLine, GoodsReceiptLine).
-- No data conversion needed — zero existing transfer lines at time of this
-- migration (verified before deploy).

ALTER TABLE "stock_transfer_lines" ADD COLUMN "piecesPerCartonSnap" INTEGER;
