-- Le rangement : chaque étagère d'armoire a une étiquette à scanner, chaque pièce un code-barres et une place.
CREATE TABLE "StorageSpot" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "cabinet" TEXT NOT NULL,
    "shelf" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorageSpot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StorageSpot_number_key" ON "StorageSpot"("number");
CREATE UNIQUE INDEX "StorageSpot_cabinet_shelf_key" ON "StorageSpot"("cabinet", "shelf");

ALTER TABLE "Product" ADD COLUMN "barcode" TEXT, ADD COLUMN "spotId" TEXT;

CREATE UNIQUE INDEX "Product_barcode_key" ON "Product"("barcode");
CREATE INDEX "Product_spotId_idx" ON "Product"("spotId");

ALTER TABLE "Product" ADD CONSTRAINT "Product_spotId_fkey" FOREIGN KEY ("spotId") REFERENCES "StorageSpot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
