import { QueueCallService } from '../queue-call.service';
import { tashkentNow } from '../../billing/billing.service';
import * as telegram from '../../common/telegram';
import { QueueEventsService } from '../queue-events.service';

describe('QueueCallService — jonli navbat hammaga boradi', () => {
  const day = tashkentNow().key;
  const date = new Date(day);
  const appt = (id: string, startTime: string, extra: any = {}) => ({
    id, date, startTime, createdAt: new Date(0), status: 'PENDING', patientName: 'Ali Valiyev', patientPhone: null, user: null, ...extra,
  });

  it('bot, klinika (telefon orqali) va QR kuzatuvchilariga yuboradi; navbati kelganga alohida', async () => {
    const list = [
      appt('a1', '09:00', { user: { telegramId: BigInt(111), firstName: 'A', lastName: 'B', language: 'UZ' } }), // №1 bot
      appt('a2', '09:30', { patientPhone: '+998 90 123 45 67', bookingSource: 'OFFLINE' }),                          // №2 klinika
      appt('a3', '10:00', { status: 'CANCELLED', user: { telegramId: BigInt(333) } }),                           // raqamsiz
      appt('a4', '10:30', { user: { telegramId: BigInt(444) } }),                                                // №3
    ];
    const store = new Map<string, string>();
    const client = {
      set: jest.fn(async () => 'OK'),
      hgetall: jest.fn(async () => ({ '555': '4', '111': '0' })), // QR orqali: qog'oz navbat №4; 111 allaqachon bor
      hlen: jest.fn(async () => 2),
    };
    const redis: any = {
      getClient: () => client,
      get: jest.fn(async (k: string) => store.get(k) ?? null),
      set: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
    };
    const prisma: any = {
      appointment: { findMany: jest.fn(async () => list), update: jest.fn(async () => ({})) },
      doctor: { findUnique: jest.fn(async () => ({ id: 'd1', firstName: 'Saydullo', lastName: 'X', room: '10', queueGroupChatId: '-100', specialty: { nameUz: 'Pulmonolog' } })) },
      user: { findMany: jest.fn(async () => [{ phone: '+998901234567', telegramId: BigInt(222) }]) },
    };
    const sent: Array<{ chat: string; text: string; silent?: boolean }> = [];
    jest.spyOn(telegram, 'sendTelegramMessage').mockImplementation(async (chat, text, opts) => { sent.push({ chat, text, silent: opts?.silent }); return { ok: true }; });

    const events = new QueueEventsService();
    const emitted: any[] = [];
    events.events$.subscribe((e) => emitted.push(e));
    const service = new QueueCallService(prisma, redis, events);
    const result = await service.callNumber('d1', 2);
    await new Promise((r) => setTimeout(r, 300)); // fon yuborish tugashini kutamiz

    expect(result.sent.recipients).toBe(4); // 111, 222, 444, 555 (bekor qilingan 333 emas)
    const to = (c: string) => sent.find((m) => m.chat === c)!;
    expect(to('-100').text).toContain('Navbat №2');
    expect(to('222').text).toContain('Navbatingiz keldi! №2');
    expect(to('222').silent).toBe(false);
    expect(to('111').text).toContain('Hozir qabulda: <b>№2</b>');
    expect(to('444').text).toContain('oldingizda 0 ta navbat');
    expect(to('444').silent).toBe(false);
    expect(to('555').text).toContain('Sizning navbatingiz: <b>№4</b> — oldingizda 1 ta');
    expect(sent.find((m) => m.chat === '333')).toBeUndefined();
    expect(JSON.parse(store.get(`bees:queue-state:d1:${day}`)!)).toEqual({ current: 2, called: [2] });
    expect(emitted).toEqual([{ type: 'call', doctorId: 'd1', number: 2 }]);
  });
});
