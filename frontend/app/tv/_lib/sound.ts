'use client';

/**
 * TV ovozlari:
 *  1) "Ding-dong" — Web Audio bilan sintez qilinadi (fayl kerak emas).
 *  2) Ovozli e'lon — /sounds/uz/<N>.mp3: "Navbat raqami o'n uch. Iltimos, kiring."
 *     (fayllarni scripts/tv-ovoz-yaratish.py yaratadi). Fayl bo'lmasa — televizorning o'z ovozi.
 */

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

/** Brauzer ovozga ruxsat berganmi (foydalanuvchi bir marta bosgach yoki kiosk-brauzerda). */
export function soundReady(): boolean {
  return audioContext()?.state === 'running';
}

/** Pult/sichqoncha bosilganda chaqiriladi — ovozni ochadi. */
export async function unlockSound(): Promise<boolean> {
  const c = audioContext();
  if (!c) return false;
  try {
    if (c.state !== 'running') await c.resume();
    // iOS/Android uchun bo'sh tovush
    const buffer = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(c.destination);
    src.start(0);
  } catch {
    /* ruxsat berilmadi */
  }
  return c.state === 'running';
}

function tone(c: AudioContext, freq: number, start: number, duration: number, volume = 0.35) {
  const osc = c.createOscillator();
  const overtone = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  overtone.type = 'sine';
  osc.frequency.value = freq;
  overtone.frequency.value = freq * 2.01;
  const g2 = c.createGain();
  g2.gain.value = 0.18;
  osc.connect(gain);
  overtone.connect(g2).connect(gain);
  gain.connect(c.destination);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.start(start);
  overtone.start(start);
  osc.stop(start + duration + 0.05);
  overtone.stop(start + duration + 0.05);
}

/** Klassik "ding-dong" (taxminan 1.6 soniya). */
export function playChime(): Promise<void> {
  const c = audioContext();
  if (!c || c.state !== 'running') return Promise.resolve();
  const t = c.currentTime + 0.05;
  tone(c, 784, t, 0.9); // G5 — "ding"
  tone(c, 622, t + 0.55, 1.1); // D#5 — "dong"
  return new Promise((resolve) => setTimeout(resolve, 1700));
}

/** Faylni o'ynatadi: true — o'ynadi, false — fayl yo'q yoki o'ynamadi. */
function playFile(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(src);
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    setTimeout(() => finish(!audio.paused), 8000);
    audio.play().catch(() => finish(false));
  });
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, 1200);
  });
}

/**
 * Zaxira: televizorning o'z ovoz sintezi (fayllar hali qo'yilmagan bo'lsa).
 * O'zbekcha ovoz bo'lsa — o'zbekcha, bo'lmasa ruscha ovoz bilan aytadi.
 */
async function speak(number: number): Promise<boolean> {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  if (!synth) return false;
  const voices = await loadVoices();
  const uz = voices.find((v) => v.lang?.toLowerCase().startsWith('uz'));
  const ru = voices.find((v) => v.lang?.toLowerCase().startsWith('ru'));
  const voice = uz || ru;
  if (!voice) return false;
  const text = uz ? `Navbat raqami ${number}. Iltimos, kiring.` : `Номер очереди ${number}. Пожалуйста, проходите.`;
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.9;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    synth.cancel();
    synth.speak(u);
    setTimeout(() => resolve(true), 9000);
  });
}

let speaking: Promise<void> = Promise.resolve();

/**
 * Har bir chaqiruvda: ding-dong + ovozli e'lon "Navbat raqami N, iltimos kiring".
 * Avval /sounds/uz/<N>.mp3 (tabiiy o'zbekcha ovoz), bo'lmasa — televizorning o'z ovozi.
 * Ketma-ket chaqiruvlar navbat bilan aytiladi.
 */
export function announce(number: number): Promise<void> {
  speaking = speaking.then(async () => {
    await playChime();
    if (!soundReady()) return;
    const played = await playFile(`/sounds/uz/${number}.mp3`);
    if (!played) await speak(number);
  });
  return speaking;
}
