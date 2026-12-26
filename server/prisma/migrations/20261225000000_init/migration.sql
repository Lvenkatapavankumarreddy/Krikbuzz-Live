-- CreateEnum
CREATE TYPE "Role" AS ENUM ('fan', 'admin');
CREATE TYPE "MatchStatus" AS ENUM ('LIVE', 'PAUSED', 'COMPLETED', 'SCHEDULED');
CREATE TYPE "InningsStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');
CREATE TYPE "ExtraType" AS ENUM ('WIDE', 'NO_BALL');
CREATE TYPE "PredictionStatus" AS ENUM ('PENDING', 'SCORED');
CREATE TYPE "CommentarySource" AS ENUM ('PENDING', 'AI', 'FALLBACK');
CREATE TYPE "AIJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'fan',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "team1" TEXT NOT NULL,
    "team2" TEXT NOT NULL,
    "team1Code" TEXT NOT NULL,
    "team2Code" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'T20',
    "maxOvers" INTEGER NOT NULL DEFAULT 20,
    "venue" TEXT NOT NULL DEFAULT 'Krikbuzz International Stadium',
    "status" "MatchStatus" NOT NULL DEFAULT 'LIVE',
    "currentInnings" INTEGER NOT NULL DEFAULT 1,
    "currentCycle" INTEGER NOT NULL DEFAULT 1,
    "latestSeq" INTEGER NOT NULL DEFAULT 0,
    "winner" TEXT,
    "resultText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "players" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "team" TEXT NOT NULL,
    "teamCode" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'ALL_ROUNDER',
    "battingOrder" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "innings" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "battingTeam" TEXT NOT NULL,
    "bowlingTeam" TEXT NOT NULL,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "wickets" INTEGER NOT NULL DEFAULT 0,
    "legalBalls" INTEGER NOT NULL DEFAULT 0,
    "extras" INTEGER NOT NULL DEFAULT 0,
    "wides" INTEGER NOT NULL DEFAULT 0,
    "noBalls" INTEGER NOT NULL DEFAULT 0,
    "target" INTEGER,
    "status" "InningsStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "strikerId" TEXT,
    "nonStrikerId" TEXT,
    "currentBowlerId" TEXT,
    "nextBatterIndex" INTEGER NOT NULL DEFAULT 2,
    "lastOverBowlerId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "innings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "balls" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "inningsId" TEXT NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "ball" INTEGER NOT NULL,
    "isLegal" BOOLEAN NOT NULL DEFAULT true,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "extras" INTEGER NOT NULL DEFAULT 0,
    "extraType" "ExtraType",
    "totalRuns" INTEGER NOT NULL DEFAULT 0,
    "wicket" BOOLEAN NOT NULL DEFAULT false,
    "dismissalType" TEXT,
    "batterId" TEXT NOT NULL,
    "bowlerId" TEXT NOT NULL,
    "nonStrikerId" TEXT,
    "scoreSnapshot" TEXT NOT NULL,
    "commentary" TEXT,
    "commentarySource" "CommentarySource" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "balls_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "predictions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "innings" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "bucket" TEXT NOT NULL,
    "actualBucket" TEXT,
    "actualRuns" INTEGER,
    "points" INTEGER NOT NULL DEFAULT 0,
    "status" "PredictionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scoredAt" TIMESTAMP(3),
    CONSTRAINT "predictions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "chat_messages" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "moderationStatus" TEXT NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "moderation_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "textPreview" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'AI',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "moderation_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "leaderboards" (
    "userId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "correctPredictions" INTEGER NOT NULL DEFAULT 0,
    "totalPredictions" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "leaderboards_pkey" PRIMARY KEY ("userId","matchId")
);

CREATE TABLE "ai_jobs" (
    "id" TEXT NOT NULL,
    "ballId" TEXT NOT NULL,
    "status" "AIJobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ai_jobs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "innings_summaries" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "inningsId" TEXT NOT NULL,
    "highlights" TEXT[],
    "summaryText" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'FALLBACK',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "innings_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "players_name_team_key" ON "players"("name", "team");
CREATE INDEX "players_team_idx" ON "players"("team");
CREATE UNIQUE INDEX "innings_matchId_cycleId_inningsNumber_key" ON "innings"("matchId", "cycleId", "inningsNumber");
CREATE INDEX "innings_matchId_cycleId_idx" ON "innings"("matchId", "cycleId");
CREATE UNIQUE INDEX "balls_matchId_seq_key" ON "balls"("matchId", "seq");
CREATE INDEX "balls_matchId_seq_idx" ON "balls"("matchId", "seq");
CREATE INDEX "balls_matchId_cycleId_inningsId_idx" ON "balls"("matchId", "cycleId", "inningsId");
CREATE INDEX "balls_inningsId_over_idx" ON "balls"("inningsId", "over");
CREATE UNIQUE INDEX "predictions_userId_matchId_cycleId_innings_over_key" ON "predictions"("userId", "matchId", "cycleId", "innings", "over");
CREATE INDEX "predictions_matchId_cycleId_innings_over_status_idx" ON "predictions"("matchId", "cycleId", "innings", "over", "status");
CREATE INDEX "chat_messages_matchId_createdAt_idx" ON "chat_messages"("matchId", "createdAt");
CREATE INDEX "moderation_logs_matchId_createdAt_idx" ON "moderation_logs"("matchId", "createdAt");
CREATE INDEX "leaderboards_matchId_points_idx" ON "leaderboards"("matchId", "points" DESC);
CREATE UNIQUE INDEX "ai_jobs_ballId_key" ON "ai_jobs"("ballId");
CREATE INDEX "ai_jobs_status_idx" ON "ai_jobs"("status");
CREATE UNIQUE INDEX "innings_summaries_inningsId_key" ON "innings_summaries"("inningsId");
CREATE UNIQUE INDEX "innings_summaries_matchId_cycleId_inningsNumber_key" ON "innings_summaries"("matchId", "cycleId", "inningsNumber");

-- AddForeignKey
ALTER TABLE "innings" ADD CONSTRAINT "innings_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "balls" ADD CONSTRAINT "balls_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "balls" ADD CONSTRAINT "balls_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "innings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "balls" ADD CONSTRAINT "balls_batterId_fkey" FOREIGN KEY ("batterId") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "balls" ADD CONSTRAINT "balls_bowlerId_fkey" FOREIGN KEY ("bowlerId") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "balls" ADD CONSTRAINT "balls_nonStrikerId_fkey" FOREIGN KEY ("nonStrikerId") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "moderation_logs" ADD CONSTRAINT "moderation_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "moderation_logs" ADD CONSTRAINT "moderation_logs_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "leaderboards" ADD CONSTRAINT "leaderboards_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "leaderboards" ADD CONSTRAINT "leaderboards_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ai_jobs" ADD CONSTRAINT "ai_jobs_ballId_fkey" FOREIGN KEY ("ballId") REFERENCES "balls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "innings_summaries" ADD CONSTRAINT "innings_summaries_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "innings_summaries" ADD CONSTRAINT "innings_summaries_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "innings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
