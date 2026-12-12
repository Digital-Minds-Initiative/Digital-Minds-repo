-- CreateEnum
CREATE TYPE "QuestMetric" AS ENUM ('POINTS_EARNED', 'ACTIVITY_COUNT');

-- CreateTable
CREATE TABLE "Quest" (
    "id" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "metric" "QuestMetric" NOT NULL,
    "target" INTEGER NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "rewardBadgeKey" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Quest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestCompletion" (
    "id" UUID NOT NULL,
    "questId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Quest_clubId_idx" ON "Quest"("clubId");

-- CreateIndex
CREATE INDEX "QuestCompletion_membershipId_idx" ON "QuestCompletion"("membershipId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestCompletion_questId_membershipId_key" ON "QuestCompletion"("questId", "membershipId");

-- AddForeignKey
ALTER TABLE "Quest" ADD CONSTRAINT "Quest_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quest" ADD CONSTRAINT "Quest_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestCompletion" ADD CONSTRAINT "QuestCompletion_questId_fkey" FOREIGN KEY ("questId") REFERENCES "Quest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written constraints (docs/adr/0037-quests.md).
ALTER TABLE "Quest" ADD CONSTRAINT "Quest_target_check" CHECK ("target" BETWEEN 1 AND 100000);
ALTER TABLE "Quest" ADD CONSTRAINT "Quest_window_check" CHECK ("endsOn" >= "startsOn");
ALTER TABLE "Quest" ADD CONSTRAINT "Quest_title_check" CHECK (btrim("title") <> '');
