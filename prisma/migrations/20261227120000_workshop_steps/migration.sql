-- Le parcours d'une voiture à l'atelier : travail commencé, puis clés rendues.
ALTER TABLE "Appointment" ADD COLUMN "startedAt" TIMESTAMP(3), ADD COLUMN "pickedUpAt" TIMESTAMP(3);

-- Les voitures déjà finies et facturées sont reparties : elles n'attendent plus à l'atelier.
UPDATE "Appointment" a SET "pickedUpAt" = COALESCE(a."scheduledAt", a."updatedAt")
WHERE a."status" = 'TERMINE' AND EXISTS (
  SELECT 1 FROM "Invoice" i
  WHERE i."appointmentId" = a."id" AND i."kind" = 'FACTURE' AND i."creditedById" IS NULL
    AND (i."sentAt" IS NOT NULL OR i."handedAt" IS NOT NULL)
);
