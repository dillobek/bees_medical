/**
 * Telegram Bot API 10.4 — xabar ichidagi HTML vidjetlar.
 *
 * Qoidalar (core.telegram.org/bots/widgets):
 *  - HTML bir martalik, keyin o'zgarmaydi: 32 KB gacha, zlib (9) dan keyin 4 KB gacha;
 *  - tarmoq yo'q (fetch ishlamaydi), rasm faqat data:/SVG;
 *  - holat faqat chat_data / public_data orqali (har biri ≤ 1024 bayt), uni faqat bot yozadi;
 *  - vidjet botga TelegramWidget.request(data) bilan so'rov yuboradi (≤ 64 bayt),
 *    bot 15 soniya ichida answerWidgetQuery bilan javob beradi (≤ 1024 bayt).
 */
import { deflateSync } from 'zlib';
import type { Appointment, Diagnosis, Language } from './api';

const CSS =
  '*{box-sizing:border-box}body{margin:0;font:15px/1.35 system-ui,sans-serif;color:var(--tg-theme-text-color,#111)}' +
  '.w{padding:10px 12px 12px;max-height:600px;overflow-y:auto}.h{display:flex;justify-content:space-between;align-items:center;font-weight:600}' +
  '.c{background:var(--tg-theme-secondary-bg-color,#f2f2f2);border-radius:14px;padding:10px 12px;margin-top:8px}' +
  '.n{font-weight:600}.m{color:var(--tg-theme-hint-color,#888);font-size:13px}' +
  '.r{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px}' +
  '.b{white-space:nowrap;border:0;border-radius:10px;padding:7px 12px;font:600 13px system-ui,sans-serif;background:var(--tg-theme-button-color,#e8b400);color:var(--tg-theme-button-text-color,#111)}' +
  '.o{background:none;color:var(--tg-theme-destructive-text-color,#d33);box-shadow:inset 0 0 0 1px currentColor}' +
  '.g{font-size:12px;padding:2px 8px;border-radius:9px;background:var(--tg-theme-bg-color,#fff);white-space:nowrap}' +
  '.e{text-align:center;padding:14px 0 4px}.t{color:var(--tg-theme-accent-text-color,#c79a00);font-weight:600}' +
  '.p{white-space:pre-wrap;margin-top:6px}.q{max-height:190px;overflow-y:auto}.k{background:none;color:var(--tg-theme-link-color,var(--tg-theme-button-color,#3390ec));box-shadow:inset 0 0 0 1px currentColor}';

/** Ikkala vidjet uchun umumiy JS: holatni o'qish, xavfsiz chiqarish, so'rov yuborish. */
const BASE_JS =
  "var W=window.TelegramWidget||{chatData:'{}',onEvent:function(){},request:function(){return Promise.reject({code:'NOT_ALLOWED'})}},T,msg='';" +
  "function D(){try{return JSON.parse(W.chatData||'{}')}catch(e){return{}}}" +
  "function E(s){return String(s==null?'':s).replace(/[&<>\"']/g,function(c){return'&#'+c.charCodeAt(0)+';'})}" +
  'function H(k){try{W.HapticFeedback&&W.HapticFeedback[k?"notificationOccurred":"selectionChanged"](k)}catch(e){}}' +
  "function go(c,f){msg='…';R();W.request(c).then(function(r){msg='';f?f(r&&r.result):msg=r&&r.result||'';H('success');R()},function(e){msg=T.er+(e&&e.code?' ('+e.code+')':'');H('error');R()})}";

