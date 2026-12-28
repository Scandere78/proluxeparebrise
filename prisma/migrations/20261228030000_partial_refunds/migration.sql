-- Un remboursement peut être partiel, et se relit chez Stripe : on garde la somme rendue, pas un identifiant.
ALTER TABLE "Order" DROP COLUMN "stripeRefundId",
ADD COLUMN     "refundedCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "refundTry" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "refundFailedAt" TIMESTAMP(3),
ADD COLUMN     "confirmedAt" TIMESTAMP(3);

UPDATE "Order" SET "refundedCents" = "totalCents" WHERE "refundedAt" IS NOT NULL;
UPDATE "Order" SET "confirmedAt" = "paidAt" WHERE "paidAt" IS NOT NULL;
