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
import type { Appointment, Diagnosis, Language, LiveQueue } from './api';

const CSS =
  '*{box-sizing:border-box}body{margin:0;font:15px/1.35 system-ui,sans-serif;color:var(--tg-theme-text-color,#111)}' +
  '.w{padding:calc(10px + var(--tg-content-safe-area-inset-top,0px)) calc(14px + var(--tg-content-safe-area-inset-right,0px)) calc(12px + var(--tg-content-safe-area-inset-bottom,0px)) calc(14px + var(--tg-content-safe-area-inset-left,0px));max-height:600px;overflow-y:auto}.h{display:flex;justify-content:space-between;align-items:center;font-weight:600}' +
  '.c{background:var(--tg-theme-secondary-bg-color,#f2f2f2);border-radius:14px;padding:10px 12px;margin-top:8px}' +
  '.n{font-weight:600}.m{color:var(--tg-theme-hint-color,#888);font-size:13px}' +
  '.r{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px}' +
  '.b{white-space:nowrap;border:0;border-radius:10px;padding:7px 12px;font:600 13px system-ui,sans-serif;background:var(--tg-theme-button-color,#e8b400);color:var(--tg-theme-button-text-color,#111)}' +
  '.o{background:none;color:var(--tg-theme-destructive-text-color,#d33);box-shadow:inset 0 0 0 1px currentColor}' +
  '.g{font-size:12px;padding:2px 8px;border-radius:9px;background:var(--tg-theme-bg-color,#fff);white-space:nowrap}' +
  '.e{text-align:center;padding:14px 0 4px}.t{color:var(--tg-theme-accent-text-color,#c79a00);font-weight:600}' +
  '.x{display:block;width:100%;text-align:left;white-space:normal;border:0;font:inherit;color:inherit}.big{font:700 34px/1.1 system-ui,sans-serif}' +
  '.bar{height:6px;border-radius:3px;background:var(--tg-theme-bg-color,#fff);overflow:hidden;margin-top:8px}.bar i{display:block;height:100%;background:var(--tg-theme-button-color,#3390ec)}' +
  '.y{background:var(--tg-theme-button-color,#3390ec);color:var(--tg-theme-button-text-color,#fff);border-radius:14px;padding:12px;font-weight:600;text-align:center;margin-top:8px}' +
  '.gr{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}' +
  '.g2{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}.g2 .c{margin:0;padding:10px;display:flex;align-items:center;min-height:44px}' +
  '.p{white-space:pre-wrap;margin-top:6px}.q{max-height:190px;overflow-y:auto}.k{background:none;color:var(--tg-theme-link-color,var(--tg-theme-button-color,#3390ec));box-shadow:inset 0 0 0 1px currentColor}.b.on{background:var(--tg-theme-button-color,#3390ec);color:var(--tg-theme-button-text-color,#fff)}';

/** Ikkala vidjet uchun umumiy JS: holatni o'qish, xavfsiz chiqarish, so'rov yuborish. */
const BASE_JS =
  "var W=window.TelegramWidget||{chatData:'{}',onEvent:function(){},request:function(){return Promise.reject({code:'NOT_ALLOWED'})}},T,msg='';" +
  "function D(){try{return JSON.parse(W.chatData||'{}')}catch(e){return{}}}" +
  "function E(s){return String(s==null?'':s).replace(/[&<>\"']/g,function(c){return'&#'+c.charCodeAt(0)+';'})}" +
  'function H(k){try{W.HapticFeedback&&W.HapticFeedback[k?"notificationOccurred":"selectionChanged"](k)}catch(e){}}' +
  "function go(c,f,q){if(!q){msg='…';R()}W.request(c).then(function(r){msg='';f?f(r&&r.result):msg=r&&r.result||'';q||H('success');R()},function(e){msg=T.er+(e&&e.code?' ('+e.code+')':'');q||H('error');R()})}";

