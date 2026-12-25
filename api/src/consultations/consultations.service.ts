import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { signedPath, verifyResource } from '../common/security/signed-url';

/** Chat faylining imzolangan, muddatli havolasi — faqat chat ishtirokchisiga ro'yxat bilan beriladi. */
const chatMediaUrl = (messageId: string) => signedPath(`/api/consultations/media/${messageId}`, `chat-msg/${messageId}`);
const shapeMessage = (m: any) => ({ ...m, hasMedia: Boolean(m.mediaPath), mediaUrl: m.mediaPath ? chatMediaUrl(m.id) : undefined, mediaPath: undefined });
import { PrismaService } from '../common/prisma.service';
import { WalletService } from '../billing/wallet.service';
import { MediaService, UploadedFileLike } from '../media/media.service';
import { DoctorSubscriptionsService } from '../plans/doctor-subscriptions.service';

const ACCESS_DAYS = 30;
const MSG_MAX = 4000;

const DOCTOR_CARD = {
  id: true,
  firstName: true,
  lastName: true,
  photo: true,
  experienceYears: true,
  paidChatEnabled: true,
  paidChatPrice: true,
  subscriptionPrice: true,
  personalSubscriptionEnabled: true,
  specialty: { select: { id: true, nameUz: true, nameRu: true } },
  clinic: { select: { id: true, nameUz: true, nameRu: true, paidChatPrice: true } },
} as const;

function cleanText(value: unknown) {
  const text = String(value ?? '').trim();
  if (text.length < 1) throw new BadRequestException('Xabar bo‘sh');
  return text.slice(0, MSG_MAX);
}

/**
 * Pullik shaxsiy chat: bemor shifokorga 30 kunlik ruxsat sotib oladi (BeCoin),
 * yoki shu shifokorga faol shaxsiy obunasi bo'lsa — chat obuna ichida bepul.
 */
