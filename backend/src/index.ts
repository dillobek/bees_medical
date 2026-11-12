import { BeesApi } from './api';
import { createBot } from './bot';

function required(name: string): string {
  const value = (process.env[name] || '').trim();
  if (!value) {
    console.error(`❌ ${name} o'rnatilmagan`);
    process.exit(1);
  }
  return value;
}

async function main() {
  if (!(process.env.BOT_TOKEN || '').trim()) {
    // Token yo'q bo'lsa konteyner qayta-qayta o'chib yonmasin — shunchaki kutib turadi.
    console.warn('⚠️ BOT_TOKEN o‘rnatilmagan — Telegram bot o‘chirilgan');
    setInterval(() => undefined, 1 << 30);
    return;
  }
  const token = required('BOT_TOKEN');
  const apiKey = required('API_KEY');
  const apiUrl = process.env.API_URL || 'http://localhost:4000';
  const webAppUrl = process.env.WEB_APP_URL || 'https://web.bees.uz/user';

  const api = new BeesApi(apiUrl, apiKey);
  // Bot API 10.4 vidjetlari: WIDGETS=off qilib o'chirish mumkin
  const widgets = (process.env.WIDGETS || 'on').toLowerCase() !== 'off';
  const bot = createBot(token, api, webAppUrl, console, widgets);

  const stop = (signal: string) => {
    console.log(`${signal} — bot to'xtatilmoqda`);
    bot.stop(signal);
  };
  process.once('SIGINT', () => stop('SIGINT'));
  process.once('SIGTERM', () => stop('SIGTERM'));

  console.log(`🤖 Bee's Medical bot ishga tushmoqda (API: ${apiUrl})`);
  // widget_query yangilanishlari faqat aniq so'ralganda keladi
  await bot.launch({
    allowedUpdates: ['message', 'callback_query', 'widget_query', 'shared_widget_query'] as any,
  });
}

main().catch((err) => {
  console.error('Bot ishga tushmadi:', err);
  process.exit(1);
});
