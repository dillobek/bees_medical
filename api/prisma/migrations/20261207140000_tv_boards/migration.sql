-- Eshik tepasidagi televizor (shifokor) va zal tablosi (klinika) uchun maxfiy kodlar
ALTER TABLE "doctors" ADD COLUMN IF NOT EXISTS "tvToken" TEXT;
ALTER TABLE "clinics" ADD COLUMN IF NOT EXISTS "tvToken" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "doctors_tvToken_key" ON "doctors"("tvToken");
CREATE UNIQUE INDEX IF NOT EXISTS "clinics_tvToken_key" ON "clinics"("tvToken");
