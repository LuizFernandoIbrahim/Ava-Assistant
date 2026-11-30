-- CreateTable
CREATE TABLE "ResponseFeedback" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "userSub" TEXT NOT NULL,
    "messageTs" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResponseFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResponseFeedback_courseId_userSub_messageTs_key" ON "ResponseFeedback"("courseId", "userSub", "messageTs");

-- CreateIndex
CREATE INDEX "ResponseFeedback_courseId_idx" ON "ResponseFeedback"("courseId");

-- AddForeignKey
ALTER TABLE "ResponseFeedback" ADD CONSTRAINT "ResponseFeedback_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
