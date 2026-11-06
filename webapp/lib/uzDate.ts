// Brauzerlar uz-UZ lokalini to'liq qo'llamaydi ("M11 6, Fri" chiqadi) — shuning uchun qo'lda.
const MONTHS_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const DAYS_UZ = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

export function formatDayMonth(date: Date, lang: 'UZ' | 'RU' = 'UZ', short = false) {
  if (lang === 'RU') return date.toLocaleDateString('ru-RU', { day: 'numeric', month: short ? 'short' : 'long' });
  const m = MONTHS_UZ[date.getMonth()];
  return `${date.getDate()}-${short ? m.slice(0, 3) : m}`;
}

export function formatWeekdayDate(date: Date) {
  return `${DAYS_UZ[date.getDay()]}, ${formatDayMonth(date)}`;
}
