#!/usr/bin/env node
/*
 * Mobil ilova kirishini terminaldan sinash: telefon + SMS kod (Eskiz).
 * Faqat Node.js 18+ kerak, boshqa paket kerak emas.
 *
 *   node phone-otp-test.js start    +998901234567 [login|register]
 *   node phone-otp-test.js verify   <challengeId> <kod>
 *   node phone-otp-test.js register <registrationToken> <Ism> [Familiya]
 *   node phone-otp-test.js flow     +998901234567 [login|register]    (hammasi ketma-ket, kodni so'raydi)
 *
 * Sozlamalar (muhit o'zgaruvchilari):
 *   API_URL         default http://127.0.0.1:4000/api (API konteyneri ichida)
 *   API_KEY_MOBILE  X-API-Key sarlavhasi. Konteyner ichida o'zi bor.
 *   NO_KEY=1        kalitsiz yuborish — nginx kalitni o'zi qo'shishini sinash uchun (https://app.bees.uz/api)
 *
 * Kalit va token ekranga chiqmaydi (faqat qisqa barmoq izi).
 */
const crypto = require('crypto');
const readline = require('readline');

// Lokal ishga tushirilganda API_URL / API_KEY_MOBILE ni yagona .env (bees_medical/.env) dan olish (git'ga tushmaydi).
// Muhitda berilgan qiymat ustun turadi. Konteyner ichida (node - < skript) bu fayl yo'q — o'tkazib yuboriladi.
(function loadLocalEnv() {
  if (!__filename || __filename === '[stdin]') return;
  const path = require('path');
  let text;
  for (const file of [path.join(__dirname, '..', '.env'), path.join(__dirname, '..', 'api', '.env')]) {
    try {
      text = require('fs').readFileSync(file, 'utf8');
      break;
    } catch {
      /* keyingisi */
    }
  }
  if (!text) return;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(API_URL|API_KEY_MOBILE)\s*=\s*(.*?)\s*$/);
    if (!m || process.env[m[1]]) continue;
    let v = m[2];
    if (/^'.*'$/.test(v) || /^".*"$/.test(v)) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
})();

const API_URL = (process.env.API_URL || 'http://127.0.0.1:4000/api').replace(/\/+$/, '');
const KEY = process.env.NO_KEY ? '' : (process.env.API_KEY_MOBILE || '').trim();
const fp = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);

const HINTS = [
  [/API kaliti/i, "So'rov kalitsiz keldi yoki kalit API_KEY_MOBILE ga mos emas. nginx orqali bo'lsa: /etc/nginx/bees-mobile-key.conf ni tekshiring."],
  [/endpoint yopiq/i, "Kalit boshqa klientniki (webapp/admin). Telefon kirishi faqat API_KEY_MOBILE bilan ochiq."],
  [/^Kod noto‘g‘ri$/, "Kod xato terilgan. 5 ta xato urinishdan keyin kod bekor bo'ladi — qaytadan 'start' qiling."],
  [/muddati tugagan|ishlatilgan/i, "Kod eskirgan (5 daqiqa), ishlatilgan yoki boshqa challengeId'niki. Qaytadan 'start' qiling va eng oxirgi SMS kodini kiriting."],
  [/SMS xizmati hozir sozlanmagan/i, 'API konteynerida ESKIZ_EMAIL / ESKIZ_PASSWORD yo‘q.'],
  [/SMS xizmatiga ulanib/i, "Eskiz login rad etdi: parol/email noto'g'ri. Parolda $ bo'lsa .env da '...' ichida yozing. Logda sabab: logs api | grep -i eskiz"],
  [/javob bermayapti/i, "Server Eskiz'ga chiqa olmayapti (tarmoq/DNS/firewall)."],
  [/SMS yuborib bo/i, "Eskiz SMS'ni rad etdi (matn shablonga mos emas, balans va h.k.). Sabab logda: logs api | grep -i eskiz"],
  [/1 daqiqadan keyin/i, 'Bir raqamga 60 soniyada bitta kod. Biroz kuting.'],
  [/juda ko‘p kod/i, 'Bu raqamga bugungi 10 ta SMS limiti tugagan.'],
  [/allaqachon ro‘yxatdan/i, "Raqam bazada bor — 'login' rejimida sinang."],
  [/ro‘yxatdan o‘tmagan/i, "Raqam bazada yo'q — 'register' rejimida sinang."],
];

function hint(status, message) {
  for (const [re, text] of HINTS) if (re.test(message)) return text;
  if (status === 429) return "Juda ko'p so'rov (rate limit). Birozdan keyin urinib ko'ring.";
  if (status === 404 && /Cannot POST/i.test(message)) return "Endpoint topilmadi: API eski versiyada yoki API_URL noto'g'ri (/api bilan tugashi kerak).";
  return '';
}

