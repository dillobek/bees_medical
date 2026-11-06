-- Faqat yangi jadvallar qo'shiladi; mavjud jadval va turlarga tegilmaydi.
-- IF NOT EXISTS — migratsiya qayta ishga tushsa ham xato bermaydi.
CREATE TABLE IF NOT EXISTS "user_children" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "fatherName" TEXT,
  "pnfl" TEXT,
  "birthDate" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "user_children_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "user_children_userId_idx" ON "user_children"("userId");
DO $$ BEGIN
  ALTER TABLE "user_children" ADD CONSTRAINT "user_children_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "app_settings" (
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);
