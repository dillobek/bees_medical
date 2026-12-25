import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { verifyTelegramInitData } from '../common/security/telegram-init-data';
import { signClinicMedicalUrl } from '../common/security/signed-url';

type HomeNurseInput = { service?: string; address?: string; preferredAt?: string; note?: string };

const DEFAULT_FEATURES = { doctors: true, services: true, appointments: true, medicalHistory: true, labResults: true, homeNurse: true };
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class ClinicsService {
  constructor(private readonly prisma: PrismaService) {}

  async findPublicRegions() {
    return this.prisma.region.findMany({
      select: { id: true, nameUz: true, nameRu: true },
      orderBy: { nameUz: 'asc' },
    });
  }

  async findByRegion(regionId: string) {
    return this.prisma.clinic.findMany({
      where: { regionId, isActive: true },
      include: { region: true },
      orderBy: { nameUz: 'asc' },
    });
  }

  async findById(id: string) {
    return this.prisma.clinic.findUnique({
      where: { id },
      include: {
        region: true,
        // Faqat ochiq maydonlar — telefon, login, telegramId chiqmaydi.
        doctors: {
          select: {
            id: true, firstName: true, lastName: true, photo: true, room: true,
            specialtyId: true, experienceYears: true, price: true, avgServiceMin: true, clinicId: true,
          },
        },
      },
    });
  }

  async getSpecialties(clinicId: string) {
    const doctors = await this.prisma.doctor.findMany({
      where: { clinicId },
      select: { specialty: true },
      distinct: ['specialtyId'],
    });
    return doctors.map(d => d.specialty);
  }

  // ─── Klinika Telegram boti ichidagi webapp ────────────────

  /** initData klinika boti (yoki asosiy Bee's bot) tokeni bilan tekshiriladi. */
  private async webappContext(clinicId: string, initData: string) {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: clinicId, isActive: true },
      select: { id: true, nameUz: true, nameRu: true, address: true, phone: true, logoUrl: true, websiteUrl: true, instagramUrl: true, telegramUrl: true, telegramBotToken: true, botWebappSettings: true },
    });
    if (!clinic) throw new NotFoundException('Klinika topilmadi');
    let tgUser: { id: number } | null = null;
    for (const token of [clinic.telegramBotToken, process.env.BOT_TOKEN]) {
      if (!token) continue;
      try {
        tgUser = verifyTelegramInitData(initData, token).user;
        break;
      } catch {
        /* keyingi tokenni sinab ko'ramiz */
      }
    }
    if (!tgUser) throw new UnauthorizedException('Telegram ma’lumoti tasdiqlanmadi. Webappni klinika botidan qayta oching');
    const telegramId = BigInt(tgUser.id);
    const link = await this.prisma.clinic_bot_users.findUnique({ where: { clinicId_telegramId: { clinicId, telegramId } }, select: { userId: true } });
    const user = link
      ? await this.prisma.user.findUnique({ where: { id: link.userId }, select: { id: true } })
      : await this.prisma.user.findUnique({ where: { telegramId }, select: { id: true } });
    const { telegramBotToken: _secret, botWebappSettings, ...publicClinic } = clinic;
    const settings = (botWebappSettings && typeof botWebappSettings === 'object' ? botWebappSettings : {}) as any;
    const features = { ...DEFAULT_FEATURES, ...(settings.features && typeof settings.features === 'object' ? settings.features : {}) };
    return { clinic: publicClinic, features, userId: user?.id ?? null };
  }

  async webappOverview(clinicId: string, initData: string) {
    const ctx = await this.webappContext(clinicId, initData);
    const [doctors, services] = await Promise.all([
      this.prisma.doctor.findMany({
        where: { clinicId, isActive: true },
        orderBy: { lastName: 'asc' },
        select: {
          id: true, firstName: true, lastName: true, photo: true, room: true, phone: true, workLocation: true, experienceYears: true,
          price: true, firstVisitPrice: true, followUpPrice: true, avgServiceMin: true, biouz: true, bioru: true, clinicId: true,
          specialty: { select: { id: true, nameUz: true, nameRu: true } },
          clinic: { select: { id: true, nameUz: true, nameRu: true, address: true, phone: true } },
        },
      }),
      this.prisma.clinic_webapp_services.findMany({ where: { clinicId, isActive: true }, orderBy: { name: 'asc' } }),
    ]);
    let appointments: any[] = [];
    let history: any[] = [];
    let medicalDocuments: any[] = [];
    if (ctx.userId) {
      const doctorSel = { select: { id: true, firstName: true, lastName: true, specialty: { select: { nameUz: true, nameRu: true } } } };
      [appointments, history, medicalDocuments] = await Promise.all([
        this.prisma.appointment.findMany({ where: { userId: ctx.userId, doctor: { clinicId } }, orderBy: [{ date: 'desc' }, { startTime: 'desc' }], take: 50, include: { doctor: doctorSel } }),
        this.prisma.appointment.findMany({
          where: { userId: ctx.userId, doctor: { clinicId }, OR: [{ status: 'COMPLETED' }, { diagnosis: { isNot: null } }] },
          orderBy: { date: 'desc' },
          take: 50,
          include: { doctor: doctorSel, diagnosis: true },
        }),
        this.prisma.clinic_medical_documents.findMany({ where: { userId: ctx.userId, clinicId }, orderBy: { createdAt: 'desc' }, take: 50 }),
      ]);
      const rx = await this.prisma.prescriptions.findMany({ where: { userId: ctx.userId, clinicId }, select: { id: true, appointmentId: true, diagnosis: true, code: true, createdAt: true } });
      history = history.map((a) => ({ ...a, prescriptions: rx.filter((r) => r.appointmentId === a.id) }));
    }
    medicalDocuments = medicalDocuments.map((d: any) => ({ ...d, fileUrl: signClinicMedicalUrl(d.fileUrl) }));
    return { clinic: ctx.clinic, features: ctx.features, registered: Boolean(ctx.userId), doctors, services, appointments, history, medicalDocuments };
  }

  async requestHomeNurse(clinicId: string, initData: string, dto: HomeNurseInput) {
    const ctx = await this.webappContext(clinicId, initData);
    if (ctx.features.homeNurse === false) throw new BadRequestException('Bu klinikada uyga hamshira xizmati yoqilmagan');
    if (!ctx.userId) throw new BadRequestException('Avval Bee’s Medical’da ro‘yxatdan o‘ting');
    return this.createHomeVisit(clinicId, ctx.userId, dto);
  }

  // ─── Mobil ilova: xizmatlar katalogi va uyga hamshira ─────────

  private featuresOf(botWebappSettings: unknown) {
    const settings = (botWebappSettings && typeof botWebappSettings === 'object' ? botWebappSettings : {}) as any;
    return { ...DEFAULT_FEATURES, ...(settings.features && typeof settings.features === 'object' ? settings.features : {}) };
  }

  /** Barcha faol klinikalarning tibbiy xizmatlari va uyga hamshira chaqirish mumkin bo'lgan klinikalar. */
  /** Faol klinikalar — faqat ochiq maydonlar (token va ichki sozlamalar chiqmaydi). */
  async publicList() {
    const clinics = await this.prisma.clinic.findMany({
      where: { isActive: true },
      select: {
        id: true, nameUz: true, nameRu: true, address: true, phone: true, logoUrl: true,
        instagramUrl: true, telegramUrl: true, websiteUrl: true, insuranceEnabled: true,
        region: { select: { id: true, nameUz: true, nameRu: true } },
        doctors: { where: { isActive: true }, select: { specialty: { select: { id: true, nameUz: true, nameRu: true } } } },
      },
      orderBy: { nameUz: 'asc' },
    });
    return clinics.map(({ doctors, ...c }) => {
      const specialties = new Map(doctors.map((d) => [d.specialty.id, d.specialty]));
      return { ...c, doctorCount: doctors.length, specialties: [...specialties.values()] };
    });
  }

  async webappCatalog() {
    const clinics = await this.prisma.clinic.findMany({
      where: { isActive: true },
      select: { id: true, nameUz: true, nameRu: true, address: true, phone: true, botWebappSettings: true },
      orderBy: { nameUz: 'asc' },
    });
    const withFeatures = clinics.map(({ botWebappSettings, ...clinic }) => ({ clinic, features: this.featuresOf(botWebappSettings) }));
    const serviceClinics = withFeatures.filter((c) => c.features.services !== false).map((c) => c.clinic);
    const services = await this.prisma.clinic_webapp_services.findMany({
      where: { isActive: true, clinicId: { in: serviceClinics.map((c) => c.id) } },
      select: { id: true, clinicId: true, name: true, description: true, price: true },
      orderBy: { name: 'asc' },
    });
    const byId = new Map(serviceClinics.map((c) => [c.id, c]));
    return {
      services: services.map((s) => ({ ...s, clinic: byId.get(s.clinicId) ?? null })),
      nurseClinics: withFeatures.filter((c) => c.features.homeNurse !== false).map((c) => c.clinic),
    };
  }

  /** Mobil ilovadan (tizimga kirgan bemor) uyga hamshira chaqirish. */
  async requestHomeNurseForUser(clinicId: string, userId: string, dto: HomeNurseInput) {
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, isActive: true }, select: { botWebappSettings: true } });
    if (!clinic) throw new NotFoundException('Klinika topilmadi');
    if (this.featuresOf(clinic.botWebappSettings).homeNurse === false) throw new BadRequestException('Bu klinikada uyga hamshira xizmati yoqilmagan');
    return this.createHomeVisit(clinicId, userId, dto);
  }

  /** Bemorning uyga hamshira so'rovlari (mobil ilova). */
  homeVisitsOf(userId: string) {
    return this.prisma.clinic_home_visit_requests.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { clinics: { select: { id: true, nameUz: true, nameRu: true } } },
    });
  }

  private async createHomeVisit(clinicId: string, userId: string, dto: HomeNurseInput) {
    const service = String(dto.service || '').trim().slice(0, 300);
    const address = String(dto.address || '').trim().slice(0, 500);
    if (service.length < 2 || address.length < 5) throw new BadRequestException('Xizmat va manzilni to‘liq kiriting');
    const preferredAt = dto.preferredAt ? new Date(dto.preferredAt) : null;
    const open = await this.prisma.clinic_home_visit_requests.count({ where: { clinicId, userId, status: 'NEW' } });
    if (open >= 3) throw new BadRequestException('Sizda ko‘rib chiqilmagan so‘rovlar bor. Klinika javobini kuting');
    return this.prisma.clinic_home_visit_requests.create({
      data: {
        clinicId,
        userId,
        service,
        address,
        preferredAt: preferredAt && !Number.isNaN(preferredAt.getTime()) ? preferredAt : null,
        note: dto.note ? String(dto.note).trim().slice(0, 1000) : null,
      },
    });
  }
}
