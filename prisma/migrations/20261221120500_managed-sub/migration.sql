-- AlterTable
ALTER TABLE "EvalUser" ADD COLUMN     "managedSub" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "EvalUser_managedSub_key" ON "EvalUser"("managedSub");

