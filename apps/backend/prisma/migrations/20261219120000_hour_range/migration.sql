-- Replaces the Mañana/Tarde shift with an hour range (spec 008, FO-01).
-- Hand-written because the data must be converted before the old column is
-- dropped, and because Prisma cannot express the CHECK constraints.
--   MORNING   -> leave by 15:00 (latestEndMin = 900)
--   AFTERNOON -> enter from 12:00 (earliestStartMin = 720)
--   ANY       -> no limits

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "earliestStartMin" INTEGER,
ADD COLUMN     "latestEndMin" INTEGER;

-- Convert the stored shift
UPDATE "User" SET "latestEndMin" = 900 WHERE "preferredShift" = 'MORNING';
UPDATE "User" SET "earliestStartMin" = 720 WHERE "preferredShift" = 'AFTERNOON';

-- Range constraints
ALTER TABLE "User" ADD CONSTRAINT "User_hour_range_check" CHECK (
  ("earliestStartMin" IS NULL OR "earliestStartMin" BETWEEN 0 AND 1440)
  AND ("latestEndMin" IS NULL OR "latestEndMin" BETWEEN 0 AND 1440)
  AND ("earliestStartMin" IS NULL OR "latestEndMin" IS NULL OR "earliestStartMin" < "latestEndMin")
);

-- AlterTable
ALTER TABLE "User" DROP COLUMN "preferredShift";

-- DropEnum
DROP TYPE "Shift";
