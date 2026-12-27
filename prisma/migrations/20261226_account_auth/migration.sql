-- AlterTable
ALTER TABLE "EvalUser" ADD COLUMN     "email" TEXT,
ADD COLUMN     "passwordHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "EvalUser_email_key" ON "EvalUser"("email");