const APPOINTMENTS_JS =
  "var L={U:{h:'Navbatlarim',e:\"Faol navbat yo'q\",x:'Bekor qilish',y:'Tasdiqlaysizmi?',P:'Kutilmoqda',A:'Qabul qilindi',C:'Tugallandi',X:'Bekor qilingan',W:\"To'lov kutilmoqda\",N:'Kelinmagan',k:'qoldi',s:'soat',mi:'daq',er:\"Xatolik, qayta urinib ko'ring\"}," +
  "R:{h:'Мои записи',e:'Активных записей нет',x:'Отменить',y:'Точно отменить?',P:'Ожидание',A:'Принят',C:'Завершён',X:'Отменён',W:'Ожидает оплаты',N:'Неявка',k:'осталось',s:'ч',mi:'мин',er:'Ошибка, попробуйте ещё раз'}},cf=null;" +
  // Toshkent vaqti (UTC+5) bo'yicha qabulgacha qolgan vaqt
  "function lf(a){var p=a.d.split('-'),h=a.t.split(':'),m=Math.round((Date.UTC(+p[0],p[1]-1,+p[2],h[0]-5,+h[1])-Date.now())/6e4);if(m<0||m>2880)return'';var hh=Math.floor(m/60);return T.k+': '+(hh?hh+' '+T.s+' ':'')+m%60+' '+T.mi}" +
  "function R(){var d=D(),a=d.a||[];T=L[d.l]||L.U;var h='<div class=\"h\"><span>📅 '+T.h+'</span><button class=\"b\" id=\"rf\">↻</button></div>';" +
  "if(!a.length)h+='<div class=\"e m\">'+T.e+'</div>';" +
  "a.forEach(function(x){var l=x.st=='P'||x.st=='A'?lf(x):'';h+='<div class=\"c\"><div class=\"r\" style=\"margin:0\"><span class=\"n\">'+E(x.n)+'</span><span class=\"g\">'+E(T[x.st]||x.st)+'</span></div>'+" +
  "'<div class=\"m\">'+E(x.s)+(x.c?' · '+E(x.c):'')+'</div><div class=\"r\"><span>🕐 '+E(x.d.slice(8)+'.'+x.d.slice(5,7))+' '+E(x.t)+(x.p?' <span class=\"m\">· '+E(x.p)+'</span>':'')+'</span>'+" +
  "('PAW'.indexOf(x.st)>=0?'<span>'+(x.st!='A'?'<button class=\"b o\" data-i=\"'+E(x.i)+'\">'+(cf==x.i?T.y:T.x)+'</button> ':'')+'<button class=\"b k\" data-w=\"'+E(x.i)+'\">📍</button></span>':'')+'</div>'+(l?'<div class=\"t\" style=\"font-size:13px;margin-top:4px\">⏳ '+l+'</div>':'')+'</div>'});" +
  "if(msg)h+='<div class=\"m e\">'+E(msg)+'</div>';document.getElementById('w').innerHTML=h}" +
  "document.addEventListener('click',function(v){var b=v.target.closest('button');if(!b)return;if(b.id=='rf')return go('r');var w=b.getAttribute('data-w');if(w)return go('W:'+w);var i=b.getAttribute('data-i');if(cf!=i){cf=i;H();return R()}cf=null;go('c:'+i)});" +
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

/**
 * Navbat olish (to'lov usuli bilan). chat_data: {l, m:'B'} — navbat olish,
 * {l, m:'K', n, d, t} — navbat olindi (bot yozadi; kuzatuv kartasi alohida keladi).
 * So'rovlar: R:off · C:region:off · D:clinic:off · T:doctor:date · P:doctor · B:doctor:date:HH:MM:usul(K|B|C)
 */
