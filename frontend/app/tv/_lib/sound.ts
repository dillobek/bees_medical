'use client';

/**
 * TV ovozlari:
 *  1) "Ding-dong" — Web Audio bilan sintez qilinadi (fayl kerak emas).
 *  2) Ovozli e'lon — /sounds/uz/ dagi yozib olingan fayllar ketma-ket:
 *       navbat.mp3 ("Navbat raqami") -> <N>.mp3 ("o'n uch") -> kiring.mp3 ("Iltimos, kiring")
 *     Fayl bo'lmasa — jimgina o'tkazib yuboriladi (faqat ding-dong chalinadi).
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

function playFile(src: string): Promise<void> {
  return new Promise((resolve) => {
    const audio = new Audio(src);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    audio.onended = finish;
    audio.onerror = finish; // fayl yo'q — o'tkazib yuboramiz
    setTimeout(finish, 6000);
    audio.play().catch(finish);
  });
}

let speaking: Promise<void> = Promise.resolve();

/** Ding-dong + "Navbat raqami N, iltimos kiring". Ketma-ket chaqiruvlar navbat bilan aytiladi. */
export function announce(number: number): Promise<void> {
  speaking = speaking.then(async () => {
    await playChime();
    if (!soundReady()) return;
    await playFile('/sounds/uz/navbat.mp3');
    await playFile(`/sounds/uz/${number}.mp3`);
    await playFile('/sounds/uz/kiring.mp3');
  });
  return speaking;
}
