import { NotFoundException } from '@nestjs/common';
import { ConsultationsService } from '../consultations.service';
import { signResource } from '../../common/security/signed-url';

describe('Pullik chat fayllari: faqat imzolangan muddatli havola', () => {
  const msg = { id: 'msg-1', consultationId: 'c-1', sender: 'USER', message: '', mediaPath: 'chat/e8dcd4d4-45c5-4e2a-8996-31080354beeb.jpg', mimeType: 'image/jpeg', readAt: null };
  const prisma = {
    consultations: {
      findMany: jest.fn().mockResolvedValue([{ id: 'c-1', userId: 'u-1', doctorId: 'd-1', consultation_messages: [msg, { ...msg, id: 'msg-2', mediaPath: null, message: 'salom' }] }]),
    },
    consultation_messages: {
      updateMany: jest.fn(),
      findUnique: jest.fn().mockResolvedValue(msg),
    },
  };
  const media = { resolve: jest.fn((rel: string) => `/data/${rel}`), mimeOf: jest.fn() };
  const service = new ConsultationsService(prisma as any, {} as any, media as any, {} as any);

  beforeEach(() => jest.clearAllMocks());

  it('chat ro‘yxati faylli xabarga imzolangan mediaUrl beradi, ichki yo‘lni yashiradi', async () => {
    const [thread] = await service.userThreads('u-1');
    const [withFile, text] = thread.messages;
    expect(withFile.mediaPath).toBeUndefined();
    expect(withFile.hasMedia).toBe(true);
    expect(withFile.mediaUrl).toMatch(/^\/api\/consultations\/media\/msg-1\?exp=\d+&sig=[\w-]+$/);
    expect(text.mediaUrl).toBeUndefined();
  });

  it('to‘g‘ri imzo bilan fayl beriladi', async () => {
    const [thread] = await service.userThreads('u-1');
    const p = new URL(thread.messages[0].mediaUrl, 'http://x').searchParams;
    await expect(service.mediaFile('msg-1', p.get('exp'), p.get('sig'))).resolves.toEqual({ abs: `/data/${msg.mediaPath}`, mime: 'image/jpeg' });
  });

  it('eski usul (actor/actorId), soxta, boshqa xabarniki yoki muddati o‘tgan imzo — 404, bazaga ham qaralmaydi', async () => {
    await expect(service.mediaFile('msg-1', undefined, undefined)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.mediaFile('msg-1', 'USER', 'u-1')).rejects.toBeInstanceOf(NotFoundException);
    const other = signResource('chat-msg/msg-2');
    await expect(service.mediaFile('msg-1', String(other.exp), other.sig)).rejects.toBeInstanceOf(NotFoundException);
    const old = signResource('chat-msg/msg-1', 60, Date.now() - 10 * 60_000);
    await expect(service.mediaFile('msg-1', String(old.exp), old.sig)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.consultation_messages.findUnique).not.toHaveBeenCalled();
  });
});
