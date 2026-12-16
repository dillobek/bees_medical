import { ConflictException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { BillingService } from '../billing/billing.service';
import { LoginOtpService } from '../common/login-otp.service';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { TokenService } from '../common/security/token.service';
import { UsersService } from './users.service';

describe('Patient phone + SMS auth', () => {
  const phone = '+998901234567';

  function setup(user: Record<string, unknown> | null = null, regPhone: string | null = phone) {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(user),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'new-user', telegramId: null, ...data })),
      },
    };
    const otp = {
      issueSms: jest.fn().mockResolvedValue({ challengeId: 'c', expiresIn: 300, resendIn: 60 }),
      consume: jest.fn().mockResolvedValue({ actorType: 'PHONE', actorId: phone }),
    };
    const client = { getdel: jest.fn().mockResolvedValue(regPhone) };
    const redis = { set: jest.fn(), getClient: () => client };
    const tokens = { issue: jest.fn().mockReturnValue({ accessToken: 'access' }) };
    const service = new UsersService(
      prisma as unknown as PrismaService,
      tokens as unknown as TokenService,
      {} as BillingService,
      otp as unknown as LoginOtpService,
      redis as unknown as RedisService,
    );
    return { service, prisma, otp, redis, client, tokens };
  }

  it('register: sends an SMS code for a new number', async () => {
    const { service, otp } = setup(null);
    await expect(service.startPhoneAuth(phone, 'register')).resolves.toMatchObject({ challengeId: 'c', mode: 'register' });
    expect(otp.issueSms).toHaveBeenCalledWith({ phone, purpose: 'phone-login', kind: 'register' });
  });

  it('register: a number already registered (e.g. via the bot) is sent to login without an SMS', async () => {
    const { service, otp } = setup({ id: 'u1', phone, telegramId: BigInt(55), isBlocked: false });
    const error = await service.startPhoneAuth(phone, 'register').catch((e) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ code: 'PHONE_EXISTS', redirect: 'login' });
    expect(otp.issueSms).not.toHaveBeenCalled();
  });

  it('login: sends an SMS code to a registered (bot) user', async () => {
    const { service, otp } = setup({ id: 'u1', phone, telegramId: BigInt(55), isBlocked: false });
    await expect(service.startPhoneAuth(phone, 'login')).resolves.toMatchObject({ challengeId: 'c', mode: 'login' });
    expect(otp.issueSms).toHaveBeenCalledWith({ phone, purpose: 'phone-login', kind: 'login' });
  });

  it('login: an unknown number is sent to register without an SMS', async () => {
    const { service, otp } = setup(null);
    const error = await service.startPhoneAuth(phone, 'login').catch((e) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getResponse()).toMatchObject({ code: 'PHONE_NOT_REGISTERED', redirect: 'register' });
    expect(otp.issueSms).not.toHaveBeenCalled();
  });

  it('login: blocked users get no SMS', async () => {
    const { service, otp } = setup({ id: 'u1', phone, telegramId: null, isBlocked: true });
    await expect(service.startPhoneAuth(phone, 'login')).rejects.toThrow(ForbiddenException);
    expect(otp.issueSms).not.toHaveBeenCalled();
  });

  it('logs in an existing user after a valid code', async () => {
    const { service, tokens, otp } = setup({ id: 'u1', phone, telegramId: BigInt(55), isBlocked: false });
    await expect(service.verifyPhoneAuth('c', '123456')).resolves.toMatchObject({ needsProfile: false, id: 'u1', accessToken: 'access', telegramId: '55' });
    expect(otp.consume).toHaveBeenCalledWith('c', '123456', 'phone-login');
    expect(tokens.issue).toHaveBeenCalledWith({ sub: 'u1', role: 'USER', tg: '55' });
  });

  it('refuses blocked users', async () => {
    const { service, tokens } = setup({ id: 'u1', phone, telegramId: null, isBlocked: true });
    await expect(service.verifyPhoneAuth('c', '123456')).rejects.toThrow(ForbiddenException);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('returns a registration token for a new number without issuing a session', async () => {
    const { service, redis, tokens } = setup(null);
    const result = await service.verifyPhoneAuth('c', '123456');
    expect(result).toMatchObject({ needsProfile: true, phone });
    expect(redis.set).toHaveBeenCalledWith(`bees:phone-reg:${(result as any).registrationToken}`, phone, 900);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('rejects challenges that were not issued for a phone', async () => {
    const { service, otp } = setup(null);
    otp.consume.mockResolvedValue({ actorType: 'DOCTOR', actorId: 'd1' });
    await expect(service.verifyPhoneAuth('c', '123456')).rejects.toThrow(UnauthorizedException);
  });

  it('creates the profile with the verified phone only', async () => {
    const { service, prisma, client } = setup(null);
    const dto = { registrationToken: '00000000-0000-0000-0000-000000000000', firstName: ' Ali ', gender: 'MALE' as any };
    await expect(service.registerByPhone(dto)).resolves.toMatchObject({ id: 'new-user', phone, firstName: 'Ali', accessToken: 'access' });
    expect(client.getdel).toHaveBeenCalledWith(`bees:phone-reg:${dto.registrationToken}`);
    expect(prisma.user.create).toHaveBeenCalledWith({ data: { phone, firstName: 'Ali', gender: 'MALE' } });
  });

  it('rejects an expired or reused registration token', async () => {
    const { service, prisma } = setup(null, null);
    await expect(service.registerByPhone({ registrationToken: '00000000-0000-0000-0000-000000000000', firstName: 'Ali' })).rejects.toThrow(UnauthorizedException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
