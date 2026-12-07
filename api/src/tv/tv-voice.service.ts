import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { existsSync, promises as fs } from 'fs';
import * as path from 'path';

/**
 * TV ovozli e'lonlari — UzbekVoice (Lola) bilan to'liq jumla yozib olinadi va diskda keshlanadi:
 *   "Yigirma uchinchi navbat egasi, uch yuz toʻqqizinchi xonaga keling."
 * Har bir xona uchun 1..100 jumlalar televizor ulanganda fonda oldindan tayyorlanadi.
 * Kalit: UZBEKVOICE_API_KEY (yo'q bo'lsa — televizor statik fayllar / o'z ovoziga o'tadi).
 */

const APO = 'ʻ';
const BIRLIK = ['', 'bir', 'ikki', 'uch', `to${APO}rt`, 'besh', 'olti', 'yetti', 'sakkiz', `to${APO}qqiz`];
const ONLIK = ['', `o${APO}n`, 'yigirma', `o${APO}ttiz`, 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', `to${APO}qson`];

/** 1..999 -> so'z bilan: 309 -> "uch yuz toʻqqiz", 120 -> "yuz yigirma". */
export function numberWordsUz(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(h === 1 ? 'yuz' : `${BIRLIK[h]} yuz`);
  if (Math.floor(rest / 10)) parts.push(ONLIK[Math.floor(rest / 10)]);
  if (rest % 10) parts.push(BIRLIK[rest % 10]);
  return parts.join(' ');
}

/** Tartib son: 23 -> "yigirma uchinchi", 50 -> "elliginchi", 309 -> "uch yuz toʻqqizinchi", 100 -> "yuzinchi". */
export function ordinalUz(n: number): string {
  const words = numberWordsUz(n).split(' ');
  let last = words.pop() || '';
  if (last === 'ellik') last = 'ellig';
  words.push(last + (/[aeiouʻ]$/.test(last) ? 'nchi' : 'inchi'));
  return words.join(' ');
}

/** Xona qismi: "309" -> "uch yuz toʻqqizinchi xonaga keling", bo'sh -> "qabulga keling". */
export function roomPhrase(room: string | null | undefined): string {
  const raw = String(room ?? '').trim();
  if (!raw) return 'qabulga keling';
  const digits = /^(\d{1,3})(?:\s*-?\s*xona)?$/i.exec(raw);
  if (digits && Number(digits[1]) > 0) return `${ordinalUz(Number(digits[1]))} xonaga keling`;
  return `${raw.replace(/[-\s]*xona$/i, '')} xonaga keling`;
}

export function announcementText(number: number, room: string | null | undefined): string {
  const text = `${ordinalUz(number)} navbat egasi, ${roomPhrase(room)}.`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function findUrl(obj: unknown): string | null {
  if (typeof obj === 'string') return /^https?:\/\//.test(obj) ? obj : null;
  if (Array.isArray(obj)) {
    for (const v of obj) {
      const u = findUrl(v);
      if (u) return u;
    }
    return null;
  }
  if (obj && typeof obj === 'object') {
    const rec = obj as Record<string, unknown>;
    for (const k of ['url', 'audio_url', 'audio', 'file', 'file_url', 'link', 'result', 'data']) {
      if (k in rec) {
        const u = findUrl(rec[k]);
        if (u) return u;
      }
    }
    for (const v of Object.values(rec)) {
      const u = findUrl(v);
      if (u) return u;
    }
  }
  return null;
}

@Injectable()
export class TvVoiceService {
  private readonly logger = new Logger(TvVoiceService.name);
  private readonly dir = path.join(path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')), 'tv-voice');
  private readonly inflight = new Map<string, Promise<string | null>>();
  private readonly warming = new Set<string>();
  /** Oldindan tayyorlash ketma-ket (UzbekVoice'ga bir vaqtda ko'p so'rov ketmasin). */
  private warmQueue: Promise<void> = Promise.resolve();

  private get key() {
    return (process.env.UZBEKVOICE_API_KEY || '').trim();
  }
  private get model() {
    return (process.env.UZBEKVOICE_MODEL || 'lola').trim();
  }
  private get endpoint() {
    return (process.env.UZBEKVOICE_TTS_URL || 'https://uzbekvoice.ai/api/v1/tts').trim();
  }

  enabled() {
    return !!this.key;
  }

  private fileBase(text: string) {
    return path.join(this.dir, createHash('sha1').update(`${this.model}|${text}`).digest('hex'));
  }

  private cached(text: string): string | null {
    const base = this.fileBase(text);
    for (const ext of ['wav', 'mp3']) if (existsSync(`${base}.${ext}`)) return `${base}.${ext}`;
    return null;
  }

  /** E'lon fayli (keshdan yoki yangi yozib olinadi). Yozib bo'lmasa — null. */
  async get(number: number, room: string | null | undefined): Promise<string | null> {
    if (!Number.isInteger(number) || number < 1 || number > 100) return null;
    const text = announcementText(number, room);
    const hit = this.cached(text);
    if (hit || !this.enabled()) return hit;
    const pending = this.inflight.get(text);
    if (pending) return pending;
    const job = this.synthesize(text).finally(() => this.inflight.delete(text));
    this.inflight.set(text, job);
    return job;
  }

  /** Televizor ulanganda: shu xona uchun 1..100 e'lonlarni fonda tayyorlab qo'yadi. */
  prewarm(room: string | null | undefined) {
    if (!this.enabled()) return;
    const key = String(room ?? '').trim() || '-';
    if (this.warming.has(key)) return;
    this.warming.add(key);
    this.warmQueue = this.warmQueue.then(() => this.warmRoom(room, key)).catch(() => undefined);
  }

  private async warmRoom(room: string | null | undefined, key: string) {
    await (async () => {
      let made = 0;
      for (let n = 1; n <= 100; n++) {
        if (this.cached(announcementText(n, room))) continue;
        const file = await this.get(n, room);
        if (!file) break; // kalit/xizmat xatosi — keyingi safar qayta urinadi
        made++;
        await new Promise((r) => setTimeout(r, 150));
      }
      if (made) this.logger.log(`TV ovozlari tayyorlandi: xona "${key}", ${made} ta yangi`);
    })().finally(() => this.warming.delete(key));
  }

  private async synthesize(text: string): Promise<string | null> {
    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: { Authorization: this.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model: this.model, blocking: 'true', webhook_notification_url: '' }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const ctype = res.headers.get('content-type') || '';
      let audio: Buffer;
      let ext: 'wav' | 'mp3';
      if (ctype.startsWith('audio/')) {
        audio = Buffer.from(await res.arrayBuffer());
        ext = ctype.includes('wav') ? 'wav' : 'mp3';
      } else {
        const payload = await res.json();
        const url = findUrl(payload);
        if (!url) throw new Error(`audio havolasi yo'q: ${JSON.stringify(payload).slice(0, 300)}`);
        const file = await fetch(url, { signal: AbortSignal.timeout(60_000) });
        if (!file.ok) throw new Error(`audio yuklanmadi: HTTP ${file.status}`);
        audio = Buffer.from(await file.arrayBuffer());
        ext = url.split('?')[0].toLowerCase().endsWith('.mp3') ? 'mp3' : 'wav';
      }
      if (audio.length < 1000) throw new Error('audio juda kichik');
      await fs.mkdir(this.dir, { recursive: true });
      const out = `${this.fileBase(text)}.${ext}`;
      await fs.writeFile(`${out}.tmp`, audio);
      await fs.rename(`${out}.tmp`, out);
      return out;
    } catch (error) {
      this.logger.warn(`UzbekVoice: "${text}" yozilmadi — ${error instanceof Error ? error.message : error}`);
      return null;
    }
  }
}
