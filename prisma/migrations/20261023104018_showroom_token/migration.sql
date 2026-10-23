/*
  Warnings:

  - A unique constraint covering the columns `[showroomToken]` on the table `businesses` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "showroomToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "businesses_showroomToken_key" ON "businesses"("showroomToken");
