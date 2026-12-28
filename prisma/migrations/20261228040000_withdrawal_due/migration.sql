-- Une rétractation reste à régler jusqu'au remboursement qui la suit, même si une somme avait déjà été rendue avant.
ALTER TABLE "Order" ADD COLUMN     "withdrawalDue" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Order" SET "withdrawalDue" = true WHERE "withdrawnAt" IS NOT NULL AND "refundedAt" IS NULL AND "refundedCents" = 0;
