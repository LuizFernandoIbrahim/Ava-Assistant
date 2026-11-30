-- CreateTable
CREATE TABLE "UsageStat" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "userSub" TEXT NOT NULL,
    "userName" TEXT,
    "role" "Role" NOT NULL,
    "promptCount" INTEGER NOT NULL DEFAULT 0,
    "accessCount" INTEGER NOT NULL DEFAULT 0,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsageStat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UsageStat_courseId_userSub_key" ON "UsageStat"("courseId", "userSub");

-- AddForeignKey
ALTER TABLE "UsageStat" ADD CONSTRAINT "UsageStat_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
