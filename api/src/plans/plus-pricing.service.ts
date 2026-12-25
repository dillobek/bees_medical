import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

/** Bee's Plus obunasi sotiladigan muddatlar (oy). */
export const PLUS_TERMS = [1, 3, 6, 12] as const;
export type PlusTerm = (typeof PLUS_TERMS)[number];

/** Bitta muddat narxi: `price` — bir kishi uchun butun muddatga (so'm). */
export interface PlusTier {
  months: PlusTerm;
  price: number;
  active: boolean;
}

export const PLUS_TIERS_KEY = 'plus.tiers';
const MIN_PRICE = 1000;
const MAX_PRICE = 100_000_000;

/**
 * Bee's Plus muddat narxlari (1, 3, 6, 12 oy) — plus.bees.uz panelida belgilanadi.
 * app_settings jadvalida JSON sifatida saqlanadi (migratsiya kerak emas).
 * Hali saqlanmagan bo'lsa: faqat 1 oylik faol, narxi — faol paketning oylik narxi
 * (shunda yangilanishdan keyin ilovadagi narx o'zgarmaydi).
 */
@Injectable()
export class PlusPricingService {
  constructor(private readonly prisma: PrismaService) {}

  /** Ilovalarda ko'rsatiladigan asosiy (eng arzon faol) paket: klinika va kishi soni chegaralari shu yerdan. */
  currentPlan() {
    return this.prisma.clinic_insurance_plans.findFirst({
      where: { isActive: true, clinics: { isActive: true } },
      orderBy: [{ pricePerPerson: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** Hamma 4 muddat (faol va nofaol), oyma-oy tartibda. */
  async tiers(): Promise<PlusTier[]> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: PLUS_TIERS_KEY } });
    const saved = row ? parseTiers(row.value) : null;
    if (saved) return saved;
    const monthly = (await this.currentPlan())?.pricePerPerson ?? 0;
    return PLUS_TERMS.map((months) => ({ months, price: monthly * months, active: months === 1 && monthly > 0 }));
  }

  /** Faqat sotuvdagi muddatlar. */
  async activeTiers() {
    return (await this.tiers()).filter((t) => t.active && t.price > 0);
  }

  /** Ariza uchun muddat narxi; muddat sotuvda bo'lmasa — xato. */
  async tierFor(months: number): Promise<PlusTier> {
    const tier = (await this.activeTiers()).find((t) => t.months === months);
    if (!tier) throw new BadRequestException('Bu muddat hozir sotuvda emas. Boshqa muddatni tanlang');
    return tier;
  }

  async saveTiers(input: unknown): Promise<PlusTier[]> {
    const tiers = validateTiers(input);
    await this.prisma.appSetting.upsert({
      where: { key: PLUS_TIERS_KEY },
      create: { key: PLUS_TIERS_KEY, value: JSON.stringify(tiers) },
      update: { value: JSON.stringify(tiers) },
    });
    // Eski ilova versiyalari va hisobotlar paketning oylik narxini o'qiydi — u ham yangilanadi.
    const plan = await this.currentPlan();
    const monthly = perMonth(tiers.filter((t) => t.active));
    if (plan && monthly && plan.pricePerPerson !== monthly) {
      await this.prisma.clinic_insurance_plans.update({ where: { id: plan.id }, data: { pricePerPerson: monthly } });
    }
    return tiers;
  }
}

/** Eng qisqa faol muddatning oylik narxi (eski mijozlar uchun "oyiga" narx). */
export function perMonth(active: PlusTier[]): number | null {
  const shortest = [...active].sort((a, b) => a.months - b.months)[0];
  return shortest ? Math.round(shortest.price / shortest.months) : null;
}

function parseTiers(raw: string): PlusTier[] | null {
  try {
    return validateTiers(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** 4 ta muddat ham bo'lishi, narx butun son va kamida bittasi faol bo'lishi shart. */
export function validateTiers(input: unknown): PlusTier[] {
  const list = Array.isArray(input) ? input : (input as any)?.tiers;
  if (!Array.isArray(list)) throw new BadRequestException('Narxlar ro‘yxati kerak');
  const byMonths = new Map<number, PlusTier>();
  for (const item of list) {
    const months = Number(item?.months);
    if (!(PLUS_TERMS as readonly number[]).includes(months)) throw new BadRequestException('Muddat faqat 1, 3, 6 yoki 12 oy bo‘lishi mumkin');
    if (byMonths.has(months)) throw new BadRequestException(`${months} oylik narx ikki marta kiritilgan`);
    const price = Number(item?.price);
    const active = Boolean(item?.active);
    if (!Number.isInteger(price) || price < 0 || price > MAX_PRICE) throw new BadRequestException(`${months} oylik narx noto‘g‘ri`);
    if (active && price < MIN_PRICE) throw new BadRequestException(`${months} oylik narx kamida 1 000 so‘m bo‘lishi kerak`);
    byMonths.set(months, { months: months as PlusTerm, price, active });
  }
  const tiers = PLUS_TERMS.map((m) => byMonths.get(m) ?? { months: m, price: 0, active: false });
  if (!tiers.some((t) => t.active)) throw new BadRequestException('Kamida bitta muddat sotuvda bo‘lishi kerak');
  return tiers;
}
