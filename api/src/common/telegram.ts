/**
 * Telegram Bot API orqali xabar yuborish (asosiy bot — BOT_TOKEN).
 * Xato bo'lsa exception tashlamaydi: natijani qaytaradi, chaqiruvchi o'zi hal qiladi.
 */
export interface TelegramSendResult {
  ok: boolean;
  /** Guruh superguruhga aylanganda Telegram yangi chat ID ni qaytaradi. */
  migrateToChatId?: string;
  error?: string;
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function sendTelegramMessage(chatId: string, html: string, options: { silent?: boolean } = {}): Promise<TelegramSendResult> {
  const token = process.env.BOT_TOKEN;
  if (!token) return { ok: false, error: 'BOT_TOKEN sozlanmagan' };
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: !!options.silent }),
      signal: AbortSignal.timeout(8000),
    });
    const body: any = await response.json().catch(() => ({}));
    if (body?.ok) return { ok: true };
    const migrate = body?.parameters?.migrate_to_chat_id;
    return {
      ok: false,
      migrateToChatId: migrate ? String(migrate) : undefined,
      error: body?.description || `HTTP ${response.status}`,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'unknown error' };
  }
}
