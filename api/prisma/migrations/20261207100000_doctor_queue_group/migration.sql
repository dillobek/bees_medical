-- Shifokor navbatni chaqirganda xabar boradigan Telegram guruhi
ALTER TABLE "doctors" ADD COLUMN IF NOT EXISTS "queueGroupChatId" TEXT;
ALTER TABLE "doctors" ADD COLUMN IF NOT EXISTS "queueGroupTitle" TEXT;
