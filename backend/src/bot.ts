import { Context, Markup, Telegraf } from 'telegraf';
import { ApiError, BeesApi, Language } from './api';
import { dayNames, name, statusLabels, t } from './i18n';

/** Suhbat holati (har bir chat uchun, xotirada). */
interface Session {
  step?: 'phone' | 'menu';
  lang?: Language;
  registered?: boolean;
  regionId?: string;
  clinicId?: string;
  specialtyId?: string;
  doctorId?: string;
  date?: string;
  slot?: string; // "09:00-09:30"
}

type Keyboard = ReturnType<typeof Markup.inlineKeyboard>;

export function createBot(token: string, api: BeesApi, webAppUrl: string, log = console) {
  const bot = new Telegraf(token);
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

  const langKb = Markup.inlineKeyboard([
    [Markup.button.callback("🇺🇿 O'zbek tili", 'lang_uz')],
    [Markup.button.callback('🇷🇺 Русский язык', 'lang_ru')],
  ]);

  /** Ro'yxatdan o'tmagan foydalanuvchini /start ga yo'naltiradi. */
  async function ensureRegistered(ctx: Context, s: Session): Promise<boolean> {
    if (s.registered) return true;
    const user = await api.findUser(chatOf(ctx));
    if (user) {
      s.registered = true;
      s.lang = s.lang || user.language;
      return true;
    }
    await ctx.reply(t(s.lang, 'need_start'));
    return false;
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
      s.step = 'menu';
      await api.setLanguage(chatOf(ctx), s.lang || 'UZ');
      await ctx.reply(t(s.lang, 'lang_set'), { reply_markup: { remove_keyboard: true } });
      await showMainMenu(ctx, s, true);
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

  async function showRegions(ctx: Context) {
    const s = session(chatOf(ctx));
    const regions = await api.regions();
    const rows = regions.map((r) => [Markup.button.callback(`📍 ${name(s.lang, r)}`, `region_${r.id}`)]);
    rows.push([Markup.button.callback(t(s.lang, 'back'), 'menu')]);
    await show(ctx, t(s.lang, 'select_region'), Markup.inlineKeyboard(rows));
  }

  async function showClinics(ctx: Context, regionId: string) {
    const s = session(chatOf(ctx));
    const clinics = await api.clinics(regionId);
    if (!clinics.length) return show(ctx, t(s.lang, 'no_clinics'), backKb(s.lang, 'back_regions'));
    const rows = clinics.map((c) => [Markup.button.callback(`🏥 ${name(s.lang, c)}`, `clinic_${c.id}`)]);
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
    const kb = Markup.inlineKeyboard([
      [Markup.button.callback(t(s.lang, 'yes'), 'confirm_book')],
      [Markup.button.callback(t(s.lang, 'back'), 'back_dates')],
    ]);
    await show(ctx, text, kb, true);
  }

  async function confirmBooking(ctx: Context) {
    const s = session(chatOf(ctx));
    if (!s.doctorId || !s.date || !s.slot) return;
    if (!(await ensureRegistered(ctx, s))) return;
    const [startTime, endTime] = s.slot.split('-');
    try {
      await api.createAppointment({ telegramId: chatOf(ctx), doctorId: s.doctorId, date: s.date, startTime, endTime });
      await show(ctx, t(s.lang, 'booked'), backKb(s.lang, 'menu', 'main_menu'));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        return show(ctx, t(s.lang, 'slot_taken'), backKb(s.lang, 'back_dates'));
      }
      log.error('Booking error', err);
      await show(ctx, t(s.lang, 'error'), backKb(s.lang, 'menu', 'main_menu'));
    }
  }

  /* ══════════════════ Navbatlarim / Tashxislarim ══════════════════ */

  async function showMyAppointments(ctx: Context) {
    const s = session(chatOf(ctx));
    if (!(await ensureRegistered(ctx, s))) return;
    const appointments = await api.appointments(chatOf(ctx));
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
      await showMyAppointments(ctx);
    } catch {
      await ctx.answerCbQuery(t(s.lang, 'error'));
    }
  }

  async function showMyDiagnoses(ctx: Context) {
    const s = session(chatOf(ctx));
    if (!(await ensureRegistered(ctx, s))) return;
    const diagnoses = await api.diagnoses(chatOf(ctx));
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

  /* ══════════════════ Handlerlar ══════════════════ */

  bot.start(async (ctx) => {
    const chatId = ctx.chat.id;
    const payload = ctx.payload?.trim();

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
      const s: Session = { lang: existing.language, registered: true, step: 'menu' };
      sessions.set(chatId, s);
      await showMainMenu(ctx, s, true);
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
      firstName: contact.first_name || undefined,
      lastName: contact.last_name || undefined,
      language: s.lang || 'UZ',
    });
    s.registered = true;
    s.step = 'menu';
    await ctx.reply(t(s.lang, 'registered'), { reply_markup: { remove_keyboard: true } });
    await showMainMenu(ctx, s, true);
  });

  bot.action('menu', async (ctx) => {
    await ctx.answerCbQuery();
    const s = session(chatOf(ctx));
    s.step = 'menu';
    await showMainMenu(ctx, s);
  });

  bot.action('book', async (ctx) => {
    await ctx.answerCbQuery();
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