const BOOKING_JS = String.raw`var L={U:{h:'Navbat olish',r:'Hududni tanlang',c:'Klinikani tanlang',d:'Shifokorni tanlang',t:'Kun va vaqtni tanlang',b:'‹ Orqaga',mo:"Yana ko'rsatish",td:'Bugun',tm:'Ertaga',ns:"Bo'sh vaqt yo'q",er:"Xatolik, qayta urinib ko'ring",py:"To'lov usuli",K:"🏥 Klinikada to'layman",B:'🪙 BeCoin bilan',C:'💳 Click orqali',bl:'balans',nb:"BeCoin yetarli emas",nk:"Klinikada to'lash yopilgan (2 marta kelinmagan)",no:"Hozir to'lov usuli yo'q",ch:'Vaqtni o\'zgartirish',dn:'Navbat olindi ✓',dk:'Jonli navbat kartasi pastda'},
R:{h:'Запись к врачу',r:'Выберите регион',c:'Выберите клинику',d:'Выберите врача',t:'Выберите день и время',b:'‹ Назад',mo:'Показать ещё',td:'Сегодня',tm:'Завтра',ns:'Нет свободного времени',er:'Ошибка, попробуйте ещё раз',py:'Способ оплаты',K:'🏥 Оплачу в клинике',B:'🪙 Оплатить BeCoin',C:'💳 Оплатить через Click',bl:'баланс',nb:'Недостаточно BeCoin',nk:'Оплата в клинике закрыта (2 неявки)',no:'Сейчас нет способа оплаты',ch:'Изменить время',dn:'Вы записаны ✓',dk:'Карточка живой очереди ниже'}},
st=[],cu=null,sl=null,po=null,bk=0;
function dk(i){var d=new Date(Date.now()+18e6+i*864e5);return d.toISOString().slice(0,10)}
function J(r){try{return JSON.parse(r)}catch(e){return{e:T.er}}}
function ld(c,a){go(c,function(r){var j=J(r);if(j.e)return msg=j.e;cu.a=a&&cu.a?cu.a.concat(j.a):j.a;cu.n=j.n})}
function op(k,id,q){if(cu)st.push(cu);cu={k:k,id:id};sl=null;ld(q)}
function PY(){var h='<div class="m" style="margin-top:8px">'+T.py+'</div>';if(!po)return h+'<div class="m">…</div>';
var o=[];if(po.c)o.push('<button class="b k x" data-m="K">'+T.K+'</button>');
if(po.k)o.push('<button class="b x" data-m="C">'+T.C+' · '+E(po.p)+'</button>');
o.push(po.be?'<button class="b k x" data-m="B">'+T.B+' · '+T.bl+': '+E(po.b)+'</button>':'<div class="m">🪙 '+T.nb+' ('+T.bl+': '+E(po.b)+')</div>');
if(!po.c)o.push('<div class="m">'+T.nk+'</div>');if(!po.c&&!po.k&&!po.be)o.push('<div class="m">'+T.no+'</div>');
return h+o.join('<div style="height:6px"></div>')}
function BK(){var d=D(),h='<div class="h"><span>📋 '+T.h+'</span>'+(st.length&&!bk?'<button class="b k" data-b="1">'+T.b+'</button>':'')+'</div>';
if(d.m=='K')return h+'<div class="y">'+T.dn+'</div><div class="c"><b>'+E(d.n)+'</b><div>🕐 '+E(d.d.slice(8)+'.'+d.d.slice(5,7))+' '+E(d.t)+'</div><div class="m">👇 '+T.dk+'</div></div>';
if(bk)return h+'<div class="e m">…</div>';if(!cu){cu={k:'r'};ld('R:0');return h}
h+='<div class="m" style="margin-top:4px">'+T[cu.k]+'</div>';var a=cu.a;
if(cu.k=='t'&&sl)return h+'<div class="c"><b>'+E(cu.dn[1])+'</b><div class="m">'+E(cu.dn[2])+' · '+E(cu.dn[3])+'</div><div class="r" style="margin-top:4px"><span>🕐 '+E(cu.dt.slice(8)+'.'+cu.dt.slice(5,7))+' <b>'+E(sl)+'</b></span><button class="b k" data-cs="1">'+T.ch+'</button></div>'+PY()+'</div>';
if(cu.k=='t'){h+='<div class="r" style="justify-content:start">';[0,1].forEach(function(i){h+='<button class="b k'+(cu.dt==dk(i)?' on':'')+'" data-dt="'+dk(i)+'">'+(i?T.tm:T.td)+'</button>'});h+='</div>';
if(a){h+=a.length?'<div class="gr">'+a.map(function(t){return'<button class="b k'+(sl==t?' on':'')+'" data-s="'+E(t)+'">'+E(t)+'</button>'}).join('')+'</div>':'<div class="e m">'+T.ns+'</div>'}
return h}
var g=cu.k!='d';if(g)h+='<div class="g2">';(a||[]).forEach(function(x,i){h+='<button class="c x" data-p="'+i+'"><span class="n">'+E(x[1])+'</span>'+(x[2]?'<div class="m">'+E(x[2])+(x[3]?' · '+E(x[3]):'')+'</div>':'')+'</button>'});if(g)h+='</div>';
if(cu.n)h+='<button class="b k" style="width:100%;margin-top:8px" data-mo="1">'+T.mo+'</button>';return h}
function R(){var d=D();T=L[d.l]||L.U;document.getElementById('w').innerHTML=BK()+(msg?'<div class="m e">'+E(msg)+'</div>':'')}
document.addEventListener('click',function(v){var b=v.target.closest('button');if(!b||bk)return;var g=function(k){return b.getAttribute('data-'+k)};
if(g('cs')){sl=null;return R()}if(g('b')){if(sl){sl=null;return R()}cu=st.pop()||null;return R()}if(g('mo'))return ld(cu.k.toUpperCase()+':'+cu.id+':'+cu.a.length,1);
if(g('dt')){cu.dt=g('dt');cu.a=null;sl=null;return ld('T:'+cu.id+':'+cu.dt)}
if(g('s')){sl=g('s');H();if(!po)go('P:'+cu.id,function(r){var j=J(r);if(j.e)msg=j.e;else po=j},1);return R()}
var m=g('m');if(m){var c=cu;return go('B:'+c.id+':'+c.dt+':'+sl+':'+m,function(r){var j=J(r);if(j.e)msg=j.e;else{bk=1;st=[]}})}
var p=g('p');if(p==null)return;var x=cu.a[+p];if(cu.k=='r')op('c',x[0],'C:'+x[0]+':0');else if(cu.k=='c')op('d',x[0],'D:'+x[0]+':0');else{st.push(cu);cu={k:'t',id:x[0],dn:x,dt:dk(0)};sl=null;po=null;ld('T:'+x[0]+':'+cu.dt)}});
W.onEvent('chatDataChanged',function(){bk=0;R()});R();W.ready&&W.ready();`
  .replace(/\n/g, '');

