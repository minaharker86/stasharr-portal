-- CreateTable
CREATE TABLE "StudioIndex" (
    "providerKey" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortName" TEXT NOT NULL,
    "imageUrl" TEXT,
    "parentStudioId" TEXT,
    "parentStudioName" TEXT,
    "childStudios" JSONB NOT NULL DEFAULT '[]',
    "isFavorite" BOOLEAN NOT NULL DEFAULT false,
    "sceneCount" INTEGER NOT NULL,
    "catalogCreatedAt" TIMESTAMP(3),
    "catalogUpdatedAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioIndex_pkey" PRIMARY KEY ("providerKey","id")
);

-- CreateIndex
CREATE INDEX "StudioIndex_providerKey_sortName_id_idx" ON "StudioIndex"("providerKey", "sortName", "id");

