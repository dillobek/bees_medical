import type { Language } from './api';

const messages: Record<string, Record<Language, string>> = {
  welcome: {
    UZ: "🏥 *Bee's Medical* — Tibbiy navbat tizimi\n\nTilni tanlang:",
    RU: "🏥 *Bee's Medical* — Система медицинской записи\n\nВыберите язык:",
  },
  lang_set: { UZ: "✅ Til tanlandi: O'zbek", RU: '✅ Язык выбран: Русский' },
  send_phone: {
    UZ: '📱 Telefon raqamingizni yuboring (tugmani bosing):',
    RU: '📱 Отправьте свой номер телефона (нажмите кнопку):',
  },
  send_phone_btn: { UZ: '📱 Telefon raqamni yuborish', RU: '📱 Отправить номер' },
  own_contact_only: {
    UZ: '❗ Iltimos, “Kontaktni ulashish” tugmasi orqali O‘ZINGIZNING raqamingizni yuboring.',
    RU: '❗ Пожалуйста, отправьте СВОЙ номер кнопкой «Поделиться контактом».',
  },
  registered: { UZ: "✅ Ro'yxatdan o'tdingiz!", RU: '✅ Вы зарегистрированы!' },
  need_start: { UZ: '👋 Davom etish uchun /start ni bosing.', RU: '👋 Нажмите /start, чтобы продолжить.' },
  main_menu: { UZ: '🏠 Asosiy menyu', RU: '🏠 Главное меню' },
  book: { UZ: '📋 Navbat olish', RU: '📋 Записаться' },
  my_appointments: { UZ: '📅 Navbatlarim', RU: '📅 Мои записи' },
  my_diagnoses: { UZ: '📄 Tashxislarim', RU: '📄 Мои диагнозы' },
  open_app: { UZ: '🌐 Ilovani ochish', RU: '🌐 Открыть приложение' },
  select_region: { UZ: '🌍 Hududni tanlang:', RU: '🌍 Выберите регион:' },
  select_clinic: { UZ: '🏥 Klinikani tanlang:', RU: '🏥 Выберите клинику:' },
  select_specialty: { UZ: '🏷 Mutaxassislikni tanlang:', RU: '🏷 Выберите специальность:' },
  select_doctor: { UZ: '👨‍⚕️ Shifokorni tanlang:', RU: '👨‍⚕️ Выберите врача:' },
  select_date: { UZ: '📅 Sanani tanlang:', RU: '📅 Выберите дату:' },
  select_slot: { UZ: '🕐 Vaqtni tanlang:', RU: '🕐 Выберите время:' },
  no_clinics: { UZ: '😔 Klinikalar topilmadi', RU: '😔 Клиники не найдены' },
  no_specialties: { UZ: '😔 Mutaxassisliklar topilmadi', RU: '😔 Специальности не найдены' },
  no_doctors: { UZ: '😔 Shifokorlar topilmadi', RU: '😔 Врачи не найдены' },
  no_slots: { UZ: "😔 Bo'sh vaqt yo'q (dam olish kuni)", RU: '😔 Нет свободного времени (выходной)' },
  no_appointments: { UZ: '📭 Navbatlar topilmadi', RU: '📭 Записей нет' },
  no_diagnoses: { UZ: '📭 Tashxislar topilmadi', RU: '📭 Диагнозов нет' },
  booked: { UZ: '🎉 Navbat muvaffaqiyatli olindi!', RU: '🎉 Запись успешно создана!' },
  cancelled: { UZ: '❌ Navbat bekor qilindi', RU: '❌ Запись отменена' },
  error: { UZ: '⚠️ Xatolik yuz berdi', RU: '⚠️ Произошла ошибка' },
  back: { UZ: '⬅️ Orqaga', RU: '⬅️ Назад' },
  yes: { UZ: '✅ Ha', RU: '✅ Да' },
  slot_taken: { UZ: '⚠️ Bu vaqt allaqachon band', RU: '⚠️ Это время уже занято' },
  settings: { UZ: "⚙️ Til o'zgartirish", RU: '⚙️ Сменить язык' },
  currency: { UZ: "so'm", RU: 'сум' },
};

export function t(lang: Language | undefined, key: string): string {
  return messages[key]?.[lang || 'UZ'] ?? key;
}

export const name = (lang: Language | undefined, item: { nameUz: string; nameRu: string } | null | undefined) =>
  item ? (lang === 'RU' ? item.nameRu : item.nameUz) : '';

export const statusLabels: Record<string, { emoji: string } & Record<Language, string>> = {
  PENDING: { emoji: '🟡', UZ: 'Kutilmoqda', RU: 'Ожидание' },
  ACCEPTED: { emoji: '🔵', UZ: 'Qabul qilindi', RU: 'Принят' },
  COMPLETED: { emoji: '🟢', UZ: 'Tugallandi', RU: 'Завершён' },
  CANCELLED: { emoji: '🔴', UZ: 'Bekor qilingan', RU: 'Отменён' },
};

export const dayNames: Record<Language, string[]> = {
  UZ: ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'],
  RU: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
};