/**
 * Jonli navbat + to'lov holati. chat_data: {l, i, n, s, c, d, t, u?} (u — Click havolasi).
 * So'rovlar: L:navbat (holat) · Y:navbat (BeCoin bilan to'lash)
 */
const TRACKER_JS = String.raw`var L={U:{lv:'Jonli navbat',ah:'Oldingizda',pp:'kishi',yt:'Sizning navbatingiz! Kabinetga kiring',cu:'Hozir qabulda',w:'Taxminiy kutish',dl:'Shifokor kechikmoqda',mi:'daq',s:'soat',dy:'kun',lf:'Qabulgacha',ci:"Klinikada ro'yxatdan o'tgansiz",C:"Qabul tugadi ✓ Tashxis «Tashxislarim» bo'limida",X:'Navbat bekor qilingan',N:'Qabulga kelinmadi',up:'Yangilandi',dn:'qabul qilindi',er:"Xatolik, qayta urinib ko'ring",wp:"To'lov kutilmoqda",hl:'Vaqt band turadi',pd:"To'langan ✓",pc:"Klinikada to'lanadi",ck:'💳 Click orqali',bc:'🪙 BeCoin bilan'},
R:{lv:'Живая очередь',ah:'Перед вами',pp:'чел.',yt:'Ваша очередь! Проходите в кабинет',cu:'Сейчас на приёме',w:'Примерное ожидание',dl:'Врач задерживается',mi:'мин',s:'ч',dy:'дн',lf:'До приёма',ci:'Вы отметились в клинике',C:'Приём завершён ✓ Диагноз в «Мои диагнозы»',X:'Запись отменена',N:'Неявка',up:'Обновлено',dn:'принято',er:'Ошибка, попробуйте ещё раз',wp:'Ожидается оплата',hl:'Время забронировано ещё',pd:'Оплачено ✓',pc:'Оплата в клинике',ck:'💳 Через Click',bc:'🪙 Оплатить BeCoin'}},lv=null,lt=0;
function fm(m){m=Math.max(0,Math.round(m));var d=Math.floor(m/1440),h=Math.floor(m%1440/60);return d?d+' '+T.dy+' '+h+' '+T.s:(h?h+' '+T.s+' ':'')+m%60+' '+T.mi}
function PB(d,y){var b='<div class="r" style="justify-content:start">'+(d.u?'<button class="b" data-u="1">'+T.ck+'</button>':'')+'<button class="b k" data-y="1">'+T.bc+'</button></div>';
if(!y)return'';if(y.p)return'<div class="t" style="margin-top:4px">'+T.pd+(y.m?' · '+E(y.m):'')+'</div>';
if(v().s=='W')return'<div class="c"><b>💳 '+T.wp+' · '+E(y.a)+'</b>'+(y.h!=null?'<div class="m">⏳ '+T.hl+': '+y.h+' '+T.mi+'</div>':'')+b+'</div>';
return'<div class="m" style="margin-top:4px">💰 '+T.pc+': '+E(y.a)+'</div>'+('PA'.indexOf(v().s)>=0&&y.a?b:'')}
function v(){return lv||{}}
function R(){var d=D();T=L[d.l]||L.U;var h='<div class="h"><span>📍 '+T.lv+'</span><button class="b" id="rf">↻</button></div><div class="c"><div class="n">'+E(d.n)+'</div><div class="m">'+E(d.s)+(d.c?' · '+E(d.c):'')+'</div><div>🕐 '+E((d.d||'').slice(8)+'.'+(d.d||'').slice(5,7))+' '+E(d.t)+'</div>';
var o=v(),q=o.q;if(o.ci)h+='<div class="t" style="font-size:13px;margin-top:4px">✓ '+T.ci+'</div>';h+=PB(d,o.y)+'</div>';
if(T[o.s]&&'CXN'.indexOf(o.s)>=0)h+='<div class="y">'+T[o.s]+'</div>';
else if(q&&q.y)h+='<div class="y">🔔 '+T.yt+'</div>';
else if(q){h+='<div class="c"><div class="r" style="margin:0"><span>'+T.ah+'</span><span class="m">'+q.d+'/'+q.t+' '+T.dn+'</span></div><div><span class="big">'+q.a+'</span> '+T.pp+'</div><div class="bar"><i style="width:'+Math.round(q.d*100/Math.max(1,q.t))+'%"></i></div>'+
(q.c?'<div class="m" style="margin-top:6px">'+T.cu+': '+E(q.c)+'</div>':'')+'<div class="t" style="margin-top:4px">⏳ '+T.w+': ~'+fm(q.w)+'</div>'+(q.l>5?'<div class="m" style="color:var(--tg-theme-destructive-text-color,#d33)">'+T.dl+' ~'+fm(q.l)+'</div>':'')+'</div>'}
else if(o.s&&o.s!='W'&&d.d){var p=d.d.split('-'),t=d.t.split(':'),m=(Date.UTC(+p[0],p[1]-1,+p[2],t[0]-5,+t[1])-Date.now())/6e4;if(m>0)h+='<div class="c"><div class="m">'+T.lf+'</div><div class="big">'+fm(m)+'</div></div>'}
document.getElementById('w').innerHTML=h+(o.u?'<div class="m" style="margin-top:6px;text-align:right">'+T.up+' '+E(o.u)+'</div>':'')+(msg?'<div class="m e">'+E(msg)+'</div>':'')}
function tk(f){var d=D(),n=Date.now(),iv=lv&&(lv.q||lv.s=='W')?2e4:12e4;if(!d.i||!f&&n-lt<iv)return;lt=n;go('L:'+d.i,function(r){try{var j=JSON.parse(r);if(j.e){msg=j.e;return}if(j.q&&j.q.y&&!(lv&&lv.q&&lv.q.y))H('warning');lv=j}catch(e){}},!f)}
document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;if(b.id=='rf')return tk(1);
if(b.getAttribute('data-u')){try{W.openLink(D().u)}catch(x){msg=T.er;R()}return}
if(b.getAttribute('data-y'))go('Y:'+D().i,function(r){msg=r||'';lt=0;setTimeout(function(){tk(1)},300)})});
W.onEvent('chatDataChanged',function(){R();tk(1)});R();tk(1);setInterval(function(){tk()},5e3);setInterval(R,6e4);W.ready&&W.ready();`
  .replace(/\n/g, '');

