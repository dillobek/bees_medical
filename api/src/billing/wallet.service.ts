import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BeCoinTransactionType, Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

type Tx = Prisma.TransactionClient;

/**
 * BeCoin hamyoni — mavjud becoin_wallets / becoin_transactions jadvallari ustida.
 * 1 BeCoin = 1 so'm. Har bir o'zgarish tranzaksiya sifatida yoziladi.
 */
@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureWallet(tx: Tx, userId: string) {
    return tx.becoin_wallets.upsert({
      where: { userId },
      create: { userId, balance: 0, earned: 0, spent: 0 },
      update: {},
    });
  }

  /**
   * Balansni o'zgartiradi. Manfiy summa — yechish (balans yetmasa xato).
   * Shart UPDATE ichida tekshiriladi, shuning uchun parallel so'rovlarda ham minusga tushmaydi.
   */
  async move(tx: Tx, userId: string, amount: number, type: BeCoinTransactionType, extra: { appointmentId?: string; description?: string; idempotencyKey?: string; createdBy?: string } = {}) {
    if (!Number.isSafeInteger(amount) || amount === 0) throw new BadRequestException('Summa noto‘g‘ri');
    if (extra.idempotencyKey) {
      const done = await tx.becoin_transactions.findUnique({ where: { idempotencyKey: extra.idempotencyKey } });
      if (done) return done.balanceAfter;
    }
    const wallet = await this.ensureWallet(tx, userId);
    if (amount < 0) {
      const res = await tx.becoin_wallets.updateMany({
        where: { id: wallet.id, balance: { gte: -amount } },
        data: { balance: { increment: amount }, spent: { increment: -amount } },
      });
      if (res.count === 0) throw new BadRequestException('BeCoin balansi yetarli emas');
    } else {
      await tx.becoin_wallets.update({
        where: { id: wallet.id },
        data: { balance: { increment: amount }, ...(type === 'REFUND' || type === 'REVERSAL' ? {} : { earned: { increment: amount } }) },
      });
    }
    const fresh = await tx.becoin_wallets.findUniqueOrThrow({ where: { id: wallet.id } });
    await tx.becoin_transactions.create({
      data: {
        walletId: wallet.id,
        type,
        amount,
        balanceAfter: fresh.balance,
        appointmentId: extra.appointmentId,
        description: extra.description,
        idempotencyKey: extra.idempotencyKey,
        createdBy: extra.createdBy,
      },
    });
    return fresh.balance;
  }

  async summary(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');
    const wallet = await this.prisma.becoin_wallets.findUnique({ where: { userId } });
    const transactions = wallet
      ? await this.prisma.becoin_transactions.findMany({ where: { walletId: wallet.id }, orderBy: { createdAt: 'desc' }, take: 50 })
      : [];
    return {
      balance: wallet?.balance ?? 0,
      earned: wallet?.earned ?? 0,
      spent: wallet?.spent ?? 0,
      transactions,
    };
  }
}