async function call(path, body) {
  const url = `${API_URL}${path}`;
  const headers = { 'Content-Type': 'application/json' };
  if (KEY) headers['X-API-Key'] = KEY;
  console.log(`\n→ POST ${url}`);
  console.log(`  body: ${JSON.stringify(body)}`);
  let res;
  const started = Date.now();
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  } catch (e) {
    console.log(`✗ Ulanib bo'lmadi: ${e.cause?.code || e.name || ''} ${e.message}`);
    console.log("  API ishlayaptimi va API_URL to'g'rimi? Tekshirish: curl -s <API_URL>/health");
    process.exit(2);
  }
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 500) };
  }
  const shown = { ...data };
  if (shown.accessToken) shown.accessToken = `<${shown.accessToken.length} belgi, fp ${fp(shown.accessToken)}>`;
  console.log(`← ${res.status} ${res.statusText} (${Date.now() - started} ms)`);
  console.log(`  ${JSON.stringify(shown, null, 2).replace(/\n/g, '\n  ')}`);
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message.join(', ') : String(data.message ?? data.raw ?? '');
    const h = hint(res.status, message);
    if (h) console.log(`\n💡 ${h}`);
  }
  return { ok: res.ok, status: res.status, data };
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (a) => (rl.close(), resolve(a.trim()))));
}

function normalizePhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 9) return `+998${d}`;
  if (d.length === 12 && d.startsWith('998')) return `+${d}`;
  console.log("Telefon +998XXXXXXXXX ko'rinishida bo'lsin");
  process.exit(1);
}

const usage = () => {
  console.log(`Foydalanish:
  node phone-otp-test.js start    +998901234567 [login|register]
  node phone-otp-test.js verify   <challengeId> <kod>
  node phone-otp-test.js register <registrationToken> <Ism> [Familiya]
  node phone-otp-test.js flow     +998901234567 [login|register]`);
  process.exit(1);
};

async function main() {
  const [cmd, a, b, c] = process.argv.slice(2);
  console.log(`API_URL: ${API_URL}`);
  console.log(`X-API-Key: ${KEY ? `bor (${KEY.length} belgi, fp ${fp(KEY)})` : "yo'q"}${process.env.NO_KEY ? ' — NO_KEY=1, nginx qo‘shishi kerak' : ''}`);

  if (cmd === 'start') {
    if (!a) usage();
    const r = await call('/users/auth/phone/start', { phone: normalizePhone(a), mode: b || 'login' });
    if (r.ok) console.log(`\n✓ SMS yuborildi. Keyingi qadam:\n  node phone-otp-test.js verify ${r.data.challengeId} <SMSdagi kod>`);
    process.exit(r.ok ? 0 : 1);
  }
  if (cmd === 'verify') {
    if (!a || !b) usage();
    const r = await call('/users/auth/phone/verify', { challengeId: a, code: b });
    if (r.ok && r.data.needsProfile) console.log(`\n✓ Kod to'g'ri, raqam yangi. Keyingi qadam:\n  node phone-otp-test.js register ${r.data.registrationToken} Ism Familiya`);
    else if (r.ok) console.log(`\n✓ Kirildi: ${r.data.firstName ?? ''} ${r.data.lastName ?? ''} (${r.data.phone ?? ''})`);
    process.exit(r.ok ? 0 : 1);
  }
  if (cmd === 'register') {
    if (!a || !b) usage();
    const r = await call('/users/auth/phone/register', { registrationToken: a, firstName: b, ...(c ? { lastName: c } : {}) });
    if (r.ok) console.log(`\n✓ Ro'yxatdan o'tdi va kirdi: ${r.data.firstName} (${r.data.phone})`);
    process.exit(r.ok ? 0 : 1);
  }
  if (cmd === 'flow') {
    if (!a) usage();
    const phone = normalizePhone(a);
    const s = await call('/users/auth/phone/start', { phone, mode: b || 'login' });
    if (!s.ok) process.exit(1);
    const code = await ask('\nSMS kodini kiriting: ');
    const v = await call('/users/auth/phone/verify', { challengeId: s.data.challengeId, code });
    if (!v.ok) process.exit(1);
    if (v.data.needsProfile) {
      const name = (await ask('Ism (yangi profil uchun): ')) || 'Test';
      const r = await call('/users/auth/phone/register', { registrationToken: v.data.registrationToken, firstName: name });
      if (!r.ok) process.exit(1);
    }
    console.log('\n✓ Hammasi ishladi: SMS → kod → token.');
    process.exit(0);
  }
  usage();
}

main();