const page = (js: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="w" id="w"></div><script>${BASE_JS}${js}</script></body></html>`;

export const APPOINTMENTS_WIDGET = page(APPOINTMENTS_JS);
export const DIAGNOSES_WIDGET = page(DIAGNOSES_JS);
export const BOOKING_WIDGET = page(BOOKING_JS);
export const TRACKER_WIDGET = page(TRACKER_JS);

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

const STATUS: Record<string, string> = { PENDING: 'P', ACCEPTED: 'A', COMPLETED: 'C', CANCELLED: 'X', PAYMENT_PENDING: 'W', NO_SHOW: 'N' };

/** Navbatlar vidjeti holati: avval faol (kutilmoqda/qabul qilingan) navbatlar, keyin oxirgilari. */
export function appointmentsData(
  lang: Language,
  list: Appointment[],
  helpers: { name: (item: { nameUz: string; nameRu: string } | null) => string; money: (v: number | null | undefined) => string },
) {
  const active = list
    .filter((a) => a.status === 'PENDING' || a.status === 'ACCEPTED' || a.status === 'PAYMENT_PENDING')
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

/** Ro'yxat sahifasi: javob 1024 baytga sig'adigan qilib bo'laklanadi. {a, n: keyingi offset | 0} */
export function pageOf(items: unknown[], offset: number) {
  const a: unknown[] = [];
  let i = offset;
  for (; i < items.length; i++) {
    const next = JSON.stringify({ a: [...a, items[i]], n: i + 1 });
    if (bytes(next) > MAX_DATA) break;
    a.push(items[i]);
  }
  return JSON.stringify({ a, n: i < items.length ? i : 0 });
}

/** Jonli kuzatuv rejimidagi chat_data (shifokor, vaqt). Navbat holati so'rov orqali olinadi. */
export function trackerData(
  lang: Language,
  live: LiveQueue,
  helpers: { name: (item: { nameUz: string; nameRu: string } | null) => string },
  paymentUrl?: string | null,
) {
  return JSON.stringify({
    l: lang === 'RU' ? 'R' : 'U',
    m: 'L',
    i: live.id,
    n: cut(`${live.doctor.firstName} ${live.doctor.lastName}`, 60),
    s: cut(helpers.name(live.doctor.specialty), 60),
    c: cut(helpers.name(live.doctor.clinic), 60),
    d: live.date,
    t: live.startTime,
    ...(paymentUrl ? { u: paymentUrl } : {}),
  });
}
