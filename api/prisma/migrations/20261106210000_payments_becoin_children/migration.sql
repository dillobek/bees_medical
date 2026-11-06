-- Navbat to'lovlari, BeCoin hamyoni, Click to'lovlari va farzandlar.
ALTER TYPE "AppointmentStatus" ADD VALUE IF NOT EXISTS 'NO_SHOW';

CREATE TYPE "PaymentMethod" AS ENUM ('PAY_AT_CLINIC', 'BECOIN', 'CLICK');
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PAID', 'REFUNDED');
CREATE TYPE "BeCoinTxType" AS ENUM ('TOPUP', 'APPOINTMENT_PAYMENT', 'REFUND', 'ADJUSTMENT');
CREATE TYPE "ClickPurpose" AS ENUM ('BECOIN_TOPUP', 'APPOINTMENT');
CREATE TYPE "ClickPaymentStatus" AS ENUM ('CREATED', 'PREPARED', 'PAID', 'CANCELLED');

ALTER TABLE "clinics" ADD COLUMN "mapUrl" TEXT;
ALTER TABLE "users" ADD COLUMN "beCoinBalance" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "appointments"
  ADD COLUMN "patientRelation" TEXT,
  ADD COLUMN "childId" TEXT,
  ADD COLUMN "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'PAY_AT_CLINIC',
  ADD COLUMN "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN "paidAmount" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "children" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "fatherName" TEXT,
  "pnfl" TEXT,
  "birthDate" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "children_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "children_userId_idx" ON "children"("userId");
ALTER TABLE "children" ADD CONSTRAINT "children_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "becoin_transactions" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "type" "BeCoinTxType" NOT NULL,
  "appointmentId" TEXT,
  "clickPaymentId" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "becoin_transactions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "becoin_transactions_userId_createdAt_idx" ON "becoin_transactions"("userId", "createdAt");
ALTER TABLE "becoin_transactions" ADD CONSTRAINT "becoin_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "click_payments" (
  "id" TEXT NOT NULL,
  "prepareId" SERIAL NOT NULL,
  "userId" TEXT NOT NULL,
  "purpose" "ClickPurpose" NOT NULL,
  "amount" INTEGER NOT NULL,
  "appointmentId" TEXT,
  "status" "ClickPaymentStatus" NOT NULL DEFAULT 'CREATED',
  "clickTransId" TEXT,
  "clickPaydocId" TEXT,
  "errorNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "click_payments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "click_payments_prepareId_key" ON "click_payments"("prepareId");
CREATE INDEX "click_payments_appointmentId_idx" ON "click_payments"("appointmentId");
ALTER TABLE "click_payments" ADD CONSTRAINT "click_payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
