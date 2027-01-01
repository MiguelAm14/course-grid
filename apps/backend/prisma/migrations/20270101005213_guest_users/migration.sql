-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isGuest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "googleId" DROP NOT NULL,
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "name" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "User_isGuest_lastSeenAt_idx" ON "User"("isGuest", "lastSeenAt");

-- Prisma cannot express CHECK constraints, so this is manual SQL: only guests
-- may lack a Google identity (spec 011, data-model.md).
ALTER TABLE "User" ADD CONSTRAINT "User_identity_check"
  CHECK ("isGuest" OR ("googleId" IS NOT NULL AND "email" IS NOT NULL AND "name" IS NOT NULL));
