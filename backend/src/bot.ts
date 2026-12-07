import { Context, Markup, Telegraf } from 'telegraf';
import { ApiError, BeesApi, Language, LiveQueue, PaymentMethod } from './api';
import { dayNames, name, statusLabels, t } from './i18n';
import { APPOINTMENTS_WIDGET, BOOKING_WIDGET, DIAGNOSES_WIDGET, TRACKER_WIDGET, trackerData, pageOf, appointmentsData, diagnosesData, diagnosisDetail } from './widgets';

/** Suhbat holati (har bir chat uchun, xotirada). */
interface Session {
  step?: 'phone' | 'menu' | 'real_name' | 'patient_name' | 'queue_ticket';
  /** Jonli navbatini kuzatayotgan shifokor */
  queueDoctorId?: string;
  patientName?: string;
  lang?: Language;
  registered?: boolean;
  realNameConfirmed?: boolean;
  regionId?: string;
  clinicId?: string;
  specialtyId?: string;
  doctorId?: string;
  date?: string;
  slot?: string; // "09:00-09:30"
}

type Keyboard = ReturnType<typeof Markup.inlineKeyboard>;

export function createBot(token: string, api: BeesApi, webAppUrl: string, log = console, widgetsEnabled = true) {
  const bot = new Telegraf(token);
  /** Bot API 10.4 metodlari — telegraf typinglarida hali yo'q, shuning uchun to'g'ridan-to'g'ri chaqiramiz. */
  const raw = (method: string, payload: Record<string, unknown>) => (bot.telegram as any).callApi(method, payload);
  let widgetsAvailable = widgetsEnabled;
  const sessions = new Map<number, Session>();

  const session = (chatId: number) => {
    let s = sessions.get(chatId);
    if (!s) {
      s = {};
      sessions.set(chatId, s);
    }
    return s;
  };

  const chatOf = (ctx: Context) => ctx.chat!.id;
  const money = (lang: Language | undefined, value: number | null | undefined) =>
    `${(value ?? 0).toLocaleString()} ${t(lang, 'currency')}`;

  /** Xabarni tahrirlaydi, bo'lmasa yangisini yuboradi. */
  async function show(ctx: Context, text: string, kb: Keyboard, markdown = false) {
    const extra = markdown ? { parse_mode: 'Markdown' as const, ...kb } : kb;
    try {
      await ctx.editMessageText(text, extra);
    } catch {
      await ctx.reply(text, extra);
    }
  }

  const backKb = (lang: Language | undefined, action: string, label = 'back') =>
    Markup.inlineKeyboard([[Markup.button.callback(t(lang, label), action)]]);

  const helpers = (lang: Language | undefined) => ({
    name: (item: { nameUz: string; nameRu: string } | null) => name(lang, item),
    money: (v: number | null | undefined) => money(lang, v),
  });

  /**
   * Vidjet yuboradi. Server vidjetni qabul qilmasa (eski API, limit va h.k.)
   * false qaytaradi — chaqiruvchi oddiy matnli ko'rinishni ko'rsatadi.
   */
  async function sendWidget(ctx: Context | number, html: string, chatData: string, kb: Keyboard) {
    if (!widgetsAvailable) return false;
    try {
      await raw('sendWidget', {
        chat_id: typeof ctx === 'number' ? ctx : chatOf(ctx),
        html,
        chat_data: chatData,
        allow_queries: true,
        reply_markup: kb.reply_markup,
      });
      // Menyu xabarini o'chiramiz, chat tartibli tursin
      if (typeof ctx !== 'number' && ctx.callbackQuery) await ctx.deleteMessage().catch(() => undefined);
      return true;
    } catch (err: any) {
      const description = String(err?.response?.description || err?.message || err);
      log.warn('sendWidget ishlamadi, matnli ko‘rinish yuborilmoqda:', description);
      if (/method not found|not found|unknown method/i.test(description)) widgetsAvailable = false;
      return false;
    }
  }

  const widgetKb = (lang: Language | undefined, textAction: string) =>
    Markup.inlineKeyboard([
      [Markup.button.callback(lang === 'RU' ? '📝 Текстом' : '📝 Matn ko‘rinishida', textAction)],
      [Markup.button.callback(t(lang, 'main_menu'), 'menu')],
    ]);

  /** Tugmalarni 2 tadan qatorga joylaydi. */
  function pairs<T>(items: T[]): T[][] {
    const rows: T[][] = [];
    for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
    return rows;
  }

  /** [id, nom, ...] ro'yxatini nom bo'yicha alifbo tartibida saralaydi. */
  const sortByName = (items: string[][], lang: Language) =>
    items.sort((a, b) => a[1].localeCompare(b[1], lang === 'RU' ? 'ru' : 'uz'));

  const langKb = Markup.inlineKeyboard([
    [Markup.button.callback("🇺🇿 O'zbek tili", 'lang_uz')],
    [Markup.button.callback('🇷🇺 Русский язык', 'lang_ru')],
  ]);

  /** Ro'yxatdan o'tmagan foydalanuvchini /start ga yo'naltiradi. */
  async function ensureRegistered(ctx: Context, s: Session): Promise<boolean> {
    if (s.registered && s.realNameConfirmed) return true;
    const user = await api.findUser(chatOf(ctx));
    if (user) {
      s.registered = true;
      s.lang = s.lang || user.language;
      s.realNameConfirmed = Boolean(user.realNameConfirmedAt);
      if (s.realNameConfirmed) return true;
      await askRealName(ctx, s);
      return false;
    }
    await ctx.reply(t(s.lang, 'need_start'));
    return false;
  }

  async function askRealName(ctx: Context, s: Session) {
    s.step = 'real_name';
    await ctx.reply(s.lang === 'RU'
      ? '✍️ Чтобы пользоваться ботом, напишите ваши настоящие имя и фамилию одним сообщением. Имя из Telegram не используется.'
      : '✍️ Botdan foydalanish uchun haqiqiy ism va familiyangizni bitta xabarda yozing. Telegramdagi ism olinmaydi.',
      { reply_markup: { force_reply: true, input_field_placeholder: s.lang === 'RU' ? 'Имя Фамилия' : 'Ism Familiya' } });
  }

  /* ══════════════════ Asosiy menyu ══════════════════ */

  async function showMainMenu(ctx: Context, s: Session, forceReply = false) {
    const text = `🏥 *Bee's Medical*\n\n${t(s.lang, 'main_menu')}`;
    const kb = Markup.inlineKeyboard([
      [Markup.button.callback(t(s.lang, 'book'), 'book')],
      [Markup.button.callback(t(s.lang, 'my_appointments'), 'my_appointments')],
      [Markup.button.callback(t(s.lang, 'my_diagnoses'), 'my_diagnoses')],
      [Markup.button.webApp(t(s.lang, 'open_app'), webAppUrl)],
      [Markup.button.callback(t(s.lang, 'settings'), 'change_lang')],
    ]);
    if (forceReply) await ctx.replyWithMarkdown(text, kb);
    else await show(ctx, text, kb, true);
  }

  async function askPhone(ctx: Context) {
    const s = session(chatOf(ctx));
    const existing = await api.findUser(chatOf(ctx));
    if (existing) {
      s.registered = true;
      s.realNameConfirmed = Boolean(existing.realNameConfirmedAt);
      await api.setLanguage(chatOf(ctx), s.lang || 'UZ');
      await ctx.reply(t(s.lang, 'lang_set'), { reply_markup: { remove_keyboard: true } });
      if (s.realNameConfirmed) {
        s.step = 'menu';
        await showMainMenu(ctx, s, true);
      } else await askRealName(ctx, s);
      return;
    }
    await ctx.reply(t(s.lang, 'send_phone'), {
      reply_markup: {
        keyboard: [[{ text: t(s.lang, 'send_phone_btn'), request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    });
  }

  /* ══════════════════ Navbat olish ══════════════════ */

  /** Navbat olish vidjeti; ishlamasa — eski tugmali usul. */
  async function showBookingOptions(ctx: Context) {
    const s = session(chatOf(ctx));
    const data = JSON.stringify({ l: s.lang === 'RU' ? 'R' : 'U', m: 'B' });
    const kb = Markup.inlineKeyboard([
      [Markup.button.callback(s.lang === 'RU' ? '📝 Обычным способом' : '📝 Oddiy usulda', 'book_text')],
      [Markup.button.callback(t(s.lang, 'main_menu'), 'menu')],
    ]);
    if (await sendWidget(ctx, BOOKING_WIDGET, data, kb)) return;
    await showRegions(ctx);
  }

  async function startBooking(ctx: Context) {
    const s = session(chatOf(ctx));
    if (!(await ensureRegistered(ctx, s))) return;
    s.patientName = undefined;
    s.step = 'patient_name';
    await ctx.reply(s.lang === 'RU' ? '✍️ Перед записью напишите имя и фамилию пациента одним сообщением.' : '✍️ Navbat olishdan oldin bemorning ismi va familiyasini bitta xabarda yozing.');
  }

  /** Olingan navbat uchun jonli kuzatuv kartasini yuboradi. */
  async function sendTracker(chatId: number, lang: Language | undefined, appointmentId: string, paymentUrl?: string | null) {
    const live = await api.liveQueue(chatId, appointmentId);
    const ru = lang === 'RU';
    // To'lanmagan faol navbat uchun Click havolasi (Click ulanmagan bo'lsa — yo'q)
    const unpaid = live.payment.status !== 'PAID' && ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(live.status) && live.payment.amount > 0;
    if (!paymentUrl && unpaid) {
      paymentUrl = (await api.payAppointment(chatId, appointmentId, 'CLICK').catch(() => null))?.paymentUrl || null;
    }
    const rows = [
      ...(paymentUrl && unpaid ? [[Markup.button.url(ru ? '💳 Оплатить через Click' : '💳 Click orqali to‘lash', paymentUrl)]] : []),
      [Markup.button.callback(t(lang, 'my_appointments'), 'my_appointments')],
      [Markup.button.callback(t(lang, 'main_menu'), 'menu')],
    ];
    const kb = Markup.inlineKeyboard(rows);
    if (await sendWidget(chatId, TRACKER_WIDGET, trackerData(lang || 'UZ', live, helpers(lang), unpaid ? paymentUrl : null), kb)) return true;
    // Vidjet ishlamasa: Click kutilayotgan bo'lsa, to'lov tugmasini oddiy xabar bilan yuboramiz
    if (live.status === 'PAYMENT_PENDING' && paymentUrl) {
      await bot.telegram.sendMessage(
        chatId,
        ru
          ? `💳 Запись забронирована на ${live.payment.holdMinutesLeft ?? 20} мин. Оплатите через Click, чтобы подтвердить её.`
          : `💳 Navbat ${live.payment.holdMinutesLeft ?? 20} daqiqaga band qilindi. Tasdiqlash uchun Click orqali to‘lang.`,
        kb,
      );
    }
    return false;
  }

  async function showRegions(ctx: Context) {
    const s = session(chatOf(ctx));
    const regions = await api.regions();
    const sorted = [...regions].sort((a, b) => name(s.lang, a).localeCompare(name(s.lang, b), s.lang === 'RU' ? 'ru' : 'uz'));
    const rows = pairs(sorted.map((r) => Markup.button.callback(name(s.lang, r), `region_${r.id}`)));
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'menu')]);
    await show(ctx, t(s.lang, 'select_region'), Markup.inlineKeyboard(rows));
  }

  async function showClinics(ctx: Context, regionId: string) {
    const s = session(chatOf(ctx));
    const clinics = await api.clinics(regionId);
    if (!clinics.length) return show(ctx, t(s.lang, 'no_clinics'), backKb(s.lang, 'back_regions'));
    const sorted = [...clinics].sort((a, b) => name(s.lang, a).localeCompare(name(s.lang, b), s.lang === 'RU' ? 'ru' : 'uz'));
    const rows = pairs(sorted.map((c) => Markup.button.callback(name(s.lang, c), `clinic_${c.id}`)));
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'back_regions')]);
    await show(ctx, t(s.lang, 'select_clinic'), Markup.inlineKeyboard(rows));
  }

  async function showSpecialties(ctx: Context, clinicId: string) {
    const s = session(chatOf(ctx));
    const specialties = await api.specialties(clinicId);
    if (!specialties.length) return show(ctx, t(s.lang, 'no_specialties'), backKb(s.lang, 'back_clinics'));
    const rows = specialties.map((sp) => [Markup.button.callback(`🏷 ${name(s.lang, sp)}`, `spec_${sp.id}`)]);
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'back_clinics')]);
    await show(ctx, t(s.lang, 'select_specialty'), Markup.inlineKeyboard(rows));
  }

  async function showDoctors(ctx: Context) {
    const s = session(chatOf(ctx));
    if (!s.clinicId) return showRegions(ctx);
    const doctors = await api.doctors(s.clinicId, s.specialtyId);
    if (!doctors.length) return show(ctx, t(s.lang, 'no_doctors'), backKb(s.lang, 'back_specialties'));
    const rows = doctors.map((d) => [
      Markup.button.callback(`👨‍⚕️ ${d.firstName} ${d.lastName} — ${money(s.lang, d.price)}`, `doc_${d.id}`),
    ]);
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'back_specialties')]);
    await show(ctx, t(s.lang, 'select_doctor'), Markup.inlineKeyboard(rows));
  }

  async function showDates(ctx: Context) {
    const s = session(chatOf(ctx));
    const names = dayNames[s.lang || 'UZ'];
    const buttons = [];
    // Navbat faqat bugun va ertaga uchun (Toshkent vaqti, UTC+5) — API ham shuni tekshiradi.
    for (let i = 0; i < 2; i++) {
      const d = new Date(Date.now() + 5 * 3600 * 1000);
      d.setUTCDate(d.getUTCDate() + i);
      const dateStr = d.toISOString().split('T')[0];
      const label = `${names[d.getUTCDay()]}, ${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      buttons.push(Markup.button.callback(label, `date_${dateStr}`));
    }
    const rows = [];
    for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'back_doctors')]);
    await show(ctx, t(s.lang, 'select_date'), Markup.inlineKeyboard(rows));
  }

  async function showSlots(ctx: Context, date: string) {
    const s = session(chatOf(ctx));
    if (!s.doctorId) return showRegions(ctx);
    const slots = await api.slots(s.doctorId, date);
    if (!slots.length) return show(ctx, t(s.lang, 'no_slots'), backKb(s.lang, 'back_dates'));
    const buttons = slots.map((sl) => Markup.button.callback(`🕐 ${sl.start}`, `slot_${sl.start}-${sl.end}`));
    const rows = [];
    for (let i = 0; i < buttons.length; i += 3) rows.push(buttons.slice(i, i + 3));
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'back_dates')]);
    await show(ctx, t(s.lang, 'select_slot'), Markup.inlineKeyboard(rows));
  }

  async function showConfirm(ctx: Context) {
    const s = session(chatOf(ctx));
    if (!s.doctorId) return showRegions(ctx);
    const doctor = await api.doctor(s.doctorId);
    const [startTime, endTime] = (s.slot || '').split('-');
    const sp = name(s.lang, doctor.specialty);
    const clinic = name(s.lang, doctor.clinic);
    const text =
      s.lang === 'RU'
        ? `✅ *Подтвердите запись:*\n\n👨‍⚕️ Врач: *${doctor.firstName} ${doctor.lastName}*\n🏷 Специальность: ${sp}\n🏥 Клиника: ${clinic}\n📅 Дата: ${s.date}\n🕐 Время: ${startTime} — ${endTime}\n💰 Цена: ${money(s.lang, doctor.price)}`
        : `✅ *Tasdiqlang:*\n\n👨‍⚕️ Shifokor: *${doctor.firstName} ${doctor.lastName}*\n🏷 Mutaxassislik: ${sp}\n🏥 Klinika: ${clinic}\n📅 Sana: ${s.date}\n🕐 Vaqt: ${startTime} — ${endTime}\n💰 Narx: ${money(s.lang, doctor.price)}`;
    const ru = s.lang === 'RU';
    const opts = await api.paymentOptions(chatOf(ctx), s.doctorId).catch(() => null);
    const rows = [];
    if (!opts || opts.canPayAtClinic) rows.push([Markup.button.callback(ru ? '🏥 Оплачу в клинике' : '🏥 Klinikada to‘layman', 'confirm_book_K')]);
    if (opts?.clickEnabled) rows.push([Markup.button.callback(ru ? '💳 Оплатить через Click' : '💳 Click orqali to‘lash', 'confirm_book_C')]);
    if (opts?.becoinEnough) {
      rows.push([Markup.button.callback(`🪙 BeCoin (${ru ? 'баланс' : 'balans'}: ${money(s.lang, opts.becoinBalance)})`, 'confirm_book_B')]);
    }
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'back_dates')]);
    let note = '';
    if (opts && !opts.canPayAtClinic) note += ru ? '\n\n⚠️ Оплата в клинике закрыта (2 неявки).' : '\n\n⚠️ Klinikada to‘lash yopilgan (2 marta kelinmagan).';
    if (opts && !opts.becoinEnough && opts.price > 0) {
      note += ru ? `\n🪙 Баланс BeCoin: ${money(s.lang, opts.becoinBalance)}` : `\n🪙 BeCoin balansi: ${money(s.lang, opts.becoinBalance)}`;
    }
    await show(ctx, text + note + (ru ? '\n\n*Способ оплаты:*' : '\n\n*To‘lov usuli:*'), Markup.inlineKeyboard(rows), true);
  }

  async function confirmBooking(ctx: Context, paymentMethod: PaymentMethod = 'PAY_AT_CLINIC') {
    const s = session(chatOf(ctx));
    if (!s.doctorId || !s.date || !s.slot) return;
    if (!(await ensureRegistered(ctx, s))) return;
    if (!s.patientName) return startBooking(ctx);
    const [startTime, endTime] = s.slot.split('-');
    try {
      const created = await api.createAppointment({ telegramId: chatOf(ctx), doctorId: s.doctorId, date: s.date, startTime, endTime, paymentMethod, patientName: s.patientName });
      s.patientName = undefined;
      await show(ctx, t(s.lang, 'booked'), backKb(s.lang, 'menu', 'main_menu'));
      await sendTracker(chatOf(ctx), s.lang, created.id, created.paymentUrl).catch((err) => log.warn('Kuzatuv kartasi yuborilmadi', err));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        return show(ctx, t(s.lang, 'slot_taken'), backKb(s.lang, 'back_dates'));
      }
      if (err instanceof ApiError && err.status === 400) {
        // Masalan: BeCoin yetarli emas, klinikada to'lash yopilgan
        return show(ctx, `⚠️ ${err.message}`, backKb(s.lang, 'back_dates'));
      }
      log.error('Booking error', err);
      await show(ctx, t(s.lang, 'error'), backKb(s.lang, 'menu', 'main_menu'));
    }
  }

  /* ══════════════════ Navbatlarim / Tashxislarim ══════════════════ */

  async function showMyAppointments(ctx: Context, asText = false) {
    const s = session(chatOf(ctx));
    if (!(await ensureRegistered(ctx, s))) return;
    const appointments = await api.appointments(chatOf(ctx));
    if (!asText && appointments.length) {
      const data = appointmentsData(s.lang || 'UZ', appointments, helpers(s.lang));
      if (await sendWidget(ctx, APPOINTMENTS_WIDGET, data, widgetKb(s.lang, 'my_appointments_text'))) return;
    }
    if (!appointments.length) return show(ctx, t(s.lang, 'no_appointments'), backKb(s.lang, 'menu', 'main_menu'));

    let text = s.lang === 'RU' ? '📅 *Мои записи:*\n\n' : '📅 *Navbatlarim:*\n\n';
    const cancelRows = [];
    for (const a of appointments) {
      const status = statusLabels[a.status];
      text += `${status?.emoji || '⚪'} *${a.doctor.firstName} ${a.doctor.lastName}*\n`;
      text += `   🏥 ${name(s.lang, a.doctor.clinic)}\n`;
      text += `   📅 ${a.date.split('T')[0]} | 🕐 ${a.startTime}—${a.endTime}\n`;
      text += `   💰 ${money(s.lang, a.finalPrice ?? a.doctor.price)} | ${status?.[s.lang || 'UZ'] || a.status}\n`;
      if (a.diagnosis) {
        text += `   📋 ${s.lang === 'RU' ? 'Диагноз' : 'Tashxis'}: ${a.diagnosis.description}\n`;
        if (a.diagnosis.prescription) text += `   💊 ${s.lang === 'RU' ? 'Рецепт' : 'Dorilar'}: ${a.diagnosis.prescription}\n`;
      }
      text += '\n';
      if (a.status === 'PENDING') {
        cancelRows.push([
          Markup.button.callback(`❌ ${a.doctor.firstName} ${a.doctor.lastName} (${a.startTime})`, `cancel_app_${a.id}`),
        ]);
      }
    }
    const kb = Markup.inlineKeyboard([...cancelRows, [Markup.button.callback(t(s.lang, 'main_menu'), 'menu')]]);
    await show(ctx, text, kb, true);
  }

  async function cancelAppointment(ctx: Context, appointmentId: string) {
    const s = session(chatOf(ctx));
    try {
      await api.cancelAppointment(chatOf(ctx), appointmentId);
      await ctx.answerCbQuery(t(s.lang, 'cancelled'));
      await showMyAppointments(ctx, true);
    } catch {
      await ctx.answerCbQuery(t(s.lang, 'error'));
    }
  }

  async function showMyDiagnoses(ctx: Context, asText = false) {
    const s = session(chatOf(ctx));
    if (!(await ensureRegistered(ctx, s))) return;
    const diagnoses = await api.diagnoses(chatOf(ctx));
    if (!asText && diagnoses.length) {
      const data = diagnosesData(s.lang || 'UZ', diagnoses);
      if (await sendWidget(ctx, DIAGNOSES_WIDGET, data, widgetKb(s.lang, 'my_diagnoses_text'))) return;
    }
    if (!diagnoses.length) return show(ctx, t(s.lang, 'no_diagnoses'), backKb(s.lang, 'menu', 'main_menu'));

    let text = s.lang === 'RU' ? '📄 *Мои диагнозы:*\n\n' : '📄 *Tashxislarim:*\n\n';
    for (const d of diagnoses) {
      text += `👨‍⚕️ *${d.doctor.firstName} ${d.doctor.lastName}*\n`;
      text += `   📅 ${d.createdAt.split('T')[0]}\n`;
      text += `   📋 ${d.description}\n`;
      if (d.prescription) text += `   💊 ${s.lang === 'RU' ? 'Рецепт' : 'Dorilar'}: ${d.prescription}\n`;
      if (d.appointment?.finalPrice != null) text += `   💰 ${money(s.lang, d.appointment.finalPrice)}\n`;
      text += '\n';
    }
    await show(ctx, text, backKb(s.lang, 'menu', 'main_menu'), true);
  }

  /* ══════════════════ Vidjet so'rovlari (Bot API 10.4) ══════════════════ */

  /** Foydalanuvchi tilini aniqlaydi (sessiya bo'lmasa — API dan). */
  async function langOf(telegramId: number): Promise<Language> {
    const cached = sessions.get(telegramId)?.lang;
    if (cached) return cached;
    const user = await api.findUser(telegramId).catch(() => null);
    return user?.language || 'UZ';
  }

  /** Vidjet/tugma kodi → to'lov usuli. */
  const METHODS: Record<string, PaymentMethod> = { K: 'PAY_AT_CLINIC', B: 'BECOIN', C: 'CLICK' };

  /** Jonli navbat javobi (vidjet ichida ko'rsatiladi). */
  const liveAnswer = (live: LiveQueue, lang: Language) => {
    const now = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(11, 16);
    const q = live.queue;
    return JSON.stringify({
      s: ({ PENDING: 'P', ACCEPTED: 'A', COMPLETED: 'C', CANCELLED: 'X', NO_SHOW: 'N', PAYMENT_PENDING: 'W' } as Record<string, string>)[live.status] || live.status,
      y: {
        p: live.payment.status === 'PAID' ? 1 : 0,
        m: ({ BECOIN: 'BeCoin', CLICK: 'Click' } as Record<string, string>)[live.payment.method || ''] || '',
        a: live.payment.amount > 0 ? money(lang, live.payment.amount) : '',
        h: live.payment.holdMinutesLeft,
      },
      ci: live.checkedIn ? 1 : 0,
      q: q ? { a: q.ahead, t: q.total, d: q.done, c: q.currentTime, y: q.isYourTurn ? 1 : 0, l: q.delayMinutes, w: q.waitMinutes } : null,
      u: now,
    });
  };

  async function handleWidgetQuery(query: any) {
    const answer = (data?: string) =>
      raw('answerWidgetQuery', { widget_query_id: query.id, ...(data !== undefined ? { data } : {}) }).catch((err: unknown) =>
        log.warn('answerWidgetQuery xatosi', err),
      );
    const telegramId: number | undefined = query.from?.id;
    const chatId: number | undefined = query.chat?.id;
    const messageId: number | undefined = query.message_id;
    const data = String(query.data || '');
    if (!telegramId) return answer();
    const lang = await langOf(telegramId);
    const ru = lang === 'RU';
    // Faqat o'z shaxsiy chatidagi vidjet: boshqa odamning navbatini boshqarib bo'lmaydi
    if (!chatId || chatId !== telegramId) return answer(ru ? 'Доступно только в личном чате с ботом' : 'Faqat bot bilan shaxsiy chatda ishlaydi');
    const user = await api.findUser(telegramId).catch(() => null);
    if (!user?.realNameConfirmedAt) return answer(ru ? 'Сначала напишите боту /start и укажите ваши настоящие имя и фамилию' : 'Avval botga /start yozib, haqiqiy ism-familiyangizni kiriting');

    const refreshAppointments = async () => {
      const list = await api.appointments(telegramId);
      const chat_data = appointmentsData(lang, list, helpers(lang));
      await raw('editMessageWidgetData', { chat_id: chatId, message_id: messageId, chat_data }).catch((err: any) => {
        // Holat o'zgarmagan bo'lsa Telegram xato qaytaradi — bu normal
        if (!/not modified/i.test(String(err?.response?.description || ''))) log.warn('editMessageWidgetData xatosi', err);
      });
    };

    try {
      if (data === 'r') {
        await refreshAppointments();
        return answer(ru ? 'Обновлено' : 'Yangilandi');
      }
      if (data.startsWith('c:')) {
        await api.cancelAppointment(telegramId, data.slice(2));
        await refreshAppointments();
        return answer(t(lang, 'cancelled').replace(/^❌\s*/, ''));
      }
      // ── Navbat olish vidjeti ──
      const parts = data.split(':');
      const off = (v: string | undefined) => Math.max(0, Math.min(500, Number(v) || 0));
      if (parts[0] === 'R') {
        const list = await api.regions();
        return answer(pageOf(sortByName(list.map((r) => [r.id, name(lang, r)]), lang), off(parts[1])));
      }
      if (parts[0] === 'C') {
        const list = await api.clinics(parts[1]);
        return answer(pageOf(sortByName(list.map((c) => [c.id, name(lang, c)]), lang), off(parts[2])));
      }
      if (parts[0] === 'D') {
        const list = await api.doctors(parts[1]);
        return answer(
          pageOf(list.map((d) => [d.id, `${d.firstName} ${d.lastName}`, name(lang, d.specialty), money(lang, d.price)]), off(parts[2])),
        );
      }
      if (parts[0] === 'T') {
        const slots = await api.slots(parts[1], parts[2]);
        // Bugun bo'lsa o'tib ketgan vaqtlarni ko'rsatmaymiz (Toshkent vaqti; API ham buni tekshiradi)
        const tz = new Date(Date.now() + 5 * 3600 * 1000);
        const nowHm = tz.toISOString().slice(11, 16);
        const upcoming = slots.filter((sl) => parts[2] !== tz.toISOString().slice(0, 10) || sl.start > nowHm);
        return answer(JSON.stringify({ a: upcoming.map((sl) => sl.start).slice(0, 100) }));
      }
      if (parts[0] === 'P') {
        const o = await api.paymentOptions(telegramId, parts[1]);
        return answer(JSON.stringify({ p: money(lang, o.price), c: o.canPayAtClinic ? 1 : 0, b: money(lang, o.becoinBalance), be: o.becoinEnough ? 1 : 0, k: o.clickEnabled ? 1 : 0 }));
      }
      if (parts[0] === 'B') {
        // B:<doctorId>:<YYYY-MM-DD>:<HH>:<MM>:<K|B|C>
        const patientName = session(chatId).patientName;
        if (!patientName) return answer(ru ? 'Сначала нажмите «Записаться» и напишите имя и фамилию.' : 'Avval «Navbat olish» tugmasini bosib, ism-familiyani yozing.');
        const [, doctorId, date, hh, mm, m] = parts;
        const start = `${hh}:${mm}`;
        const slot = (await api.slots(doctorId, date)).find((sl) => sl.start === start);
        if (!slot) return answer(JSON.stringify({ e: t(lang, 'slot_taken').replace(/^⚠️\s*/, '') }));
        const created = await api.createAppointment({
          telegramId, doctorId, date, startTime: slot.start, endTime: slot.end, paymentMethod: METHODS[m] || 'PAY_AT_CLINIC', patientName,
        });
        session(chatId).patientName = undefined;
        const doctor = await api.doctor(doctorId).catch(() => null);
        const done = JSON.stringify({
          l: lang === 'RU' ? 'R' : 'U', m: 'K',
          n: doctor ? `${doctor.firstName} ${doctor.lastName}`.slice(0, 60) : '', d: date, t: slot.start,
        });
        await raw('editMessageWidgetData', { chat_id: chatId, message_id: messageId, chat_data: done }).catch((err: unknown) => log.warn('editMessageWidgetData xatosi', err));
        await sendTracker(chatId, lang, created.id, created.paymentUrl).catch((err) => log.warn('Kuzatuv kartasi yuborilmadi', err));
        return answer(JSON.stringify({ ok: 1 }));
      }
      if (parts[0] === 'Y') {
        await api.payAppointment(telegramId, parts[1], 'BECOIN');
        return answer(ru ? 'Оплачено BeCoin ✓' : 'BeCoin bilan to‘landi ✓');
      }
      if (parts[0] === 'L') {
        const live = await api.liveQueue(telegramId, parts[1]);
        return answer(liveAnswer(live, lang));
      }
      if (parts[0] === 'W') {
        await sendTracker(chatId, lang, parts[1]);
        return answer(ru ? 'Карточка отслеживания отправлена ниже' : 'Kuzatuv kartasi pastda yuborildi');
      }
      if (data.startsWith('d:')) {
        const diagnosis = (await api.diagnoses(telegramId)).find((d) => d.id === data.slice(2));
        if (!diagnosis) return answer(JSON.stringify({ x: ru ? 'Диагноз не найден' : 'Tashxis topilmadi', p: '' }));
        return answer(diagnosisDetail(diagnosis));
      }
      return answer();
    } catch (err) {
      log.error('Widget query xatosi', err);
      let message = err instanceof ApiError && err.status < 500 ? err.message : t(lang, 'error');
      if (err instanceof ApiError && err.status === 404 && /ro.yxatdan/i.test(err.message)) message = t(lang, 'need_start');
      if (err instanceof ApiError && err.status === 409 && data.startsWith('B:')) message = t(lang, 'slot_taken');
      // Navbat olish so'rovlari JSON kutadi
      if (/^[RCDTBLP]:/.test(data)) return answer(JSON.stringify({ e: message.slice(0, 300) }));
      return answer(message.slice(0, 300));
    }
  }

  bot.use(async (ctx, next) => {
    const update = ctx.update as any;
    const query = update.widget_query || update.shared_widget_query;
    if (!query) return next();
    await handleWidgetQuery(query);
  });

  bot.use(async (ctx, next) => {
    if (!ctx.callbackQuery || ctx.chat?.type !== 'private') return next();
    const action = 'data' in ctx.callbackQuery ? ctx.callbackQuery.data : '';
    if (action === 'lang_uz' || action === 'lang_ru' || action === 'change_lang') return next();
    const s = session(chatOf(ctx));
    if (await ensureRegistered(ctx, s)) return next();
    await ctx.answerCbQuery().catch(() => undefined);
  });

  /* ══════════════════ Handlerlar ══════════════════ */

  bot.start(async (ctx) => {
    const chatId = ctx.chat.id;
    const payload = ctx.payload?.trim();

    // Shifokor navbat guruhini ulash: t.me/<bot>?startgroup=dq_<kod>
    if (payload?.startsWith('dq_')) {
      if (ctx.chat.type !== 'group' && ctx.chat.type !== 'supergroup') {
        await ctx.reply('Bu havola guruh uchun. Uni bosib, botni navbat xabarlari keladigan guruhga qo‘shing.');
        return;
      }
      try {
        const title = 'title' in ctx.chat ? ctx.chat.title : undefined;
        const result = await api.linkQueueGroup(payload.slice(3), chatId, title);
        if (result.status === 'linked') {
          await ctx.reply(`✅ Guruh ulandi.\n\n${result.doctorName ? `Shifokor ${result.doctorName}` : 'Shifokor'} navbatni chaqirganda shu guruhga xabar keladi.`);
        } else {
          await ctx.reply('Ulash havolasi eskirgan. Shifokor panelida “Guruhni ulash” tugmasini qayta bosing.');
        }
      } catch (err) {
        log.error('Queue group link error', err);
        await ctx.reply('Guruhni ulab bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.');
      }
      return;
    }

    // Guruhlarda ro'yxatdan o'tish menyusi chiqmasin.
    if (ctx.chat.type !== 'private') return;

    // Jonli navbat: shifokor xonasi oldidagi QR / havola — t.me/<bot>?start=q_<doctorId>
    if (payload?.startsWith('q_')) {
      const doctorId = payload.slice(2);
      try {
        const info = await api.followQueue(doctorId, chatId);
        const s = session(chatId);
        s.queueDoctorId = doctorId;
        s.step = 'queue_ticket';
        const room = info.room ? ` (${info.room}-xona)` : '';
        await ctx.reply(
          `📢 Jonli navbat — ${info.doctorName}${room}\n\n` +
            (info.current ? `Hozir qabulda: №${info.current}` : 'Qabul hali boshlanmadi') +
            '\n\nQo‘lingizdagi navbat raqamini yozing (masalan: 15) — navbatingiz yaqinlashganda ogohlantiraman.' +
            '\nBugun har bir chaqiruvda xabar keladi. To‘xtatish: /stop',
        );
      } catch (err) {
        log.error('Queue follow error', err);
        await ctx.reply('Shifokor topilmadi yoki havola noto‘g‘ri.');
      }
      return;
    }

    // Klinika CRM kabinetini Telegramga bog'lash: t.me/<bot>?start=crm_<linkId>
    if (payload?.startsWith('crm_')) {
      const result = await api.linkCrm(payload.slice(4), chatId, ctx.from?.id || chatId).catch(() => 'expired' as const);
      if (result === 'linked') {
        await ctx.reply("✅ Telegram ushbu Bee's Medical kabinetiga bog‘landi. Endi brauzerga qaytib, “Tekshirish” tugmasini bosing.");
      } else if (result === 'not_found') {
        await ctx.reply('Kabinet topilmadi. Kabinetga qaytib, yangisini oling.');
      } else {
        await ctx.reply('Bu bog‘lash havolasi tugagan. Kabinetga qaytib, yangisini oling.');
      }
      return;
    }

    const existing = await api.findUser(chatId);
    if (existing) {
      const s: Session = { lang: existing.language, registered: true, realNameConfirmed: Boolean(existing.realNameConfirmedAt) };
      sessions.set(chatId, s);
      if (s.realNameConfirmed) {
        s.step = 'menu';
        await showMainMenu(ctx, s, true);
      } else await askRealName(ctx, s);
      return;
    }

    const active = sessions.get(chatId);
    if (active?.lang) {
      active.step = 'phone';
      await askPhone(ctx);
      return;
    }

    sessions.set(chatId, {});
    await ctx.replyWithMarkdown(t(undefined, 'welcome'), langKb);
  });

  for (const [action, lang] of [['lang_uz', 'UZ'], ['lang_ru', 'RU']] as const) {
    bot.action(action, async (ctx) => {
      await ctx.answerCbQuery();
      const s = session(chatOf(ctx));
      s.lang = lang;
      s.step = 'phone';
      await askPhone(ctx);
    });
  }

  bot.action('change_lang', async (ctx) => {
    await ctx.answerCbQuery();
    sessions.set(chatOf(ctx), {});
    await show(ctx, t(undefined, 'welcome'), langKb, true);
  });

  bot.on('contact', async (ctx) => {
    const chatId = ctx.chat.id;
    const s = session(chatId);
    if (s.step !== 'phone') return;

    // Faqat o'z raqamini ulashishga ruxsat (boshqa odamning kontakti bilan hisobni egallab bo'lmaydi).
    const contact = ctx.message.contact;
    if (!contact.user_id || contact.user_id !== ctx.from?.id) {
      await ctx.reply(t(s.lang, 'own_contact_only'));
      return;
    }

    const phone = contact.phone_number.startsWith('+') ? contact.phone_number : `+${contact.phone_number}`;
    await api.registerUser({
      telegramId: chatId,
      phone,
      language: s.lang || 'UZ',
    });
    s.registered = true;
    await ctx.reply(t(s.lang, 'registered'), { reply_markup: { remove_keyboard: true } });
    await askRealName(ctx, s);
  });

  bot.action('menu', async (ctx) => {
    await ctx.answerCbQuery();
    const s = session(chatOf(ctx));
    s.step = 'menu';
    s.patientName = undefined;
    await showMainMenu(ctx, s);
  });

  bot.on('text', async (ctx) => {
    const s = session(chatOf(ctx));
    // Jonli navbat: raqam kiritish va /stop
    if (s.queueDoctorId) {
      const text = ctx.message.text.trim();
      if (/^\/stop(@\w+)?$/i.test(text)) {
        await api.unfollowQueue(s.queueDoctorId, chatOf(ctx)).catch(() => undefined);
        s.queueDoctorId = undefined;
        if (s.step === 'queue_ticket') s.step = undefined;
        await ctx.reply('Jonli navbat xabarlari to‘xtatildi.');
        return;
      }
      if (s.step === 'queue_ticket') {
        const ticket = Number(text.replace(/[^\d]/g, ''));
        if (!/^№?\s*\d{1,3}$/.test(text) || ticket < 1 || ticket > 100) {
          await ctx.reply('Navbat raqamini son bilan yozing (1–100), masalan: 15. To‘xtatish: /stop');
          return;
        }
        try {
          const info = await api.followQueue(s.queueDoctorId, chatOf(ctx), ticket);
          s.step = undefined;
          const tail = info.current
            ? info.ahead != null
              ? `Hozir №${info.current} qabulda, oldingizda ${info.ahead} ta navbat.`
              : `Hozir №${info.current} qabulda.`
            : 'Qabul boshlanganda xabar beraman.';
          await ctx.reply(`✅ Navbatingiz: №${ticket}\n${tail}\n\nNavbatingiz yaqinlashganda ogohlantiraman. To‘xtatish: /stop`);
        } catch (err) {
          log.error('Queue ticket error', err);
          await ctx.reply(t(s.lang, 'error'));
        }
        return;
      }
    }
    if (s.step === 'real_name') {
      const fullName = ctx.message.text.trim().replace(/\s+/g, ' ');
      const parts = fullName.split(' ');
      if (parts.length < 2 || parts.some((part) => part.length < 2) || fullName.length > 200) {
        await ctx.reply(s.lang === 'RU' ? 'Напишите имя и фамилию, минимум две буквы в каждом.' : 'Ism va familiyani yozing, har biri kamida ikki harfdan iborat bo‘lsin.');
        return;
      }
      try {
        await api.setRealName(chatOf(ctx), parts[0], parts.slice(1).join(' '));
        s.realNameConfirmed = true;
        s.step = 'menu';
        await ctx.reply(s.lang === 'RU' ? '✅ Имя и фамилия сохранены.' : '✅ Ism-familiyangiz saqlandi.');
        await showMainMenu(ctx, s, true);
      } catch (err) {
        log.error('Real name save error', err);
        await ctx.reply(t(s.lang, 'error'));
      }
      return;
    }
    if (s.step !== 'patient_name') return;
    const patientName = ctx.message.text.trim().replace(/\s+/g, ' ');
    const parts = patientName.split(' ');
    if (parts.length < 2 || parts.some((part) => part.length < 2) || patientName.length > 200) {
      await ctx.reply(s.lang === 'RU' ? 'Имя и фамилия должны содержать не менее двух букв каждое. Напишите их одним сообщением.' : 'Ism va familiya har biri kamida ikki harfdan iborat bo‘lsin. Ikkalasini bitta xabarda yozing.');
      return;
    }
    s.patientName = patientName;
    s.step = 'menu';
    await showBookingOptions(ctx);
  });

  bot.action('book', async (ctx) => {
    await ctx.answerCbQuery();
    await startBooking(ctx);
  });

  bot.action('book_text', async (ctx) => {
    await ctx.answerCbQuery();
    if (!session(chatOf(ctx)).patientName) return startBooking(ctx);
    await showRegions(ctx);
  });

  bot.action('my_appointments', async (ctx) => {
    await ctx.answerCbQuery();
    await showMyAppointments(ctx);
  });

  bot.action('my_diagnoses', async (ctx) => {
    await ctx.answerCbQuery();
    await showMyDiagnoses(ctx);
  });

  // Vidjet ochilmaydigan (eski) Telegram ilovalari uchun matnli ko'rinish
  bot.action('my_appointments_text', async (ctx) => {
    await ctx.answerCbQuery();
    await showMyAppointments(ctx, true);
  });

  bot.action('my_diagnoses_text', async (ctx) => {
    await ctx.answerCbQuery();
    await showMyDiagnoses(ctx, true);
  });

  bot.action(/^region_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    session(chatOf(ctx)).regionId = ctx.match[1];
    await showClinics(ctx, ctx.match[1]);
  });

  bot.action(/^clinic_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    session(chatOf(ctx)).clinicId = ctx.match[1];
    await showSpecialties(ctx, ctx.match[1]);
  });

  bot.action(/^spec_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    session(chatOf(ctx)).specialtyId = ctx.match[1];
    await showDoctors(ctx);
  });

  bot.action(/^doc_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    session(chatOf(ctx)).doctorId = ctx.match[1];
    await showDates(ctx);
  });

  bot.action(/^date_(\d{4}-\d{2}-\d{2})$/, async (ctx) => {
    await ctx.answerCbQuery();
    session(chatOf(ctx)).date = ctx.match[1];
    await showSlots(ctx, ctx.match[1]);
  });

  bot.action(/^slot_(\d{2}:\d{2}-\d{2}:\d{2})$/, async (ctx) => {
    await ctx.answerCbQuery();
    session(chatOf(ctx)).slot = ctx.match[1];
    await showConfirm(ctx);
  });

  bot.action('confirm_book', async (ctx) => {
    await ctx.answerCbQuery();
    await confirmBooking(ctx);
  });

  bot.action(/^confirm_book_([KBC])$/, async (ctx) => {
    await ctx.answerCbQuery();
    await confirmBooking(ctx, METHODS[ctx.match[1]]);
  });

  bot.action(/^cancel_app_(.+)$/, async (ctx) => {
    await cancelAppointment(ctx, ctx.match[1]);
  });

  bot.action('back_regions', async (ctx) => {
    await ctx.answerCbQuery();
    await showRegions(ctx);
  });

  bot.action('back_clinics', async (ctx) => {
    await ctx.answerCbQuery();
    const s = session(chatOf(ctx));
    if (s.regionId) await showClinics(ctx, s.regionId);
    else await showRegions(ctx);
  });

  bot.action('back_specialties', async (ctx) => {
    await ctx.answerCbQuery();
    const s = session(chatOf(ctx));
    if (s.clinicId) await showSpecialties(ctx, s.clinicId);
    else await showRegions(ctx);
  });

  bot.action('back_doctors', async (ctx) => {
    await ctx.answerCbQuery();
    await showDoctors(ctx);
  });

  bot.action('back_dates', async (ctx) => {
    await ctx.answerCbQuery();
    await showDates(ctx);
  });

  bot.catch(async (err, ctx) => {
    log.error('Bot error:', err);
    try {
      await ctx.reply(t(sessions.get(ctx.chat?.id ?? 0)?.lang, 'error'));
    } catch {
      /* ignore */
    }
  });

  return bot;
}