const APPOINTMENTS_JS =
  "var L={U:{h:'Navbatlarim',e:\"Faol navbat yo'q\",x:'Bekor qilish',y:'Tasdiqlaysizmi?',P:'Kutilmoqda',A:'Qabul qilindi',C:'Tugallandi',X:'Bekor qilingan',k:'qoldi',s:'soat',mi:'daq',er:\"Xatolik, qayta urinib ko'ring\"}," +
  "R:{h:'Мои записи',e:'Активных записей нет',x:'Отменить',y:'Точно отменить?',P:'Ожидание',A:'Принят',C:'Завершён',X:'Отменён',k:'осталось',s:'ч',mi:'мин',er:'Ошибка, попробуйте ещё раз'}},cf=null;" +
  // Toshkent vaqti (UTC+5) bo'yicha qabulgacha qolgan vaqt
  "function lf(a){var p=a.d.split('-'),h=a.t.split(':'),m=Math.round((Date.UTC(+p[0],p[1]-1,+p[2],h[0]-5,+h[1])-Date.now())/6e4);if(m<0||m>2880)return'';var hh=Math.floor(m/60);return T.k+': '+(hh?hh+' '+T.s+' ':'')+m%60+' '+T.mi}" +
  "function R(){var d=D(),a=d.a||[];T=L[d.l]||L.U;var h='<div class=\"h\"><span>📅 '+T.h+'</span><button class=\"b\" id=\"rf\">↻</button></div>';" +
  "if(!a.length)h+='<div class=\"e m\">'+T.e+'</div>';" +
  "a.forEach(function(x){var l=x.st=='P'||x.st=='A'?lf(x):'';h+='<div class=\"c\"><div class=\"r\" style=\"margin:0\"><span class=\"n\">'+E(x.n)+'</span><span class=\"g\">'+E(T[x.st]||x.st)+'</span></div>'+" +
  "'<div class=\"m\">'+E(x.s)+(x.c?' · '+E(x.c):'')+'</div><div class=\"r\"><span>🕐 '+E(x.d.slice(8)+'.'+x.d.slice(5,7))+' '+E(x.t)+(x.p?' <span class=\"m\">· '+E(x.p)+'</span>':'')+'</span>'+" +
  "(x.st=='P'?'<button class=\"b o\" data-i=\"'+E(x.i)+'\">'+(cf==x.i?T.y:T.x)+'</button>':'')+'</div>'+(l?'<div class=\"t\" style=\"font-size:13px;margin-top:4px\">⏳ '+l+'</div>':'')+'</div>'});" +
  "if(msg)h+='<div class=\"m e\">'+E(msg)+'</div>';document.getElementById('w').innerHTML=h}" +
  "document.addEventListener('click',function(v){var b=v.target.closest('button');if(!b)return;if(b.id=='rf')return go('r');var i=b.getAttribute('data-i');if(cf!=i){cf=i;H();return R()}cf=null;go('c:'+i)});" +
  "W.onEvent('chatDataChanged',R);R();setInterval(R,6e4);W.ready&&W.ready();";

const DIAGNOSES_JS =
  "var L={U:{h:'Tashxislarim',e:\"Tashxislar yo'q\",o:'Batafsil',p:'Dorilar',cp:'Retseptni nusxalash',ok:'Nusxalandi',er:\"Xatolik, qayta urinib ko'ring\"}," +
  "R:{h:'Мои диагнозы',e:'Диагнозов нет',o:'Подробнее',p:'Рецепт',cp:'Скопировать рецепт',ok:'Скопировано',er:'Ошибка, попробуйте ещё раз'}},op={},cur=null;" +
  "function R(){var d=D(),a=d.a||[];T=L[d.l]||L.U;var h='<div class=\"h\"><span>📄 '+T.h+'</span></div>';if(!a.length)h+='<div class=\"e m\">'+T.e+'</div>';" +
  "a.forEach(function(x){var f=op[x.i];h+='<div class=\"c\"><div class=\"r\" style=\"margin:0\"><span class=\"n\">'+E(x.n)+'</span><span class=\"m\">'+E(x.dt)+'</span></div>'+" +
  "'<div class=\"'+(f?'p q':'p')+'\">'+E(f?f.x:x.x)+(f&&f.p?'\\n\\n💊 '+T.p+': '+E(f.p):'')+'</div>'+(f&&f.p?'<div class=\"r\"><span></span><button class=\"b\" data-c=\"'+E(x.i)+'\">'+T.cp+'</button></div>':'')+" +
  "(f?'':'<div class=\"r\"><span></span><button class=\"b k\" data-i=\"'+E(x.i)+'\">'+T.o+'</button></div>')+'</div>'});" +
  "if(msg)h+='<div class=\"m e\">'+E(msg)+'</div>';document.getElementById('w').innerHTML=h}" +
  "document.addEventListener('click',function(v){var b=v.target.closest('button');if(!b)return;var c=b.getAttribute('data-c');" +
  "if(c){try{W.copyText(op[c].p.slice(0,256));msg=T.ok;H('success')}catch(e){msg=T.er}return R()}" +
  "var i=b.getAttribute('data-i');go('d:'+i,function(r){try{op={};op[i]=JSON.parse(r)}catch(e){msg=T.er}})});" +
  "W.onEvent('chatDataChanged',R);R();W.ready&&W.ready();";

