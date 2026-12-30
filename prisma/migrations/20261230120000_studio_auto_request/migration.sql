-- CreateEnum
CREATE TYPE "AutoRequestSceneStatus" AS ENUM ('PENDING', 'REQUESTED', 'SKIPPED', 'FAILED');

-- CreateTable
CREATE TABLE "StudioAutoRequest" (
    "providerKey" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "maxPerDay" INTEGER NOT NULL,
    "enabledAt" TIMESTAMP(3) NOT NULL,
    "discoveredUntil" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioAutoRequest_pkey" PRIMARY KEY ("providerKey","studioId")
);

-- CreateTable
CREATE TABLE "AutoRequestScene" (
    "providerKey" TEXT NOT NULL,
    "sceneId" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "status" "AutoRequestSceneStatus" NOT NULL DEFAULT 'PENDING',
    "catalogCreatedAt" TIMESTAMP(3) NOT NULL,
    "attemptedAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),
    "requestedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutoRequestScene_pkey" PRIMARY KEY ("providerKey","sceneId")
);

-- CreateIndex
CREATE INDEX "AutoRequestScene_providerKey_studioId_status_catalogCreated_idx" ON "AutoRequestScene"("providerKey", "studioId", "status", "catalogCreatedAt");

-- AddForeignKey
ALTER TABLE "AutoRequestScene" ADD CONSTRAINT "AutoRequestScene_providerKey_studioId_fkey" FOREIGN KEY ("providerKey", "studioId") REFERENCES "StudioAutoRequest"("providerKey", "studioId") ON DELETE CASCADE ON UPDATE CASCADE;
