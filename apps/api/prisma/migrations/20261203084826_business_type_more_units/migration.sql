-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('GENERAL_STORE', 'PHARMACY', 'HARDWARE', 'CLOTHING', 'ELECTRONICS', 'STATIONERY', 'COSMETICS', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Unit" ADD VALUE 'METER';
ALTER TYPE "Unit" ADD VALUE 'FOOT';
ALTER TYPE "Unit" ADD VALUE 'PAIR';
ALTER TYPE "Unit" ADD VALUE 'SET';
ALTER TYPE "Unit" ADD VALUE 'ROLL';
ALTER TYPE "Unit" ADD VALUE 'BAG';
ALTER TYPE "Unit" ADD VALUE 'BOTTLE';
ALTER TYPE "Unit" ADD VALUE 'STRIP';
ALTER TYPE "Unit" ADD VALUE 'TABLET';

-- AlterTable
ALTER TABLE "Shop" ADD COLUMN     "businessType" "BusinessType" NOT NULL DEFAULT 'OTHER';
