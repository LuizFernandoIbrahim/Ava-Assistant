-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "fileData" BYTEA,
ADD COLUMN     "studentCanDownload" BOOLEAN NOT NULL DEFAULT false;