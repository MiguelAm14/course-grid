-- AlterTable
ALTER TABLE "User" ADD COLUMN     "planId" UUID;

-- CreateIndex
CREATE INDEX "User_planId_idx" ON "User"("planId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AcademicPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- FR-019 backfill (spec 010): an account with data of plan "1" keeps plan "1";
-- otherwise an account whose data belongs to a single career gets that career;
-- every other account stays NULL and picks one on its next sign-in.
-- The hour range is not data of a career.
WITH user_plans AS (
  SELECT a."userId" AS user_id, s."planId" AS plan_id
  FROM "ApprovedSubject" a
  JOIN "Subject" s ON s."id" = a."subjectId"
  UNION
  SELECT x."userId", s."planId"
  FROM "SubjectSelection" x
  JOIN "Subject" s ON s."id" = x."subjectId"
  UNION
  SELECT x."userId", s."planId"
  FROM "ProfessorExclusion" x
  JOIN "Subject" s ON s."id" = x."subjectId"
  UNION
  SELECT sc."userId", s."planId"
  FROM "SavedSchedule" sc
  JOIN "SavedScheduleItem" i ON i."savedScheduleId" = sc."id"
  JOIN "CourseOffering" o ON o."id" = i."offeringId"
  JOIN "Subject" s ON s."id" = o."subjectId"
), chosen AS (
  SELECT
    up.user_id,
    CASE
      WHEN bool_or(p."code" = '1')
        THEN (array_agg(p."id") FILTER (WHERE p."code" = '1'))[1]
      WHEN count(DISTINCT up.plan_id) = 1
        THEN (array_agg(up.plan_id))[1]
    END AS plan_id
  FROM user_plans up
  JOIN "AcademicPlan" p ON p."id" = up.plan_id
  GROUP BY up.user_id
)
UPDATE "User" u
SET "planId" = c.plan_id
FROM chosen c
WHERE c.user_id = u."id" AND c.plan_id IS NOT NULL;