@Injectable()
export class ConsultationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly media: MediaService,
    private readonly subs: DoctorSubscriptionsService,
  ) {}

  private chatPrice(d: { paidChatPrice: number; subscriptionPrice: number; clinic?: { paidChatPrice: number } | null }) {
    return d.paidChatPrice || d.clinic?.paidChatPrice || d.subscriptionPrice || 0;
  }

  private async activeAccess(userId: string, doctorId: string) {
    return this.prisma.paid_chat_accesses.findFirst({
      where: { userId, doctorId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
      orderBy: { expiresAt: 'desc' },
    });
  }

  async canChat(userId: string, doctorId: string) {
    if (await this.activeAccess(userId, doctorId)) return true;
    return this.subs.activeFor(userId, doctorId);
  }

  // ─── Bemor ───────────────────────────────────────────

  async offerings(userId: string) {
    const now = new Date();
    const [doctors, accesses, subs] = await Promise.all([
      this.prisma.doctor.findMany({ where: { isActive: true, paidChatEnabled: true }, select: DOCTOR_CARD, orderBy: { lastName: 'asc' } }),
      this.prisma.paid_chat_accesses.findMany({ where: { userId, status: 'ACTIVE', expiresAt: { gt: now } } }),
      this.prisma.doctor_subscriptions.findMany({ where: { userId, status: 'ACTIVE', nextPaymentDate: { gt: now } }, select: { doctorId: true } }),
    ]);
    return doctors.map((d) => {
      const access = accesses.find((a) => a.doctorId === d.id);
      const included = subs.some((s) => s.doctorId === d.id);
      return {
        ...d,
        effectiveChatPrice: this.chatPrice(d),
        chatIncludedInSubscription: included,
        hasActiveChat: included || Boolean(access),
        accessExpiresAt: access?.expiresAt ?? null,
      };
    });
  }

  async purchase(userId: string, doctorId: string) {
    const doctor = await this.prisma.doctor.findFirst({ where: { id: doctorId, isActive: true }, select: DOCTOR_CARD });
    if (!doctor || !doctor.paidChatEnabled) throw new BadRequestException('Bu shifokor bilan shaxsiy chat hozircha yopiq');
    if (await this.canChat(userId, doctorId)) return { ok: true, alreadyActive: true };
    const price = this.chatPrice(doctor);
    const expiresAt = new Date(Date.now() + ACCESS_DAYS * 24 * 3600 * 1000);
    await this.prisma.$transaction(async (tx) => {
      const access = await tx.paid_chat_accesses.create({ data: { doctorId, userId, price, status: 'ACTIVE', expiresAt } });
      if (price > 0) {
        await this.wallet.move(tx, userId, -price, 'PAYMENT', { description: `Shaxsiy chat: Dr. ${doctor.lastName} ${doctor.firstName}`, idempotencyKey: `chat:${access.id}` });
      }
    });
    return { ok: true, expiresAt };
  }

  private shapeThread(c: any, viewer: 'USER' | 'DOCTOR') {
    const { consultation_messages, doctors, users, ...rest } = c;
    const messages = (consultation_messages || []).map(shapeMessage);
    const unread = messages.filter((m: any) => m.sender !== viewer && !m.readAt).length;
    return { ...rest, doctor: doctors, user: users, messages, unread };
  }

  private threadInclude(viewer: 'USER' | 'DOCTOR') {
    return {
      consultation_messages: { orderBy: { createdAt: 'asc' as const }, take: 300 },
      ...(viewer === 'USER'
        ? { doctors: { select: { id: true, firstName: true, lastName: true, photo: true, specialty: { select: { nameUz: true, nameRu: true } } } } }
        : { users: { select: { id: true, firstName: true, lastName: true, phone: true, birthDate: true, gender: true } } }),
    };
  }

  async userThreads(userId: string) {
    const list = await this.prisma.consultations.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 50, include: this.threadInclude('USER') });
    const ids = list.map((c) => c.id);
    if (ids.length) {
      await this.prisma.consultation_messages.updateMany({ where: { consultationId: { in: ids }, sender: 'DOCTOR', readAt: null }, data: { readAt: new Date() } });
    }
    return list.map((c) => this.shapeThread(c, 'USER'));
  }

  async userCreate(userId: string, dto: { doctorId: string; subject?: string; message: string }) {
    if (!(await this.canChat(userId, dto.doctorId))) throw new ForbiddenException('Avval shifokor bilan chatga obuna bo‘ling');
    const text = cleanText(dto.message);
    const existing = await this.prisma.consultations.findFirst({ where: { userId, doctorId: dto.doctorId, status: { not: 'CLOSED' } }, orderBy: { updatedAt: 'desc' } });
    if (existing) {
      await this.addMessage(existing.id, 'USER', text);
      return existing;
    }
    return this.prisma.consultations.create({
      data: {
        userId,
        doctorId: dto.doctorId,
        subject: String(dto.subject || 'Shaxsiy chat').trim().slice(0, 200) || 'Shaxsiy chat',
        status: 'OPEN',
        consultation_messages: { create: { sender: 'USER', message: text } },
      },
    });
  }

  private async ownThread(where: { id: string; userId?: string; doctorId?: string }) {
    const c = await this.prisma.consultations.findFirst({ where });
    if (!c) throw new NotFoundException('Chat topilmadi');
    return c;
  }

  private async addMessage(consultationId: string, sender: 'USER' | 'DOCTOR', message: string, media?: Awaited<ReturnType<MediaService['save']>>) {
    const [msg] = await this.prisma.$transaction([
      this.prisma.consultation_messages.create({
        data: {
          consultationId,
          sender,
          message,
          ...(media ? { mediaType: media.mediaType, mediaPath: media.relPath, mimeType: media.mimeType, originalName: media.originalName, mediaSize: media.size } : {}),
        },
      }),
      this.prisma.consultations.update({ where: { id: consultationId }, data: { status: 'OPEN' } }),
    ]);
    return shapeMessage(msg);
  }

  async userReply(userId: string, consultationId: string, message: string) {
    const c = await this.ownThread({ id: consultationId, userId });
    if (!(await this.canChat(userId, c.doctorId))) throw new ForbiddenException('Chat muddati tugagan. Davom etish uchun qayta obuna bo‘ling');
    return this.addMessage(c.id, 'USER', cleanText(message));
  }

  async userMedia(userId: string, consultationId: string, file?: UploadedFileLike) {
    const c = await this.ownThread({ id: consultationId, userId });
    if (!(await this.canChat(userId, c.doctorId))) throw new ForbiddenException('Chat muddati tugagan. Davom etish uchun qayta obuna bo‘ling');
    const saved = await this.media.save(file, 'chat', 'image-audio');
    return this.addMessage(c.id, 'USER', saved.mediaType === 'AUDIO' ? 'Ovozli xabar' : 'Rasm', saved);
  }

  // ─── Shifokor ────────────────────────────────────────

  async doctorThreads(doctorId: string) {
    const list = await this.prisma.consultations.findMany({ where: { doctorId }, orderBy: { updatedAt: 'desc' }, take: 100, include: this.threadInclude('DOCTOR') });
    const ids = list.map((c) => c.id);
    if (ids.length) {
      await this.prisma.consultation_messages.updateMany({ where: { consultationId: { in: ids }, sender: 'USER', readAt: null }, data: { readAt: new Date() } });
    }
    return list.map((c) => this.shapeThread(c, 'DOCTOR'));
  }

  async doctorReply(doctorId: string, consultationId: string, message: string) {
    const c = await this.ownThread({ id: consultationId, doctorId });
    return this.addMessage(c.id, 'DOCTOR', cleanText(message));
  }

  async doctorMedia(doctorId: string, consultationId: string, file?: UploadedFileLike) {
    const c = await this.ownThread({ id: consultationId, doctorId });
    const saved = await this.media.save(file, 'chat', 'image-audio');
    return this.addMessage(c.id, 'DOCTOR', saved.mediaType === 'AUDIO' ? 'Ovozli xabar' : 'Rasm', saved);
  }

  /**
   * Chat faylini faqat shu chat ishtirokchisi ochadi: havola imzosini API o'zi, ishtirokchiga
   * chat ro'yxatini qaytarayotganda beradi (mediaUrl). Imzo xato yoki muddati o'tgan — 404.
   */
  async mediaFile(messageId: string, exp: unknown, sig: unknown) {
    if (!verifyResource(`chat-msg/${messageId}`, exp, sig)) throw new NotFoundException('Fayl topilmadi');
    const msg = await this.prisma.consultation_messages.findUnique({ where: { id: messageId } });
    if (!msg?.mediaPath) throw new NotFoundException('Fayl topilmadi');
    const abs = this.media.resolve(msg.mediaPath);
    return { abs, mime: msg.mimeType || this.media.mimeOf(abs) };
  }

  async applyPaidChat(doctorId: string) {
    const d = await this.prisma.doctor.findUniqueOrThrow({ where: { id: doctorId } });
    if (d.paidChatApplicationStatus === 'APPROVED' && d.paidChatEnabled) return { status: 'APPROVED' };
    await this.prisma.doctor.update({ where: { id: doctorId }, data: { paidChatApplicationStatus: 'PENDING', paidChatRequestedAt: new Date() } });
    return { status: 'PENDING', message: 'Ariza yuborildi. Founder tasdiqlagach chat ochiladi' };
  }

  async applyPersonalSubscription(doctorId: string) {
    const d = await this.prisma.doctor.findUniqueOrThrow({ where: { id: doctorId } });
    if (d.personalSubscriptionApplicationStatus === 'APPROVED' && d.personalSubscriptionEnabled) return { status: 'APPROVED' };
    await this.prisma.doctor.update({ where: { id: doctorId }, data: { personalSubscriptionApplicationStatus: 'PENDING', personalSubscriptionRequestedAt: new Date() } });
    return { status: 'PENDING', message: 'Ariza yuborildi. Founder tasdiqlagach obuna ochiladi' };
  }

  // ─── Shifokorga savollar ──────────────────────────────

  async doctorQuestions(doctorId: string) {
    const list = await this.prisma.doctor_questions.findMany({
      where: { doctorId },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        doctor_question_messages: { orderBy: { createdAt: 'asc' }, take: 200 },
        users: { select: { id: true, firstName: true, lastName: true, phone: true } },
      },
    });
    return list.map(({ doctor_question_messages, users, ...q }) => ({ ...q, user: users, messages: doctor_question_messages }));
  }

  async replyQuestion(doctorId: string, questionId: string, message: string) {
    const q = await this.prisma.doctor_questions.findFirst({ where: { id: questionId, doctorId } });
    if (!q) throw new NotFoundException('Savol topilmadi');
    const [msg] = await this.prisma.$transaction([
      this.prisma.doctor_question_messages.create({ data: { questionId, sender: 'DOCTOR', message: cleanText(message) } }),
      this.prisma.doctor_questions.update({ where: { id: questionId }, data: { status: 'ANSWERED' } }),
    ]);
    return msg;
  }
}
