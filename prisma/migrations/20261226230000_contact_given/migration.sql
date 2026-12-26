-- Coordonnées données pour cette demande, sans toucher à la fiche du client.
ALTER TABLE "Order" ADD COLUMN "contactName" TEXT NOT NULL DEFAULT '', ADD COLUMN "contactEmail" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Appointment" ADD COLUMN "contactName" TEXT NOT NULL DEFAULT '', ADD COLUMN "contactEmail" TEXT NOT NULL DEFAULT '';
