ALTER TABLE "Order" ADD COLUMN "pickedUpAt" TIMESTAMP(3);
CREATE INDEX "Order_pickedUpAt_idx" ON "Order"("pickedUpAt");
