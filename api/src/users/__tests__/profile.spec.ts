import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PERSON_NAME } from '../dto/user-extra.dto';
import { UsersService } from '../users.service';

function setup() {
  const prisma = {
    user: {
      findUnique: jest.fn(async () => ({ id: 'u1' })),
      update: jest.fn(async ({ data }: any) => ({ id: 'u1', ...data })),
    },
    userChild: {
      findFirst: jest.fn(async ({ where }: any) => (where.id === 'c1' ? { id: 'c1', userId: 'u1' } : null)),
      update: jest.fn(async ({ data }: any) => ({ id: 'c1', ...data })),
    },
  };
  const svc = new UsersService(prisma as never, {} as never, {} as never, {} as never, {} as never);
  return { svc, prisma };
}

describe('Profilni tahrirlash', () => {
  it('ism-familiyani tozalaydi va haqiqiy ism sifatida tasdiqlaydi', async () => {
    const { svc, prisma } = setup();
    await svc.updateProfile('u1', { firstName: '  Saydullo ', lastName: 'Xaydarov  ', birthDate: '1995-04-12' });
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.firstName).toBe('Saydullo');
    expect(data.lastName).toBe('Xaydarov');
    expect(data.realNameConfirmedAt).toBeInstanceOf(Date);
    expect(data.birthDate.toISOString()).toBe('1995-04-12T00:00:00.000Z');
  });

  it('faqat tug‘ilgan sana o‘zgarsa ism tasdig‘iga tegmaydi; kelajakdagi sana rad etiladi', async () => {
    const { svc, prisma } = setup();
    await svc.updateProfile('u1', { birthDate: '2001-01-01' });
    expect(prisma.user.update.mock.calls[0][0].data.realNameConfirmedAt).toBeUndefined();
    await expect(svc.updateProfile('u1', { birthDate: '2999-01-01' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ism qoidasi: o‘zbekcha tutuq belgisi mumkin, raqam va bitta harf mumkin emas', () => {
    expect(PERSON_NAME.test('G‘ayrat')).toBe(true);
    expect(PERSON_NAME.test("O'g'iloy")).toBe(true);
    expect(PERSON_NAME.test('Анна-Мария')).toBe(true);
    expect(PERSON_NAME.test('A')).toBe(false);
    expect(PERSON_NAME.test('Ali123')).toBe(false);
  });

  it('farzandni faqat egasi tahrirlaydi; bo‘sh JSHSHIR o‘chiriladi', async () => {
    const { svc, prisma } = setup();
    await svc.updateChild('u1', 'c1', { pnfl: '', fatherName: ' Anvar ' });
    expect(prisma.userChild.update.mock.calls[0][0].data).toEqual({ pnfl: null, fatherName: 'Anvar' });
    await expect(svc.updateChild('u1', 'other', { firstName: 'Ali' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
