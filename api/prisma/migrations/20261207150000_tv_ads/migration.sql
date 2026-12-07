-- Klinika TV ekranlarida aylanadigan reklamalar
CREATE TABLE IF NOT EXISTS "tv_ads" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "title" TEXT,
    "mediaUrl" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "durationSec" INTEGER NOT NULL DEFAULT 10,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tv_ads_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "tv_ads_clinicId_isActive_sortOrder_idx" ON "tv_ads"("clinicId", "isActive", "sortOrder");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tv_ads_clinicId_fkey') THEN
        ALTER TABLE "tv_ads" ADD CONSTRAINT "tv_ads_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
