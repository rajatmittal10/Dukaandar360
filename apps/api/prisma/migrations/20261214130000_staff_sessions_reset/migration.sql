-- Access tokens issued before this moment are refused (set when a password is changed).
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sessionsResetAt" TIMESTAMP(3);
