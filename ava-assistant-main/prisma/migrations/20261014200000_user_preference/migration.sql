-- CreateTable
CREATE TABLE "UserPreference" (
    "id" TEXT NOT NULL,
    "userSub" TEXT NOT NULL,
    "fontScale" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "narration" BOOLEAN NOT NULL DEFAULT false,
    "vlibras" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserPreference_userSub_key" ON "UserPreference"("userSub");
