import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { announcementText, ordinalUz, roomPhrase, TvVoiceService } from '../tv-voice.service';

describe('TV ovozli e‘lon matni', () => {
  it('tartib sonlar (1..999)', () => {
    expect(ordinalUz(1)).toBe('birinchi');
    expect(ordinalUz(23)).toBe('yigirma uchinchi');
    expect(ordinalUz(50)).toBe('elliginchi');
    expect(ordinalUz(100)).toBe('yuzinchi');
    expect(ordinalUz(120)).toBe('yuz yigirmanchi');
    expect(ordinalUz(300)).toBe('uch yuzinchi');
    expect(ordinalUz(309)).toBe('uch yuz toʻqqizinchi');
    expect(ordinalUz(410)).toBe('toʻrt yuz oʻninchi');
  });

  it('xona qismi', () => {
    expect(roomPhrase('309')).toBe('uch yuz toʻqqizinchi xonaga keling');
    expect(roomPhrase('10-xona')).toBe('oʻninchi xonaga keling');
    expect(roomPhrase('')).toBe('qabulga keling');
    expect(roomPhrase(null)).toBe('qabulga keling');
    expect(roomPhrase('A-12')).toBe('A-12 xonaga keling');
  });

  it('to‘liq jumla', () => {
    expect(announcementText(23, '309')).toBe('Yigirma uchinchi navbat egasi, uch yuz toʻqqizinchi xonaga keling.');
    expect(announcementText(87, '10')).toBe('Sakson yettinchi navbat egasi, oʻninchi xonaga keling.');
  });
});

describe('TvVoiceService (UzbekVoice)', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('Lola bilan yozib, keshlaydi; ikkinchi marta API chaqirilmaydi', async () => {
    process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'tvv-'));
    process.env.UZBEKVOICE_API_KEY = 'KEY';
    const wav = Buffer.alloc(5000, 1);
    const calls: any[] = [];
    jest.spyOn(global, 'fetch' as any).mockImplementation(async (url: any, init: any) => {
      calls.push({ url: String(url), init });
      if (String(url).includes('/api/v1/tts')) {
        return new Response(JSON.stringify({ status: 'SUCCESS', result: { url: 'https://cdn.example/a.wav' } }), { headers: { 'content-type': 'application/json' } });
      }
      return new Response(wav, { headers: { 'content-type': 'audio/wav' } });
    });
    const svc = new TvVoiceService();
    const file = await svc.get(23, '309');
    expect(file).toMatch(/\.wav$/);
    expect(readFileSync(file!).length).toBe(5000);
    const body = JSON.parse(calls[0].init.body);
    expect(body).toEqual({ text: 'Yigirma uchinchi navbat egasi, uch yuz toʻqqizinchi xonaga keling.', model: 'lola', blocking: 'true', webhook_notification_url: '' });
    expect(calls[0].init.headers.Authorization).toBe('KEY');
    expect(await svc.get(23, '309')).toBe(file);
    expect(calls).toHaveLength(2);
  });

  it('kalit bo‘lmasa — null (TV zaxira ovozga o‘tadi)', async () => {
    process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'tvv-'));
    delete process.env.UZBEKVOICE_API_KEY;
    expect(await new TvVoiceService().get(5, '10')).toBeNull();
  });
});
