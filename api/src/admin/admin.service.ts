import { Injectable, ConflictException, NotFoundException, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { LoginOtpService } from '../common/login-otp.service';
import { RedisService } from '../common/redis.service';
import { TokenService, ActorRole } from '../common/security/token.service';
import { LoginAttemptsService } from '../common/security/login-attempts.service';
import { CreateRegionDto } from './dto/create-region.dto';
import { UpdateRegionDto } from './dto/update-region.dto';
import { CreateClinicDto } from './dto/create-clinic.dto';
import { UpdateClinicDto } from './dto/update-clinic.dto';
import { CreateOwnerDto } from './dto/create-owner.dto';
import { UpdateOwnerDto } from './dto/update-owner.dto';
import { CreateDoctorDto } from './dto/create-doctor.dto';
import { UpdateDoctorDto } from './dto/update-doctor.dto';
import { CreateSpecialtyDto } from './dto/create-specialty.dto';
import { UpdateSpecialtyDto } from './dto/update-specialty.dto';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';

const DASHBOARD_ROLES = ['CLINIC_ADMIN', 'DIRECTOR'];
const DASHBOARD_ACCOUNT_LIMIT = 2;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: LoginOtpService,
    private readonly redis: RedisService,
    private readonly tokens: TokenService,
    private readonly attempts: LoginAttemptsService,
  ) {}

  /** CRM rollari faqat ma’lum ro‘yxatdan bo‘lishi mumkin (privilege escalation himoyasi). */
  private static readonly CRM_ROLES: ActorRole[] = ['CLINIC_ADMIN', 'DIRECTOR', 'ACCOUNTANT', 'CASHIER', 'RECEPTIONIST', 'NURSE'];

  private normalizeCrmRole(role?: string | null): ActorRole {
    const value = String(role || 'RECEPTIONIST').toUpperCase() as ActorRole;
    if (!AdminService.CRM_ROLES.includes(value)) {
      throw new BadRequestException('CRM roli noto‘g‘ri');
    }
    return value;
  }

  // ─── Regions ────────────────────────────────────────

  async createRegion(dto: CreateRegionDto) {
    return this.prisma.region.create({ data: dto });
  }

  async findAllRegions() {
    return this.prisma.region.findMany({ orderBy: { nameUz: 'asc' } });
  }

  async findRegionById(id: string) {
    const region = await this.prisma.region.findUnique({ where: { id } });
    if (!region) throw new NotFoundException('Region not found');
    return region;
  }

  async updateRegion(id: string, dto: UpdateRegionDto) {
    await this.findRegionById(id);
    return this.prisma.region.update({ where: { id }, data: dto });
  }

  async deleteRegion(id: string) {
    await this.findRegionById(id);
    const clinicsCount = await this.prisma.clinic.count({ where: { regionId: id } });
    if (clinicsCount > 0) {
      throw new BadRequestException(
        `Bu hududda ${clinicsCount} ta klinika bor. Avval klinikalarni o'chiring yoki boshqa hududga ko'chiring.`,
      );
    }
    const usersCount = await this.prisma.user.count({ where: { regionId: id } });
    if (usersCount > 0) {
      throw new BadRequestException(
        `Bu hududda ${usersCount} ta foydalanuvchi bor. Avval foydalanuvchilarni boshqa hududga ko'chiring.`,
      );
    }
    return this.prisma.region.delete({ where: { id } });
  }

  // ─── Clinics ────────────────────────────────────────

  async createClinic(dto: CreateClinicDto) {
    await this.findRegionById(dto.regionId);
    return this.prisma.clinic.create({
      data: dto,
      include: { region: true },
    });
  }

  async findAllClinics() {
    const clinics = await this.prisma.clinic.findMany({
      include: {
        region: true,
        owner: true,
        _count: { select: { doctors: true } },
      },
      orderBy: { nameUz: 'asc' },
    });

    // Attach unique patient count per clinic
    const result = await Promise.all(
      clinics.map(async (c) => {
        const patients = await this.prisma.appointment.findMany({
          where: { doctor: { clinicId: c.id } },
          select: { userId: true },
          distinct: ['userId'],
        });
        return { ...c, _patientCount: patients.length };
      }),
    );
    return result;
  }

  async findClinicById(id: string) {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id },
      include: { region: true, owner: true, doctors: true },
    });
    if (!clinic) throw new NotFoundException('Clinic not found');
    return clinic;
  }

  async findClinicsByRegion(regionId: string) {
    return this.prisma.clinic.findMany({
      where: { regionId },
      include: { region: true },
      orderBy: { nameUz: 'asc' },
    });
  }

  async updateClinic(id: string, dto: UpdateClinicDto) {
    await this.findClinicById(id);
    return this.prisma.clinic.update({
      where: { id },
      data: dto,
      include: { region: true },
    });
  }

  async deleteClinic(id: string) {
    await this.findClinicById(id);
    const doctorsCount = await this.prisma.doctor.count({ where: { clinicId: id } });
    if (doctorsCount > 0) {
      throw new BadRequestException(
        `Bu klinikada ${doctorsCount} ta shifokor bor. Avval shifokorlarni o'chiring.`,
      );
    }
    const owner = await this.prisma.clinicOwner.findUnique({ where: { clinicId: id } });
    if (owner) {
      throw new BadRequestException(
        `Bu klinikada egasi bor. Avval egani o'chiring.`,
      );
    }
    return this.prisma.clinic.delete({ where: { id } });
  }

  // ─── Clinic Owners ─────────────────────────────────

  async createOwner(dto: CreateOwnerDto) {
    const clinic = await this.findClinicById(dto.clinicId);
    if (clinic.owner) {
      throw new ConflictException('This clinic already has an owner');
    }
    const hashedPassword = await bcrypt.hash(dto.password, 12);
    return this.prisma.clinicOwner.create({
      data: { ...dto, password: hashedPassword },
      include: { clinic: true },
    });
  }

  async findAllOwners() {
    return this.prisma.clinicOwner.findMany({
      include: { clinic: true },
    });
  }

  async findOwnerById(id: string) {
    const owner = await this.prisma.clinicOwner.findUnique({
      where: { id },
      include: { clinic: true },
    });
    if (!owner) throw new NotFoundException('Owner not found');
    return owner;
  }

  async updateOwner(id: string, dto: UpdateOwnerDto) {
    await this.findOwnerById(id);
    const data: any = { ...dto };
    if (dto.password) {
      data.password = await bcrypt.hash(dto.password, 12);
    }
    return this.prisma.clinicOwner.update({
      where: { id },
      data,
      include: { clinic: true },
    });
  }

  async deleteOwner(id: string) {
    await this.findOwnerById(id);
    return this.prisma.clinicOwner.delete({ where: { id } });
  }

  // ─── CRM accounts ──────────────────────────────────
  // CRM login reads clinic_crm_accounts. Founder management must use the same
  // table; the legacy clinic_owners table is only for the retired phone login.

  private crmAccountSelect(where = '') {
    return `SELECT a.id, a."clinicId", a.username, a."firstName", a."lastName", a.phone,
                   a.role, a.permissions, a."isActive", a."lastLoginAt", a."createdAt", a."updatedAt",
                   c.id AS "clinic_id", c."nameUz" AS "clinic_name_uz", c."nameRu" AS "clinic_name_ru"
            FROM clinic_crm_accounts a
            JOIN clinics c ON c.id = a."clinicId"
            ${where}`;
  }

  private normalizeCrmAccount(row: any) {
    const permissions = typeof row.permissions === 'string' ? JSON.parse(row.permissions || '[]') : (row.permissions || []);
    return {
      id: row.id, clinicId: row.clinicId, username: row.username,
      firstName: row.firstName, lastName: row.lastName, phone: row.phone,
      role: row.role, permissions: Array.isArray(permissions) ? permissions : [],
      isActive: row.isActive, lastLoginAt: row.lastLoginAt, createdAt: row.createdAt, updatedAt: row.updatedAt,
      clinic: { id: row.clinic_id, nameUz: row.clinic_name_uz, nameRu: row.clinic_name_ru },
    };
  }

  private async getCrmAccountById(id: string) {
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(`${this.crmAccountSelect('WHERE a.id = $1')} LIMIT 1`, id);
    if (!rows[0]) throw new NotFoundException('CRM kabineti topilmadi');
    return this.normalizeCrmAccount(rows[0]);
  }

  async findAllCrmAccounts(clinicId?: string) {
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      this.crmAccountSelect(clinicId ? 'WHERE a."clinicId" = $1 ORDER BY a."createdAt" ASC' : 'ORDER BY a."createdAt" ASC'),
      ...(clinicId ? [clinicId] : []),
    );
    return rows.map((row) => this.normalizeCrmAccount(row));
  }

  private async assertDashboardAccountSlot(tx: Prisma.TransactionClient, clinicId: string) {
    // Serialize seat allocation for this clinic across API workers.
    const clinics = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM clinics WHERE id = ${clinicId} FOR UPDATE`;
    if (!clinics.length) throw new NotFoundException('Klinika topilmadi');
    const count = await tx.clinic_crm_accounts.count({
      where: { clinicId, isActive: true, role: { in: DASHBOARD_ROLES, mode: 'insensitive' } },
    });
    if (count >= DASHBOARD_ACCOUNT_LIMIT) {
      throw new ConflictException('Asosiy CRM paneli uchun klinikada ko‘pi bilan 2 ta faol boshqaruvchi yoki direktor hisobi bo‘lishi mumkin');
    }
  }

  async createCrmAccount(dto: { clinicId: string; username: string; password: string; firstName?: string; lastName?: string; phone?: string; role?: string; permissions?: string[]; isActive?: boolean }) {
    const username = dto.username?.trim();
    if (!dto.clinicId || !username || !dto.password) throw new BadRequestException('Klinika, CRM login va parol talab qilinadi');
    if (dto.password.length < 8 || dto.password.length > 128) throw new BadRequestException('CRM paroli 8–128 belgidan iborat bo‘lsin');
    if (!/^[a-zA-Z0-9._-]{3,64}$/.test(username)) throw new BadRequestException('CRM login faqat lotin harflari, raqam va . _ - dan iborat bo‘lsin (3–64)');
    await this.findClinicById(dto.clinicId);
    const duplicate = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>('SELECT id FROM clinic_crm_accounts WHERE LOWER(username) = LOWER($1) LIMIT 1', username);
    if (duplicate[0]) throw new ConflictException('Bu username allaqachon band');
    const id = randomUUID();
    const role = this.normalizeCrmRole(dto.role);
    const isActive = dto.isActive !== false;
    const password = await bcrypt.hash(dto.password, 12);
    await this.prisma.$transaction(async (tx) => {
      if (isActive && DASHBOARD_ROLES.includes(role)) await this.assertDashboardAccountSlot(tx, dto.clinicId);
      await tx.$executeRawUnsafe(
        `INSERT INTO clinic_crm_accounts (id, "clinicId", username, password, "firstName", "lastName", phone, role, permissions, "isActive", "mustChangePassword", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, false, NOW(), NOW())`,
        id, dto.clinicId, username, password, dto.firstName?.trim() || username,
        dto.lastName?.trim() || null, dto.phone?.trim() || null, role, JSON.stringify(dto.permissions || []), isActive,
      );
    });
    return this.getCrmAccountById(id);
  }

  async updateCrmAccount(id: string, dto: { clinicId?: string; username?: string; password?: string; firstName?: string; lastName?: string; phone?: string; role?: string; permissions?: string[]; isActive?: boolean }) {
    await this.getCrmAccountById(id);
    const username = dto.username?.trim();
    if (username) {
      const duplicate = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>('SELECT id FROM clinic_crm_accounts WHERE LOWER(username) = LOWER($1) AND id <> $2 LIMIT 1', username, id);
      if (duplicate[0]) throw new ConflictException('Bu username allaqachon band');
    }
    if (dto.password && (dto.password.length < 8 || dto.password.length > 128)) throw new BadRequestException('CRM paroli 8–128 belgidan iborat bo‘lsin');
    if (username && !/^[a-zA-Z0-9._-]{3,64}$/.test(username)) throw new BadRequestException('CRM login formati noto‘g‘ri');
    if (dto.clinicId) await this.findClinicById(dto.clinicId);
    const password = dto.password ? await bcrypt.hash(dto.password, 12) : null;
    const role = dto.role ? this.normalizeCrmRole(dto.role) : null;
    await this.prisma.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<Array<{ clinicId: string; role: string; isActive: boolean }>>`
        SELECT "clinicId", role, "isActive" FROM clinic_crm_accounts WHERE id = ${id} FOR UPDATE
      `;
      if (!current) throw new NotFoundException('CRM kabineti topilmadi');
      const clinicId = dto.clinicId || current.clinicId;
      const alreadyAllocated = current.isActive && DASHBOARD_ROLES.includes(current.role.toUpperCase());
      const needsSlot = (dto.isActive ?? current.isActive) && DASHBOARD_ROLES.includes(role ?? current.role.toUpperCase());
      if (needsSlot && (!alreadyAllocated || clinicId !== current.clinicId)) {
        await this.assertDashboardAccountSlot(tx, clinicId);
      }
      await tx.$executeRawUnsafe(
        `UPDATE clinic_crm_accounts SET
           "clinicId" = COALESCE($1, "clinicId"), username = COALESCE($2, username), password = COALESCE($3, password),
           "firstName" = COALESCE($4, "firstName"), "lastName" = COALESCE($5, "lastName"), phone = COALESCE($6, phone),
           role = COALESCE($7, role), permissions = COALESCE($8::jsonb, permissions),
           "isActive" = CASE WHEN $9::boolean IS NULL THEN "isActive" ELSE $9 END, "updatedAt" = NOW()
         WHERE id = $10`,
        dto.clinicId || null, username || null, password, dto.firstName?.trim() || null, dto.lastName?.trim() || null,
        dto.phone?.trim() || null, role, dto.permissions === undefined ? null : JSON.stringify(dto.permissions), dto.isActive ?? null, id,
      );
    });
    return this.getCrmAccountById(id);
  }

  async deleteCrmAccount(id: string) {
    await this.getCrmAccountById(id);
    await this.prisma.$executeRawUnsafe('DELETE FROM clinic_crm_accounts WHERE id = $1', id);
    return { success: true };
  }

  // ─── Specialties (Founder only) ─────────────────────

  async createSpecialty(dto: CreateSpecialtyDto) {
    return this.prisma.specialty.create({ data: dto });
  }

  async findAllSpecialties() {
    return this.prisma.specialty.findMany({ orderBy: { nameUz: 'asc' } });
  }

  async findSpecialtyById(id: string) {
    const specialty = await this.prisma.specialty.findUnique({ where: { id } });
    if (!specialty) throw new NotFoundException('Specialty not found');
    return specialty;
  }

  async updateSpecialty(id: string, dto: UpdateSpecialtyDto) {
    await this.findSpecialtyById(id);
    return this.prisma.specialty.update({ where: { id }, data: dto });
  }

  async deleteSpecialty(id: string) {
    await this.findSpecialtyById(id);
    const doctorsCount = await this.prisma.doctor.count({ where: { specialtyId: id } });
    if (doctorsCount > 0) {
      throw new BadRequestException(
        `Bu mutaxassislikda ${doctorsCount} ta shifokor bor. Avval shifokorlarni o'chiring yoki boshqa mutaxassislikka ko'chiring.`,
      );
    }
    return this.prisma.specialty.delete({ where: { id } });
  }

  // ─── Doctors (Clinic Owner manages) ─────────────────

  async createDoctor(dto: CreateDoctorDto) {
    await this.findClinicById(dto.clinicId);
    await this.findSpecialtyById(dto.specialtyId);
    const hashedPassword = await bcrypt.hash(dto.password, 12);
    return this.prisma.doctor.create({
      data: { ...dto, password: hashedPassword },
      include: { clinic: true, specialty: true },
    });
  }

  async findDoctorsByClinic(clinicId: string) {
    return this.prisma.doctor.findMany({
      where: { clinicId },
      include: { clinic: true, specialty: true },
      orderBy: { firstName: 'asc' },
    });
  }

  async findAllDoctors() {
    return this.prisma.doctor.findMany({
      include: { clinic: true, specialty: true },
      orderBy: { firstName: 'asc' },
    });
  }

  async findDoctorById(id: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id },
      include: { clinic: true, specialty: true, reviews: true },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return doctor;
  }

  async updateDoctor(id: string, dto: UpdateDoctorDto) {
    await this.findDoctorById(id);
    const data: any = { ...dto };
    if (dto.password) {
      data.password = await bcrypt.hash(dto.password, 12);
    }
    return this.prisma.doctor.update({
      where: { id },
      data,
      include: { clinic: true, specialty: true },
    });
  }

  async deleteDoctor(id: string) {
    await this.findDoctorById(id);
    const appointmentsCount = await this.prisma.appointment.count({ where: { doctorId: id } });
    if (appointmentsCount > 0) {
      throw new BadRequestException(
        `Bu shifokorning ${appointmentsCount} ta qabuli bor. Avval qabullarni o'chiring.`,
      );
    }
    // Cascade delete schedules and timeoffs
    await this.prisma.schedule.deleteMany({ where: { doctorId: id } });
    await this.prisma.timeOff.deleteMany({ where: { doctorId: id } });
    await this.prisma.review.deleteMany({ where: { doctorId: id } });
    return this.prisma.doctor.delete({ where: { id } });
  }

  // ─── Auth (Founder & Clinic Owner login) ────────────

  async loginFounder(phone: string, password: string) {
    const identifier = (phone || '').trim();
    await this.attempts.assertNotLocked('founder', identifier);
    const admin = identifier ? await this.prisma.admin.findUnique({ where: { phone: identifier } }) : null;
    // Hisob bor-yo‘qligini oshkor qilmaslik uchun xabar va vaqt bir xil.
    const valid = await this.attempts.verifyPassword(password, admin?.password);
    if (!admin || !valid || admin.role !== 'FOUNDER') {
      await this.attempts.registerFailure('founder', identifier);
      throw new UnauthorizedException('Login yoki parol xato');
    }
    await this.attempts.reset('founder', identifier);
    return {
      id: admin.id,
      phone: admin.phone,
      role: admin.role,
      ...this.tokens.issue({ sub: admin.id, role: 'FOUNDER' }),
    };
  }

  async loginPlus(username: string, password: string) {
    const identifier = username.trim().toLowerCase();
    await this.attempts.assertNotLocked('plus', identifier);
    const account = identifier ? await this.prisma.admin.findUnique({ where: { username: identifier } }) : null;
    const valid = await this.attempts.verifyPassword(password, account?.password);
    if (!account || account.role !== 'PLUS_ADMIN' || !valid) {
      await this.attempts.registerFailure('plus', identifier);
      throw new UnauthorizedException('Login yoki parol xato');
    }
    await this.attempts.reset('plus', identifier);
    return {
      id: account.id,
      username: account.username,
      role: account.role,
      ...this.tokens.issue({ sub: account.id, role: 'PLUS_ADMIN' }),
    };
  }

  async loginOwner(phone: string, password: string) {
    const identifier = (phone || '').trim();
    await this.attempts.assertNotLocked('owner', identifier);
    const owner = identifier
      ? await this.prisma.clinicOwner.findUnique({ where: { phone: identifier }, include: { clinic: true } })
      : null;
    const valid = await this.attempts.verifyPassword(password, owner?.password);
    if (!owner || !valid) {
      await this.attempts.registerFailure('owner', identifier);
      throw new UnauthorizedException('Login yoki parol xato');
    }
    await this.attempts.reset('owner', identifier);
    return {
      id: owner.id,
      phone: owner.phone,
      clinicId: owner.clinicId,
      clinic: owner.clinic,
      ...this.tokens.issue({ sub: owner.id, role: 'CLINIC_OWNER', clinicId: owner.clinicId }),
    };
  }

  private async findCrmAccount(username: string) {
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT a.id, a.username, a.password, a.role, a."clinicId", a."firstName", a."lastName", a.phone,
              a."telegramId"::text AS "telegramId", a."isActive",
              c."nameUz", c."nameRu", c.address, c.phone AS "clinicPhone"
       FROM clinic_crm_accounts a
       JOIN clinics c ON c.id = a."clinicId"
       WHERE LOWER(a.username) = LOWER($1) LIMIT 1`,
      username.trim(),
    );
    return rows[0] || null;
  }

  private crmResponse(account: any) {
    return {
      id: account.id,
      username: account.username,
      fullName: [account.firstName, account.lastName].filter(Boolean).join(' ') || account.username,
      phone: account.phone,
      role: account.role,
      clinicId: account.clinicId,
      clinic: {
        id: account.clinicId,
        nameUz: account.nameUz,
        nameRu: account.nameRu,
        address: account.address,
        phone: account.clinicPhone,
      },
    };
  }

  async loginCrm(username: string, password: string) {
    const identifier = (username || '').trim();
    if (!identifier) throw new UnauthorizedException('Login yoki parol xato');
    await this.attempts.assertNotLocked('crm', identifier);
    const account = await this.findCrmAccount(identifier);
    const valid = await this.attempts.verifyPassword(password, account?.password);
    if (!account || !account.isActive || !valid) {
      await this.attempts.registerFailure('crm', identifier);
      throw new UnauthorizedException('Login yoki parol xato');
    }
    await this.attempts.reset('crm', identifier);
    if (DASHBOARD_ROLES.includes(String(account.role).toUpperCase())) return this.completeCrmLogin(account);
    if (!account.telegramId) {
      const linkId = randomUUID();
      await this.redis.set(`bees:crm-link:${linkId}`, JSON.stringify({ accountId: account.id }), 10 * 60);
      const botUsername = (process.env.TELEGRAM_BOT_USERNAME || 'BeesUz_bot').replace(/^@/, '');
      return { telegramLinkRequired: true, linkId, telegramLink: `https://t.me/${botUsername}?start=crm_${linkId}` };
    }
    const challenge = await this.otp.issue({
      actorType: 'CRM', actorId: account.id, telegramId: account.telegramId, purpose: 'login',
    });
    return { otpRequired: true, ...challenge };
  }

  async verifyCrmTelegramLink(linkId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(linkId)) throw new BadRequestException('Telegram bog‘lash havolasi noto‘g‘ri');
    const raw = await this.redis.get(`bees:crm-link:${linkId}`);
    if (!raw) throw new BadRequestException('Bog‘lash havolasi tugagan. Kirishni qaytadan boshlang');
    const { accountId } = JSON.parse(raw) as { accountId: string };
    const accounts = await this.prisma.$queryRawUnsafe<Array<{ id: string; username: string; telegramId: string | null }>>(
      'SELECT id, username, "telegramId"::text AS "telegramId" FROM clinic_crm_accounts WHERE id = $1 LIMIT 1', accountId,
    );
    const account = accounts[0];
    if (!account) throw new NotFoundException('CRM kabineti topilmadi');
    if (!account.telegramId) return { linked: false };
    await this.redis.del(`bees:crm-link:${linkId}`);
    const row = await this.findCrmAccount(account.username);
    if (!row?.telegramId) return { linked: false };
    const challenge = await this.otp.issue({ actorType: 'CRM', actorId: row.id, telegramId: row.telegramId, purpose: 'login' });
    return { otpRequired: true, ...challenge };
  }

  async verifyCrmOtp(challengeId: string, code: string) {
    const challenge = await this.otp.consume(challengeId, code, 'login');
    if (challenge.actorType !== 'CRM') throw new ConflictException('Kod ushbu kabinetga tegishli emas');
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT a.id, a.username, a.role, a."clinicId", a."firstName", a."lastName", a.phone,
              c."nameUz", c."nameRu", c.address, c.phone AS "clinicPhone"
       FROM clinic_crm_accounts a JOIN clinics c ON c.id = a."clinicId"
       WHERE a.id = $1 AND a."isActive" = true LIMIT 1`,
      challenge.actorId,
    );
    if (!rows[0]) throw new NotFoundException('CRM profili topilmadi');
    return this.completeCrmLogin(rows[0]);
  }

  private async completeCrmLogin(account: any) {
    await this.prisma.$executeRawUnsafe('UPDATE clinic_crm_accounts SET "lastLoginAt" = NOW(), "updatedAt" = NOW() WHERE id = $1', account.id);
    const response = this.crmResponse(account);
    const role = AdminService.CRM_ROLES.includes(String(response.role).toUpperCase() as ActorRole)
      ? (String(response.role).toUpperCase() as ActorRole)
      : 'RECEPTIONIST';
    return { ...response, ...this.tokens.issue({ sub: response.id, role, clinicId: response.clinicId }) };
  }

  async requestClinicPasswordReset(identifier: string) {
    const account = await this.findCrmAccount(identifier);
    if (account?.telegramId) {
      try {
        const challenge = await this.otp.issue({ actorType: 'CRM', actorId: account.id, telegramId: account.telegramId, purpose: 'password-reset' });
        return { ...challenge, delivered: true };
      } catch {
        return { delivered: false };
      }
    }

    // Backward-compatible legacy owner login: only send to a bot account that
    // has the exact same verified phone number as the owner record.
    const owners = await this.prisma.$queryRawUnsafe<Array<{ id: string; telegramId: string | null }>>(
      `SELECT o.id, u."telegramId"::text AS "telegramId"
       FROM clinic_owners o JOIN users u ON u.phone = o.phone
       WHERE o.phone = $1 LIMIT 1`,
      identifier.trim(),
    );
    if (owners[0]?.telegramId) {
      try {
        const challenge = await this.otp.issue({ actorType: 'CLINIC_OWNER', actorId: owners[0].id, telegramId: owners[0].telegramId, purpose: 'password-reset' });
        return { ...challenge, delivered: true };
      } catch {
        return { delivered: false };
      }
    }
    return { delivered: false };
  }

  async resetClinicPassword(challengeId: string, code: string, newPassword: string) {
    if (newPassword.length < 8 || newPassword.length > 128) {
      throw new BadRequestException('Yangi parol 8–128 belgidan iborat bo‘lishi kerak');
    }
    const challenge = await this.otp.consume(challengeId, code, 'password-reset');
    const password = await bcrypt.hash(newPassword, 12);
    if (challenge.actorType === 'CRM') {
      await this.prisma.$executeRawUnsafe('UPDATE clinic_crm_accounts SET password = $1, "mustChangePassword" = false, "updatedAt" = NOW() WHERE id = $2', password, challenge.actorId);
    } else if (challenge.actorType === 'CLINIC_OWNER') {
      await this.prisma.$executeRawUnsafe('UPDATE clinic_owners SET password = $1, "updatedAt" = NOW() WHERE id = $2', password, challenge.actorId);
    } else {
      throw new ConflictException('Kod ushbu kabinetga tegishli emas');
    }
    return { success: true };
  }

  async getPlatformSettings() {
    return this.prisma.$queryRawUnsafe<Array<any>>('SELECT id, key, value, description, "updatedAt", "createdAt" FROM platform_settings ORDER BY key ASC');
  }

  async updatePlatformSetting(key: string, value: number, description?: string) {
    if (!/^[a-z0-9_]{3,80}$/i.test(key) || !Number.isFinite(value) || value < 0) {
      throw new BadRequestException('Sozlama qiymati noto‘g‘ri');
    }
    const id = randomUUID();
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO platform_settings (id, key, value, description, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = COALESCE(EXCLUDED.description, platform_settings.description), "updatedAt" = NOW()`,
      id, key, value, description || null,
    );
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>('SELECT id, key, value, description, "updatedAt", "createdAt" FROM platform_settings WHERE key = $1', key);
    return rows[0];
  }

  async getBeCoinTransactions() {
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT t.id, t.type::text AS type, t.amount, t."balanceAfter", t.description, t."createdAt",
              w.id AS "walletId", w.balance AS "walletBalance", u.id AS "userId", u."firstName", u."lastName", u.phone
       FROM becoin_transactions t
       JOIN becoin_wallets w ON w.id = t."walletId"
       JOIN users u ON u.id = w."userId"
       ORDER BY t."createdAt" DESC LIMIT 500`,
    );
    return rows.map((row) => ({
      id: row.id, type: row.type, amount: row.amount, balanceAfter: row.balanceAfter,
      description: row.description, createdAt: row.createdAt,
      wallet: { id: row.walletId, balance: row.walletBalance, user: { id: row.userId, firstName: row.firstName, lastName: row.lastName, phone: row.phone } },
    }));
  }

  async searchFounderPatients(query: string) {
    const normalized = query.trim();
    if (normalized.length < 2) throw new BadRequestException('Qidiruv uchun kamida 2 ta belgi kiriting');
    const rows = await this.prisma.$queryRawUnsafe<Array<any>>(
      `SELECT u.id, u."firstName", u."lastName", u.phone, w.balance AS "walletBalance"
       FROM users u
       LEFT JOIN becoin_wallets w ON w."userId" = u.id
       WHERE u.phone ILIKE '%' || $1 || '%'
          OR COALESCE(u."firstName", '') ILIKE '%' || $1 || '%'
          OR COALESCE(u."lastName", '') ILIKE '%' || $1 || '%'
       ORDER BY u."createdAt" DESC
       LIMIT 20`,
      normalized,
    );
    return rows.map((row) => ({
      id: row.id,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone,
      beCoinWallet: { balance: row.walletBalance ?? 0 },
    }));
  }

  async adjustBeCoin(userId: string, amount: number, description: string) {
    const credit = Math.trunc(amount);
    const note = description.trim();
    if (!userId || !Number.isSafeInteger(credit) || credit <= 0 || credit > 10_000_000) {
      throw new BadRequestException('BeCoin miqdori noto‘g‘ri');
    }
    if (note.length < 3 || note.length > 500) {
      throw new BadRequestException('Izoh 3–500 belgidan iborat bo‘lishi kerak');
    }

    return this.prisma.$transaction(async (tx) => {
      const users = await tx.$queryRawUnsafe<Array<{ id: string }>>('SELECT id FROM users WHERE id = $1 LIMIT 1', userId);
      if (!users[0]) throw new NotFoundException('Foydalanuvchi topilmadi');

      let wallets = await tx.$queryRawUnsafe<Array<{ id: string; balance: number }>>(
        'SELECT id, balance FROM becoin_wallets WHERE "userId" = $1 FOR UPDATE', userId,
      );
      if (!wallets[0]) {
        const walletId = randomUUID();
        await tx.$executeRawUnsafe(
          `INSERT INTO becoin_wallets (id, "userId", balance, earned, spent, "createdAt", "updatedAt")
           VALUES ($1, $2, 0, 0, 0, NOW(), NOW())`,
          walletId, userId,
        );
        wallets = [{ id: walletId, balance: 0 }];
      }

      const wallet = wallets[0];
      const balanceAfter = Number(wallet.balance) + credit;
      await tx.$executeRawUnsafe(
        `UPDATE becoin_wallets
         SET balance = $1, earned = earned + $2, "updatedAt" = NOW()
         WHERE id = $3`,
        balanceAfter, credit, wallet.id,
      );
      const transactionId = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO becoin_transactions (id, "walletId", type, amount, "balanceAfter", description, "createdAt")
         VALUES ($1, $2, 'MANUAL_CREDIT', $3, $4, $5, NOW())`,
        transactionId, wallet.id, credit, balanceAfter, note,
      );
      return { id: transactionId, walletId: wallet.id, userId, amount: credit, balanceAfter, description: note, type: 'MANUAL_CREDIT' };
    });
  }

  // ─── Founder dashboard ─────────────────────────────

  async getFounderDashboard(days = 7) {
    const periodDays = Math.min(Math.max(Math.floor(days), 1), 90);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const periodStart = new Date(today);
    periodStart.setDate(periodStart.getDate() - periodDays + 1);
    const toDayKey = (value: Date) => value.toISOString().slice(0, 10);

    const [appointments, doctors, users, clinics] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { date: { gte: periodStart } },
        include: { doctor: { include: { clinic: true, specialty: true } } },
      }),
      this.prisma.doctor.findMany({
        include: { clinic: true, specialty: true, reviews: true },
      }),
      this.prisma.user.findMany({ select: { gender: true } }),
      this.prisma.clinic.count(),
    ]);

    const appointmentsByDoctor = new Map<string, typeof appointments>();
    const timelineCounts = new Map<string, number>();
    for (let offset = 0; offset < periodDays; offset += 1) {
      const date = new Date(periodStart);
      date.setDate(periodStart.getDate() + offset);
      timelineCounts.set(toDayKey(date), 0);
    }

    let revenue = 0;
    let todayAppointments = 0;
    for (const appointment of appointments) {
      const key = toDayKey(appointment.date);
      timelineCounts.set(key, (timelineCounts.get(key) || 0) + 1);
      const doctorAppointments = appointmentsByDoctor.get(appointment.doctorId) || [];
      doctorAppointments.push(appointment);
      appointmentsByDoctor.set(appointment.doctorId, doctorAppointments);

      if (key === toDayKey(today)) todayAppointments += 1;
      if (appointment.status === 'COMPLETED') {
        revenue += appointment.finalPrice ?? appointment.doctor.price ?? 0;
      }
    }

    const genders = { male: 0, female: 0, unknown: 0 };
    for (const user of users) {
      if (user.gender === 'MALE') genders.male += 1;
      else if (user.gender === 'FEMALE') genders.female += 1;
      else genders.unknown += 1;
    }

    const doctorStats = doctors.map((doctor) => {
      const doctorAppointments = appointmentsByDoctor.get(doctor.id) || [];
      const doctorRevenue = doctorAppointments
        .filter((appointment) => appointment.status === 'COMPLETED')
        .reduce((sum, appointment) => sum + (appointment.finalPrice ?? doctor.price ?? 0), 0);
      const rating = doctor.reviews.length
        ? doctor.reviews.reduce((sum, review) => sum + review.rating, 0) / doctor.reviews.length
        : 0;

      return {
        id: doctor.id,
        name: `${doctor.firstName} ${doctor.lastName}`.trim(),
        specialty: doctor.specialty.nameUz,
        clinic: doctor.clinic.nameUz,
        revenue: doctorRevenue,
        appointments: doctorAppointments.length,
        rating: Number(rating.toFixed(1)),
      };
    });

    return {
      timeline: Array.from(timelineCounts, ([date, count]) => ({ date, appointments: count })),
      demographics: {
        genders,
        // Tug‘ilgan sana modeli yo‘q; noto‘g‘ri yosh guruhlarini hisoblamaslik uchun alohida ko‘rsatamiz.
        ages: { "Kiritilmagan": users.length },
      },
      doctorStats,
      kpis: {
        revenue,
        clinics,
        doctors: doctors.length,
        users: users.length,
        todayAppointments,
        beCoinIssued: 0,
      },
    };
  }

  // ─── Clinic Stats (Owner Dashboard) ─────────────────

  async getClinicStats(clinicId: string) {
    const doctors = await this.prisma.doctor.findMany({
      where: { clinicId },
      include: { specialty: true, schedules: true },
    });

    const appointments = await this.prisma.appointment.findMany({
      where: { doctor: { clinicId } },
      include: { user: true, diagnosis: true, doctor: { include: { specialty: true } } },
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    });

    const totalDoctors = doctors.length;
    const totalAppointments = appointments.length;
    const completedAppointments = appointments.filter(a => a.status === 'COMPLETED').length;
    const pendingAppointments = appointments.filter(a => a.status === 'PENDING').length;
    const acceptedAppointments = appointments.filter(a => a.status === 'ACCEPTED').length;
    const cancelledAppointments = appointments.filter(a => a.status === 'CANCELLED').length;

    // Revenue = finalPrice if set, otherwise doctor default price
    const totalRevenue = appointments
      .filter(a => a.status === 'COMPLETED')
      .reduce((sum, a) => sum + (a.finalPrice ?? a.doctor?.price ?? 0), 0);

    // Today's stats
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayEnd = new Date(today);
    todayEnd.setHours(23, 59, 59, 999);

    const todayAppointments = appointments.filter(a => {
      const d = new Date(a.date);
      return d >= today && d <= todayEnd;
    });

    const todayRevenue = todayAppointments
      .filter(a => a.status === 'COMPLETED')
      .reduce((sum, a) => sum + (a.finalPrice ?? a.doctor?.price ?? 0), 0);

    return {
      totalDoctors,
      totalAppointments,
      completedAppointments,
      pendingAppointments,
      acceptedAppointments,
      cancelledAppointments,
      totalRevenue,
      todayAppointments: todayAppointments.length,
      todayRevenue,
      doctors,
      appointments,
    };
  }

  // ─── All Users (Founder) ────────────────────────────

  async findAllUsers() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  // ─── Clinic Patients (Owner) ────────────────────────

  async getClinicPatients(clinicId: string) {
    const appointments = await this.prisma.appointment.findMany({
      where: { doctor: { clinicId } },
      include: {
        user: true,
        doctor: { include: { specialty: true } },
        diagnosis: true,
      },
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    });

    // Group by user
    const userMap = new Map<string, any>();
    for (const a of appointments) {
      if (!a.user || !a.userId) continue;
      const uid = a.userId as string;
      if (!userMap.has(uid)) {
        userMap.set(uid, {
          ...a.user,
          appointments: [],
          totalVisits: 0,
          completedVisits: 0,
        });
      }
      const u = userMap.get(uid);
      u.appointments.push(a);
      u.totalVisits++;
      if (a.status === 'COMPLETED') u.completedVisits++;
    }

    return Array.from(userMap.values());
  }
}
