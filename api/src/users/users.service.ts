import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { LoginOtpService } from '../common/login-otp.service';
import { CreateUserDto } from './dto/create-user.dto';
import { PhoneAuthMode, PhoneAuthRegisterDto } from './dto/phone-auth.dto';
import { CreateChildDto, UpdateChildDto, UpdateProfileDto } from './dto/user-extra.dto';
import { BillingService } from '../billing/billing.service';
import { Gender } from '@prisma/client';
import { TokenService } from '../common/security/token.service';
import { verifyTelegramInitData } from '../common/security/telegram-init-data';
import { signClinicMedicalUrl } from '../common/security/signed-url';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly billing: BillingService,
    private readonly otp: LoginOtpService,
    private readonly redis: RedisService,
  ) {}

  private withToken(user: any) {
    const telegramId = user.telegramId != null ? user.telegramId.toString() : null;
    return {
      ...user,
      telegramId,
      ...this.tokens.issue({ sub: user.id, role: 'USER', tg: telegramId }),
    };
  }

  /**
   * Telegram Mini App orqali kirish. initData imzosi BOT_TOKEN bilan tekshiriladi,
   * shuning uchun boshqa odamning telegramId sini yuborib bo‘lmaydi.
   */
  async authByTelegram(initData: string) {
    const { user: tgUser } = verifyTelegramInitData(initData);
    const user = await this.prisma.user.findUnique({ where: { telegramId: BigInt(tgUser.id) } });
    if (!user) throw new NotFoundException('Foydalanuvchi ro‘yxatdan o‘tmagan');
    return this.withToken(user);
  }

  // ─── Telefon + SMS kod ─────────────────────────────

  private readonly registrationTtlSeconds = 15 * 60;

  /**
   * Mobil ilova. SMS yuborishdan oldin raqam tekshiriladi:
   * - register: raqam bazada bor (masalan, bot orqali ro'yxatdan o'tgan) → 409 PHONE_EXISTS, ilova login sahifasiga o'tadi;
   * - login: raqam bazada yo'q → 404 PHONE_NOT_REGISTERED, ilova register sahifasiga o'tadi.
   * Shunda keraksiz SMS yuborilmaydi. (Raqam borligi shu tarzda bilinadi — rate-limit bilan cheklangan.)
   */
  async startPhoneAuth(phone: string, mode: PhoneAuthMode) {
    const existing = await this.prisma.user.findUnique({ where: { phone }, select: { id: true, isBlocked: true } });
    if (mode === 'register' && existing) {
      throw new ConflictException({
        statusCode: 409,
        code: 'PHONE_EXISTS',
        redirect: 'login',
        message: 'Bu raqam allaqachon ro‘yxatdan o‘tgan. Iltimos, tizimga kiring',
      });
    }
    if (mode === 'login' && !existing) {
      throw new NotFoundException({
        statusCode: 404,
        code: 'PHONE_NOT_REGISTERED',
        redirect: 'register',
        message: 'Bu raqam ro‘yxatdan o‘tmagan. Iltimos, ro‘yxatdan o‘ting',
      });
    }
    if (existing?.isBlocked) throw new ForbiddenException('Hisobingiz bloklangan. Qo‘llab-quvvatlash xizmatiga murojaat qiling');
    const challenge = await this.otp.issueSms({ phone, purpose: 'phone-login', kind: mode });
    return { ...challenge, mode };
  }

  /**
   * Mavjud raqam → darhol kirish (token). Yangi raqam → registrationToken (15 daqiqa),
   * u bilan auth/phone/register orqali profil yaratiladi.
   */
  async verifyPhoneAuth(challengeId: string, code: string) {
    const { actorType, actorId: phone } = await this.otp.consume(challengeId, code, 'phone-login');
    if (actorType !== 'PHONE') throw new UnauthorizedException('Kod noto‘g‘ri');

    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (user) {
      if (user.isBlocked) throw new ForbiddenException('Hisobingiz bloklangan. Qo‘llab-quvvatlash xizmatiga murojaat qiling');
      return { needsProfile: false, ...this.withToken(user) };
    }

    const registrationToken = randomUUID();
    await this.redis.set(`bees:phone-reg:${registrationToken}`, phone, this.registrationTtlSeconds);
    return { needsProfile: true, registrationToken, phone, expiresIn: this.registrationTtlSeconds };
  }

  async registerByPhone(dto: PhoneAuthRegisterDto) {
    const key = `bees:phone-reg:${dto.registrationToken}`;
    const phone = await this.redis.getClient().getdel(key);
    if (!phone) throw new UnauthorizedException('Ro‘yxatdan o‘tish muddati tugagan. Raqamni qayta tasdiqlang');

    // Shu orada boshqa qurilmada ro'yxatdan o'tgan bo'lsa — raqam tasdiqlangan, shunchaki kiritamiz.
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing) {
      if (existing.isBlocked) throw new ForbiddenException('Hisobingiz bloklangan. Qo‘llab-quvvatlash xizmatiga murojaat qiling');
      return this.withToken(existing);
    }

    const user = await this.prisma.user.create({
      data: {
        phone,
        firstName: dto.firstName.trim(),
        ...(dto.lastName?.trim() ? { lastName: dto.lastName.trim() } : {}),
        ...(dto.birthDate ? { birthDate: new Date(dto.birthDate) } : {}),
        ...(dto.gender ? { gender: dto.gender } : {}),
        ...(dto.language ? { language: dto.language } : {}),
      },
    });
    return this.withToken(user);
  }

  async createOrUpdate(dto: CreateUserDto) {
    const { user: tgUser } = verifyTelegramInitData(dto.initData);
    const telegramId = BigInt(tgUser.id);
    const data = {
      phone: dto.phone,
      ...(dto.firstName?.trim() ? { firstName: dto.firstName.trim() } : {}),
      ...(dto.lastName?.trim() ? { lastName: dto.lastName.trim() } : {}),
      language: dto.language,
      regionId: dto.regionId,
      ...(dto.gender ? { gender: dto.gender } : {}),
    };

    const [byTelegram, byPhone] = await Promise.all([
      this.prisma.user.findUnique({ where: { telegramId } }),
      this.prisma.user.findUnique({ where: { phone: dto.phone } }),
    ]);

    // Telefon raqami boshqa hisobga tegishli bo‘lsa — uni egallab olishga yo‘l qo‘ymaymiz.
    if (byPhone && byPhone.id !== byTelegram?.id) {
      throw new ConflictException(
        'Bu telefon raqam boshqa hisobga bog‘langan. Telegram botda /start bosib, raqamingizni “Kontakt ulashish” orqali yuboring',
      );
    }

    const user = byTelegram
      ? await this.prisma.user.update({ where: { id: byTelegram.id }, data: data as any })
      : await this.prisma.user.create({ data: { ...(data as any), telegramId } });
    return this.withToken(user);
  }

  async findByPhone(phone: string) {
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async findByTelegramId(telegramId: string) {
    if (!/^\d{1,20}$/.test(telegramId)) throw new NotFoundException('User not found');
    const user = await this.prisma.user.findUnique({
      where: { telegramId: BigInt(telegramId) },
    });
    if (!user) throw new NotFoundException('User not found');
    return { ...user, telegramId: user.telegramId?.toString() };
  }

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** Bemor o'z profilini tahrirlaydi. Ism kiritilsa — u haqiqiy ism sifatida tasdiqlangan hisoblanadi. */
  async updateProfile(id: string, dto: UpdateProfileDto) {
    await this.findById(id);
    const clean = (s?: string) => (s === undefined ? undefined : s.trim().replace(/\s+/g, ' '));
    const firstName = clean(dto.firstName);
    const lastName = clean(dto.lastName);
    const birthDate = dto.birthDate ? new Date(`${dto.birthDate}T00:00:00.000Z`) : undefined;
    if (birthDate && (Number.isNaN(birthDate.getTime()) || birthDate > new Date() || birthDate.getUTCFullYear() < 1900)) {
      throw new BadRequestException('Tug‘ilgan sana noto‘g‘ri');
    }
    return this.prisma.user.update({
      where: { id },
      data: {
        ...(firstName !== undefined ? { firstName } : {}),
        ...(lastName !== undefined ? { lastName } : {}),
        ...(firstName !== undefined || lastName !== undefined ? { realNameConfirmedAt: new Date() } : {}),
        ...(birthDate ? { birthDate } : {}),
        ...(dto.gender ? { gender: dto.gender } : {}),
      },
    });
  }

  async updateGender(id: string, gender: Gender) {
    await this.findById(id);
    return this.prisma.user.update({
      where: { id },
      data: { gender },
    });
  }

  async getMyAppointments(userId: string) {
    return this.prisma.appointment.findMany({
      where: { userId },
      include: {
        doctor: {
          select: {
            id: true, firstName: true, lastName: true, photo: true, room: true, price: true, phone: true,
            workLocation: true, avgServiceMin: true, specialtyId: true, clinicId: true, clinic: true,
            specialty: { select: { id: true, nameUz: true, nameRu: true } },
          },
        },
        diagnosis: true,
      },
      orderBy: { date: 'desc' },
    });
  }

  async getMyDiagnoses(userId: string) {
    return this.prisma.diagnosis.findMany({
      where: { appointment: { userId } },
      include: {
        doctor: { select: { id: true, firstName: true, lastName: true, photo: true, specialtyId: true, clinicId: true } },
        appointment: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getMyPrescriptions(userId: string) {
    const list = await this.prisma.prescriptions.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        doctors: { select: { id: true, firstName: true, lastName: true, photo: true, specialty: { select: { nameUz: true, nameRu: true } } } },
        clinics: { select: { id: true, nameUz: true, nameRu: true } },
      },
    });
    return list.map(({ doctors, clinics, publicToken, ...rx }) => ({ ...rx, doctor: doctors, clinic: clinics }));
  }

  async getMyDocuments(userId: string, clinicId?: string) {
    const list = await this.prisma.clinic_medical_documents.findMany({
      where: { userId, ...(clinicId ? { clinicId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { clinics: { select: { id: true, nameUz: true, nameRu: true } } },
    });
    return list.map(({ clinics, ...d }) => ({ ...d, fileUrl: signClinicMedicalUrl(d.fileUrl), clinic: clinics }));
  }

  async cancelAppointment(userId: string, appointmentId: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, userId },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    if (!['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(appointment.status)) {
      throw new ConflictException('Bu navbatni bekor qilib bo‘lmaydi');
    }
    // Oldindan to'langan bo'lsa (BeCoin/Click) — summa BeCoin hamyoniga qaytadi.
    return this.billing.cancelAppointment(appointmentId);
  }

  async updateLanguage(id: string, language: 'UZ' | 'RU') {
    await this.findById(id);
    return this.prisma.user.update({ where: { id }, data: { language } });
  }

  // ─── Bildirishnomalar ────────────────────────────────

  async notifications(userId: string) {
    return this.prisma.user_notifications.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  async readNotification(userId: string, id: string) {
    const res = await this.prisma.user_notifications.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    return { ok: true, updated: res.count };
  }

  // ─── Bee's Plus holati ───────────────────────────────

  async beesPlusStatus(userId: string) {
    const purchase = await this.prisma.clinic_insurance_purchases.findFirst({
      where: {
        userId,
        status: { in: ['ACTIVE', 'APPROVED', 'INSURANCE_ACTIVATED'] },
        OR: [{ endDate: null }, { endDate: { gt: new Date() } }],
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, endDate: true, numberOfPersons: true },
    });
    return { active: Boolean(purchase), purchase };
  }

  // ─── Farzandlar ──────────────────────────────────────

  async listChildren(userId: string) {
    const items = await this.prisma.userChild.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    return { items };
  }

  async addChild(userId: string, dto: CreateChildDto) {
    const count = await this.prisma.userChild.count({ where: { userId } });
    if (count >= 10) throw new ConflictException('Ko‘pi bilan 10 ta farzand qo‘shish mumkin');
    return this.prisma.userChild.create({
      data: {
        userId,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        fatherName: dto.fatherName?.trim() || null,
        pnfl: dto.pnfl || null,
        birthDate: dto.birthDate ? new Date(`${dto.birthDate}T00:00:00.000Z`) : null,
      },
    });
  }

  async updateChild(userId: string, childId: string, dto: UpdateChildDto) {
    const child = await this.prisma.userChild.findFirst({ where: { id: childId, userId } });
    if (!child) throw new NotFoundException('Farzand topilmadi');
    const birthDate = dto.birthDate ? new Date(`${dto.birthDate}T00:00:00.000Z`) : dto.birthDate === '' ? null : undefined;
    if (birthDate && (Number.isNaN(birthDate.getTime()) || birthDate > new Date())) throw new BadRequestException('Tug‘ilgan sana noto‘g‘ri');
    return this.prisma.userChild.update({
      where: { id: childId },
      data: {
        ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
        ...(dto.fatherName !== undefined ? { fatherName: dto.fatherName.trim() || null } : {}),
        ...(dto.pnfl !== undefined ? { pnfl: dto.pnfl || null } : {}),
        ...(birthDate !== undefined ? { birthDate } : {}),
      },
    });
  }

  async removeChild(userId: string, childId: string) {
    const res = await this.prisma.userChild.deleteMany({ where: { id: childId, userId } });
    if (!res.count) throw new NotFoundException('Farzand topilmadi');
    return { ok: true };
  }
}
