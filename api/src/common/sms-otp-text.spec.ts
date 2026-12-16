import { smsOtpText } from './login-otp.service';

/**
 * Eskiz matnni faqat tasdiqlangan shablon bilan harfma-harf mos bo'lsa yuboradi.
 * Bu test matnlar my.eskiz.uz → "Mening matnlarim"dagi tasdiqlangan matnlar (000000 → kod)
 * bilan aynan bir xilligini qo'riqlaydi. Matnni o'zgartirsangiz — avval Eskiz'da tasdiqlating.
 */
describe('smsOtpText (Eskiz tasdiqlangan matnlar)', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it('login — "Bees ilovasiga kirish uchun..." (Eskiz #52962)', () => {
    delete process.env.SMS_OTP_TEMPLATE_LOGIN;
    expect(smsOtpText('login', '482913')).toBe('Bees ilovasiga kirish uchun bir martalik kod: 482913 KODNI HECH KIMGA BERMANG.');
  });

  it('register — "Bees ilovasidan ro\'yhatdan o\'tish uchun..." (Eskiz #52961)', () => {
    delete process.env.SMS_OTP_TEMPLATE_REGISTER;
    expect(smsOtpText('register', '482913')).toBe(
      "Bees ilovasidan ro'yhatdan o'tish uchun bir martalik kod: 482913 KODNI HECH KIMGA BERMANG.",
    );
  });

  it('env bilan almashtirish mumkin', () => {
    process.env.SMS_OTP_TEMPLATE_LOGIN = 'Kod: {code}';
    expect(smsOtpText('login', '111222')).toBe('Kod: 111222');
  });
});
