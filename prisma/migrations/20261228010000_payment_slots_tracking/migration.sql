
-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'PAIEMENT';

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "byWriting" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "loanCarId" TEXT,
ADD COLUMN     "loanWanted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "readyToldAt" TIMESTAMP(3),
ADD COLUMN     "remindedFor" TIMESTAMP(3),
ADD COLUMN     "reviewAskedAt" TIMESTAMP(3),
ADD COLUMN     "token" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
ADD COLUMN     "toldFor" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paidBy" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "refundedAt" TIMESTAMP(3),
ADD COLUMN     "stripePaymentId" TEXT,
ADD COLUMN     "stripeRefundId" TEXT,
ADD COLUMN     "stripeSessionId" TEXT,
ADD COLUMN     "termsVersion" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "token" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
ADD COLUMN     "withdrawalText" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "withdrawnAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "eprelId" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "labelFuel" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "labelNoise" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "labelNoiseDb" INTEGER,
ADD COLUMN     "labelSnow" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "labelWet" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "SiteSettings" ADD COLUMN     "bays" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "closedDays" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "mediator" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "mediatorUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "openHolidays" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AppointmentPhoto" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "byGarage" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppointmentPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanCar" (
    "id" TEXT NOT NULL,
    "site" "Site" NOT NULL,
    "name" TEXT NOT NULL,
    "plate" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoanCar_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AppointmentPhoto_appointmentId_createdAt_idx" ON "AppointmentPhoto"("appointmentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_token_key" ON "Appointment"("token");

-- CreateIndex
CREATE INDEX "Appointment_loanCarId_idx" ON "Appointment"("loanCarId");

-- CreateIndex
CREATE INDEX "Invoice_paidAt_idx" ON "Invoice"("paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "Order_token_key" ON "Order"("token");

-- CreateIndex
CREATE UNIQUE INDEX "Order_stripeSessionId_key" ON "Order"("stripeSessionId");

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_loanCarId_fkey" FOREIGN KEY ("loanCarId") REFERENCES "LoanCar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentPhoto" ADD CONSTRAINT "AppointmentPhoto_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Le secret des lignes existantes vient d'être tiré ; ensuite, c'est l'application qui le donne.
ALTER TABLE "Appointment" ALTER COLUMN "token" DROP DEFAULT;
ALTER TABLE "Order" ALTER COLUMN "token" DROP DEFAULT;
