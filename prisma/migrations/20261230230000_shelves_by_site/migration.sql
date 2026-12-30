-- Chaque garage a ses armoires. Celles déjà créées sont à La Centrale des Pièces.
ALTER TABLE "StorageSpot" ADD COLUMN "site" "Site" NOT NULL DEFAULT 'PIECES';
DROP INDEX "StorageSpot_cabinet_shelf_key";
CREATE UNIQUE INDEX "StorageSpot_site_cabinet_shelf_key" ON "StorageSpot"("site", "cabinet", "shelf");

CREATE TABLE "ShelfPhoto" (
    "id" TEXT NOT NULL,
    "spotId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShelfPhoto_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ShelfPhoto_spotId_key" ON "ShelfPhoto"("spotId");
ALTER TABLE "ShelfPhoto" ADD CONSTRAINT "ShelfPhoto_spotId_fkey" FOREIGN KEY ("spotId") REFERENCES "StorageSpot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un pneu scanné n'est pas une « pièce » : le nom d'attente convient aux deux boutiques.
UPDATE "Product" SET "name" = 'À nommer' WHERE "name" = 'Pièce à nommer';
