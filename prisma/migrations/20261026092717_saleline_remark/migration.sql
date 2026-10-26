-- AlterTable
ALTER TABLE "sale_lines" ADD COLUMN     "remark" TEXT;

-- CreateIndex
CREATE INDEX "sale_lines_remark_idx" ON "sale_lines"("remark");