const page = (js: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="w" id="w"></div><script>${BASE_JS}${js}</script></body></html>`;

export const APPOINTMENTS_WIDGET = page(APPOINTMENTS_JS);
export const DIAGNOSES_WIDGET = page(DIAGNOSES_JS);

/** Telegram limitlari: 32 KB xom, 4 KB siqilgan. */
export function widgetSize(html: string) {
  return { raw: Buffer.byteLength(html, 'utf8'), compressed: deflateSync(Buffer.from(html, 'utf8'), { level: 9 }).length };
}

const MAX_DATA = 1000; // chat_data chegarasi 1024 bayt — ozgina zaxira bilan

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');
const cut = (s: string | null | undefined, n: number) => {
  const v = (s || '').replace(/\s+/g, ' ').trim();
  return v.length > n ? `${v.slice(0, n - 1)}…` : v;
};

/** Ro'yxatni chat_data ga sig'adigan qilib qisqartiradi: avval matnni, keyin elementlar sonini. */
function fit<T>(lang: Language, items: T[], shrink: (item: T, level: number) => unknown): string {
  const l = lang === 'RU' ? 'R' : 'U';
  for (let count = items.length; count >= 0; count--) {
    for (let level = 0; level < 3; level++) {
      const json = JSON.stringify({ l, a: items.slice(0, count).map((item) => shrink(item, level)) });
      if (bytes(json) <= MAX_DATA) return json;
    }
  }
  return JSON.stringify({ l, a: [] });
}

const STATUS: Record<string, string> = { PENDING: 'P', ACCEPTED: 'A', COMPLETED: 'C', CANCELLED: 'X' };

/** Navbatlar vidjeti holati: avval faol (kutilmoqda/qabul qilingan) navbatlar, keyin oxirgilari. */
export function appointmentsData(
  lang: Language,
  list: Appointment[],
  helpers: { name: (item: { nameUz: string; nameRu: string } | null) => string; money: (v: number | null | undefined) => string },
) {
  const active = list
    .filter((a) => a.status === 'PENDING' || a.status === 'ACCEPTED')
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  const rest = list.filter((a) => !active.includes(a)).sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`));
  const items = [...active, ...rest].slice(0, 3);
  const limits = [
    [40, 28, 30],
    [28, 18, 18],
    [22, 12, 0],
  ];
  return fit(lang, items, (a, level) => {
    const [n, s, c] = limits[level];
    return {
      i: a.id,
      n: cut(`${a.doctor.firstName} ${a.doctor.lastName}`, n),
      s: cut(helpers.name(a.doctor.specialty), s),
      c: c ? cut(helpers.name(a.doctor.clinic), c) : '',
      d: a.date.split('T')[0],
      t: a.startTime,
      st: STATUS[a.status] || a.status,
      p: level < 2 ? helpers.money(a.finalPrice ?? a.doctor.price) : '',
    };
  });
}

/** Tashxislar vidjeti holati: qisqa matn; to'liq matn va retsept so'rov orqali olinadi. */
export function diagnosesData(lang: Language, list: Diagnosis[]) {
  const limits = [90, 60, 36];
  return fit(lang, list.slice(0, 3), (d, level) => ({
    i: d.id,
    n: cut(`${d.doctor.firstName} ${d.doctor.lastName}`, 28),
    dt: d.createdAt.split('T')[0],
    x: cut(d.description, limits[level]),
  }));
}

/** "Batafsil" so'roviga javob: to'liq tashxis va retsept (≤ 1024 bayt). */
export function diagnosisDetail(d: Diagnosis) {
  let x = d.description || '';
  let p = d.prescription || '';
  let json = JSON.stringify({ x, p });
  while (bytes(json) > MAX_DATA) {
    if (bytes(p) > bytes(x)) p = cut(p, Math.floor(p.length * 0.85));
    else x = cut(x, Math.floor(x.length * 0.85));
    json = JSON.stringify({ x, p });
  }
  return json;
}
