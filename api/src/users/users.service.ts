import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateChildDto } from './dto/user-extra.dto';
import { BillingService } from '../billing/billing.service';
import { Gender } from '@prisma/client';
import { TokenService } from '../common/security/token.service';
import { verifyTelegramInitData } from '../common/security/telegram-init-data';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly billing: BillingService,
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
    return list.map(({ clinics, ...d }) => ({ ...d, clinic: clinics }));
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

  async removeChild(userId: string, childId: string) {
    const res = await this.prisma.userChild.deleteMany({ where: { id: childId, userId } });
    if (!res.count) throw new NotFoundException('Farzand topilmadi');
    return { ok: true };
  }
}
