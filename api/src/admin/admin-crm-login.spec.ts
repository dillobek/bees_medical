import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { LoginOtpService } from '../common/login-otp.service';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { LoginAttemptsService } from '../common/security/login-attempts.service';
import { TokenService } from '../common/security/token.service';
import { AdminService } from './admin.service';

describe('CRM dashboard login', () => {
  const account = {
    id: 'account',
    clinicId: 'clinic',
    username: 'clinic.user',
    password: 'password-hash',
    isActive: true,
    telegramId: null,
  };

  function setup(overrides: Record<string, unknown> = {}, passwordValid = true) {
    const prisma = {
      $queryRawUnsafe: jest.fn().mockResolvedValue([{ ...account, ...overrides }]),
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
    };
    const otp = { issue: jest.fn().mockResolvedValue({ challengeId: 'challenge' }) };
    const tokens = { issue: jest.fn().mockReturnValue({ accessToken: 'access' }) };
    const attempts = {
      assertNotLocked: jest.fn(),
      verifyPassword: jest.fn().mockResolvedValue(passwordValid),
      registerFailure: jest.fn(),
      reset: jest.fn(),
    };
    const service = new AdminService(
      prisma as unknown as PrismaService,
      otp as unknown as LoginOtpService,
      {} as RedisService,
      tokens as unknown as TokenService,
      attempts as unknown as LoginAttemptsService,
    );
    return { service, otp, tokens, attempts };
  }

  it.each(['CLINIC_ADMIN', 'DIRECTOR'])('authenticates an active %s without Telegram', async (role) => {
    const { service, otp, tokens } = setup({ role });

    await expect(service.loginCrm(account.username, 'password')).resolves.toMatchObject({ accessToken: 'access', role });
    expect(tokens.issue).toHaveBeenCalledWith({ sub: account.id, role, clinicId: account.clinicId });
    expect(otp.issue).not.toHaveBeenCalled();
  });

  it.each([
    { isActive: false, valid: true },
    { isActive: true, valid: false },
  ])('rejects dashboards when account or credentials are invalid (%j)', async ({ isActive, valid }) => {
    const { service, tokens, attempts } = setup({ role: 'CLINIC_ADMIN', isActive }, valid);

    await expect(service.loginCrm(account.username, 'password')).rejects.toThrow(UnauthorizedException);
    expect(attempts.registerFailure).toHaveBeenCalledWith('crm', account.username);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('still requires Telegram OTP for receptionists', async () => {
    const { service, otp, tokens } = setup({ role: 'RECEPTIONIST', telegramId: '123' });

    await expect(service.loginCrm(account.username, 'password')).resolves.toEqual({ otpRequired: true, challengeId: 'challenge' });
    expect(otp.issue).toHaveBeenCalledWith({ actorType: 'CRM', actorId: account.id, telegramId: '123', purpose: 'login' });
    expect(tokens.issue).not.toHaveBeenCalled();
  });
});

describe('CRM dashboard account limit', () => {
  it.each([
    { role: 'DIRECTOR', count: 1, accepted: true },
    { role: 'CLINIC_ADMIN', count: 2, accepted: false },
    { role: 'RECEPTIONIST', count: 2, accepted: true },
  ])('checks active seats only for dashboard roles (%j)', async ({ role, count, accepted }) => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'clinic' }]),
      $executeRawUnsafe: jest.fn(),
      clinic_crm_accounts: { count: jest.fn().mockResolvedValue(count) },
    };
    const prisma = {
      clinic: { findUnique: jest.fn().mockResolvedValue({ id: 'clinic' }) },
      $queryRawUnsafe: jest.fn().mockResolvedValueOnce([]).mockResolvedValue([{ id: 'new-account' }]),
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new AdminService(
      prisma as unknown as PrismaService,
      {} as LoginOtpService,
      {} as RedisService,
      {} as TokenService,
      {} as LoginAttemptsService,
    );
    const create = service.createCrmAccount({ clinicId: 'clinic', username: 'new.user', password: 'test-password', role });

    if (accepted) {
      await expect(create).resolves.toMatchObject({ id: 'new-account' });
      expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    } else {
      await expect(create).rejects.toThrow(ConflictException);
      expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
    }
    expect(tx.clinic_crm_accounts.count).toHaveBeenCalledTimes(role === 'RECEPTIONIST' ? 0 : 1);
  });

  it.each([
    { currentRole: 'DIRECTOR', isActive: false, changes: { isActive: true } },
    { currentRole: 'RECEPTIONIST', isActive: true, changes: { role: 'DIRECTOR' } },
    { currentRole: 'DIRECTOR', isActive: true, changes: { clinicId: 'other-clinic' } },
  ])('checks seats when updates introduce a dashboard account (%j)', async ({ currentRole, isActive, changes }) => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValueOnce([{ clinicId: 'clinic', role: currentRole, isActive }])
        .mockResolvedValueOnce([{ id: 'clinic' }]),
      $executeRawUnsafe: jest.fn(),
      clinic_crm_accounts: { count: jest.fn().mockResolvedValue(2) },
    };
    const prisma = {
      clinic: { findUnique: jest.fn().mockResolvedValue({ id: 'other-clinic' }) },
      $queryRawUnsafe: jest.fn().mockResolvedValue([{ id: 'account' }]),
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new AdminService(
      prisma as unknown as PrismaService,
      {} as LoginOtpService,
      {} as RedisService,
      {} as TokenService,
      {} as LoginAttemptsService,
    );

    await expect(service.updateCrmAccount('account', changes)).rejects.toThrow(ConflictException);
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });
});
