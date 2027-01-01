-- AlterTable: P3 privacy rules & DM settings
ALTER TABLE "User" ADD COLUMN "whoCanFriend" TEXT NOT NULL DEFAULT 'everyone';
ALTER TABLE "User" ADD COLUMN "whoCanDm" TEXT NOT NULL DEFAULT 'everyone';

ALTER TABLE "Channel" ADD COLUMN "ownerId" TEXT;

ALTER TABLE "ChannelMember" ADD COLUMN "muted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ChannelMember" ADD COLUMN "hidden" BOOLEAN NOT NULL DEFAULT false;
