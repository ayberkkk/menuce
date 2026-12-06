-- AlterTable
ALTER TABLE "Restaurant" ADD COLUMN     "paidUntil" TIMESTAMP(3),
ADD COLUMN     "trialEndsAt" TIMESTAMP(3) NOT NULL DEFAULT (now() + '7 days'::interval);
