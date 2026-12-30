-- AlterEnum
ALTER TYPE "ChannelType" ADD VALUE 'VOICE';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "statusText" TEXT;
ALTER TABLE "User" ADD COLUMN "activityType" TEXT;
ALTER TABLE "User" ADD COLUMN "activityText" TEXT;
