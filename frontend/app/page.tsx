import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Crown,
  HeartPulse,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Users,
} from "lucide-react";
import AdminPage from "./admin/page";
import DoctorPage from "./doctor/page";
import NursePage from "./nurse/page";

const DOMAIN_MAP = {
  landing: "bees.uz",
  admin: "admin.bees.uz",
  owner: "sir.bees.uz",
  doctor: "my.bees.uz",
  nurse: "ham.bees.uz",
} as const;

const TELEGRAM_BOT_URL = "https://t.me/BeesUz_bot";

function detectPortal(hostname: string) {
  const host = hostname.toLowerCase().split(":")[0];

  if (host === "admin.bees.uz" || host.startsWith("ad.")) return "admin";
  if (host.startsWith("sir.")) return "owner";
  if (host === "my.bees.uz" || host.startsWith("mis.")) return "doctor";
  if (host.startsWith("ham.")) return "nurse";
  if (host === "bees.uz" || host === "www.bees.uz") return "landing";

  return "landing";
}

const services = [
  {
    title: "Shifokorlar uchun pullik obuna",
    text: "Premium profil, bemorlar bilan oson aloqa, onlayn qabul va statistikani boshqarish.",
    icon: Crown,
  },
  {
    title: "Bolalar uchun sug'urta",
    text: "Klinikalar tomonidan sozlanadigan paketlar va Click orqali to'lov imkoniyati.",
    icon: ShieldCheck,
  },
  {
    title: "Mobil ilova yaqinida",
    text: "Navbatlar, tashxislar, eslatmalar va tibbiy tarix bir joyda jamlanadi.",
    icon: Smartphone,
  },
  {
    title: "Klinikalar uchun zamonaviy CRM",
    text: "Bemorlar bazasi, qabul jadvali, to'lovlar va xodimlar uchun panellar.",
    icon: Building2,
  },
];

const steps = [
  ["Ro'yxatdan o'ting", "Hisob yarating va profil ma'lumotlarini to'ldiring."],
  ["Xizmatni tanlang", "Obuna, sug'urta yoki CRM yechimlaridan birini tanlang."],
  ["To'lov qiling", "Click yoki klinikada to'lash usulidan foydalaning."],
  ["Foydalaning", "Bees platformasi ish jarayonlaringizni yengillashtiradi."],
];

export default function HomePage() {
  const requestHeaders = headers();
  const host =
    requestHeaders.get("x-forwarded-host") ||
    requestHeaders.get("host") ||
    "";
  const portal = detectPortal(host);

  if (portal === "admin") {
    return <AdminPage loginMode="founder" domainHint={DOMAIN_MAP.admin} />;
  }

  if (portal === "owner") {
    return <AdminPage loginMode="owner" domainHint={DOMAIN_MAP.owner} />;
  }

  if (portal === "doctor") {
    return <DoctorPage domainHint={DOMAIN_MAP.doctor} />;
  }

  if (portal === "nurse") {
    return <NursePage domainHint={DOMAIN_MAP.nurse} />;
  }

  return (
    <main className="min-h-screen bg-white font-sans text-ink-950">
      <section className="mx-auto max-w-[1440px] px-4 pb-10 pt-4 sm:px-8">
        <div className="relative overflow-hidden rounded-[42px] bg-ink-gradient text-white shadow-premium-lg">
          {/* Subtle radial glow + noise-free gradient wash for depth */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(1200px_500px_at_15%_-10%,rgba(245,184,0,0.16),transparent_60%)]" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_400px_at_100%_0%,rgba(255,255,255,0.06),transparent_55%)]" />

          <header className="relative z-10 flex items-center justify-between gap-4 px-6 py-6 lg:px-16">
            <div className="flex h-[58px] w-[132px] items-center overflow-hidden rounded-2xl bg-white shadow-premium">
              <Image src="/logo.jpg" alt="Bees Medical" width={220} height={100} className="scale-[1.35] object-contain" />
            </div>

            <nav className="hidden items-center gap-9 text-sm font-semibold text-white/75 lg:flex">
              <a href="#services" className="transition hover:text-primary-300">Xizmatlar</a>
              <a href="#stats" className="transition hover:text-primary-300">Afzalliklar</a>
              <a href="#steps" className="transition hover:text-primary-300">Qanday ishlaydi</a>
              <a href="#about" className="transition hover:text-primary-300">Biz haqimizda</a>
              <a href="#contact" className="transition hover:text-primary-300">Kontakt</a>
            </nav>

            <Link
              href="/user"
              className="group relative overflow-hidden rounded-2xl bg-gold-gradient px-6 py-3 text-sm font-bold text-ink-950 shadow-glow transition hover:-translate-y-0.5 hover:shadow-glow-lg"
            >
              <span className="relative z-10">Kirish / Ro'yxatdan o'tish</span>
              <span className="absolute inset-0 -translate-x-full bg-sheen bg-[length:200%_100%] transition-transform duration-700 group-hover:translate-x-full" />
            </Link>
          </header>

          <div className="relative z-10 grid gap-8 px-6 pb-10 pt-4 lg:grid-cols-[1fr_0.95fr] lg:px-16 lg:pb-16 lg:pt-14">
            <div className="flex flex-col justify-center">
              <span className="animate-fade-up w-fit rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-primary-300">
                Bees Medical ekotizimi
              </span>
              <h1 className="animate-fade-up animation-delay-100 mt-5 max-w-2xl text-balance text-5xl font-black leading-[1.04] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
                Sog'liqni boshqarish endi <span className="gradient-gold-text">yanada oson</span>
              </h1>
              <p className="animate-fade-up animation-delay-200 mt-6 max-w-xl text-lg leading-8 text-white/65">
                Shifokorlar uchun obuna, bolalar sug'urtasi, zamonaviy CRM va mobil ilova, barchasi Bees Medical ekotizimida.
              </p>
              <div className="animate-fade-up animation-delay-300 mt-9 flex flex-wrap gap-4">
                <a
                  href="#services"
                  className="group inline-flex items-center gap-2 rounded-2xl bg-gold-gradient px-7 py-4 text-sm font-bold text-ink-950 shadow-glow transition hover:-translate-y-0.5 hover:shadow-glow-lg"
                >
                  Xizmatlar bilan tanishish
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
                <a href="#about" className="rounded-2xl border border-white/20 px-7 py-4 text-sm font-bold text-white transition hover:border-primary-300 hover:text-primary-300">
                  Ilovamiz haqida
                </a>
              </div>
              <div className="animate-fade-up animation-delay-500 mt-10 flex items-center gap-4 text-sm text-white/50">
                <div className="flex -space-x-2">
                  {[0, 1, 2, 3].map((item) => (
                    <span key={item} className="h-10 w-10 rounded-full border-2 border-ink-900 bg-gold-gradient" />
                  ))}
                </div>
                <span>5 000+ dan ortiq foydalanuvchi bizga ishonadi</span>
              </div>
            </div>

            <div className="relative min-h-[520px]">
              <div className="animate-pulse-soft absolute left-6 top-16 h-72 w-72 rounded-full bg-primary-400/90 blur-[2px]" />
              <img
                src="https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=760&q=85"
                alt="Bees Medical shifokori"
                className="animate-fade-up animation-delay-200 absolute bottom-0 left-0 z-10 h-[520px] w-full object-contain object-bottom"
              />
              <HeroNote className="right-2 top-8" icon={<Crown className="h-5 w-5" />} title="Shifokorlar uchun pullik obuna" text="Ko'proq imkoniyatlar, ko'proq bemorlar." />
              <HeroNote className="right-0 top-[190px]" icon={<ShieldCheck className="h-5 w-5" />} title="Bolalar uchun sug'urta" text="Farzandingiz kelajagini biz bilan himoya qiling." />
              <HeroNote className="right-4 top-[350px]" icon={<Smartphone className="h-5 w-5" />} title="Mobil ilova yaqinida" text="Sog'lig'ingiz doim qo'lingizda bo'ladi." />
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="relative mx-auto max-w-[1320px] px-5 py-12 sm:px-8">
        <SectionTitle title="Bizning" accent="xizmatlarimiz" subtitle="Siz va yaqinlaringiz uchun eng yaxshi yechimlar" />
        <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {services.map((service) => (
            <ServiceCard key={service.title} {...service} />
          ))}
        </div>
      </section>

      <section id="stats" className="mx-auto max-w-[1320px] px-5 py-8 sm:px-8">
        <div className="animate-fade-up grid gap-6 rounded-[28px] bg-gold-gradient px-8 py-10 text-center text-ink-950 shadow-glow-lg sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={<Users className="h-7 w-7" />} value="5 000+" label="Foydalanuvchilar" />
          <Stat icon={<Building2 className="h-7 w-7" />} value="200+" label="Hamkor klinikalar" />
          <Stat icon={<ShieldCheck className="h-7 w-7" />} value="100 000+" label="Sug'urtalangan bolalar" />
          <Stat icon={<CalendarCheck className="h-7 w-7" />} value="50 000+" label="Onlayn qabul" />
        </div>
      </section>

      <section id="steps" className="mx-auto max-w-[1320px] px-5 py-16 sm:px-8">
        <SectionTitle title="Qanday" accent="ishlaydi?" subtitle="Oddiy 4 qadamda biz bilan boshlang" />
        <div className="mt-12 grid gap-6 lg:grid-cols-4">
          {steps.map(([title, text], index) => (
            <div key={title} className="surface-premium relative p-6 text-center transition-all duration-300 hover:-translate-y-1 hover:shadow-premium-lg">
              <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-gold-gradient text-lg font-black text-ink-950 shadow-glow">
                {index + 1}
              </div>
              <h3 className="font-bold text-ink-950">{title}</h3>
              <p className="mt-3 text-sm leading-6 text-ink-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="about" className="mx-auto max-w-[1320px] px-5 py-8 sm:px-8">
        <div className="animate-fade-up relative grid overflow-hidden rounded-[34px] bg-ink-gradient text-white lg:grid-cols-[0.8fr_1fr]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_400px_at_0%_0%,rgba(245,184,0,0.12),transparent_60%)]" />
          <div className="relative min-h-[330px] p-8">
            <div className="absolute left-12 top-16 h-48 w-48 rounded-full bg-primary-400/80 blur-[2px]" />
            <div className="animate-float-soft relative z-10 mx-auto h-[360px] w-[190px] rotate-[-10deg] rounded-[34px] border-[10px] border-black bg-ink-700 p-4 shadow-2xl">
              <div className="mb-4 h-4 w-20 rounded-full bg-white/10" />
              <div className="rounded-2xl bg-gold-gradient p-4 text-ink-950">
                <p className="text-xs font-semibold">Salom, Dilshoda</p>
                <p className="mt-2 text-lg font-black">Bees app</p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {[HeartPulse, CalendarCheck, ShieldCheck, Stethoscope].map((Icon, index) => (
                  <div key={index} className="flex h-16 items-center justify-center rounded-2xl bg-white/8 text-primary-300">
                    <Icon className="h-5 w-5" />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="relative flex flex-col justify-center p-8 lg:p-14">
            <p className="font-bold text-primary-300">Yaqinda</p>
            <h2 className="mt-2 text-4xl font-black tracking-[-0.03em] lg:text-5xl">
              Mobil ilovamiz <span className="gradient-gold-text">yo'lda!</span>
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-white/60">
              Sog'lig'ingiz va tibbiy ma'lumotlaringiz endi doim qo'lingizda bo'ladi.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1320px] px-5 py-8 sm:px-8">
        <div className="animate-fade-up flex flex-col gap-5 rounded-[24px] bg-gold-gradient p-8 text-ink-950 shadow-glow-lg md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-black">Bee's Medical bilan sog'lom kelajakka qadam qo'ying</h2>
            <p className="mt-2 text-ink-800/80">Bugun boshlang va barcha imkoniyatlardan foydalaning.</p>
          </div>
          <Link href="/user" className="rounded-2xl bg-ink-950 px-8 py-4 text-center text-sm font-bold text-white shadow-premium transition hover:-translate-y-0.5 hover:bg-black">
            Ro'yxatdan o'tish
          </Link>
        </div>
      </section>

      <footer id="contact" className="mt-8 bg-ink-gradient px-5 py-10 text-white sm:px-8">
        <div className="mx-auto grid max-w-[1320px] gap-8 md:grid-cols-4">
          <div>
            <div className="flex h-[58px] w-[132px] items-center overflow-hidden rounded-2xl bg-white">
              <Image src="/logo.jpg" alt="Bees Medical" width={220} height={100} className="scale-[1.35] object-contain" />
            </div>
            <p className="mt-4 text-sm leading-7 text-white/45">Sog'liqni boshqarishning zamonaviy ekotizimi.</p>
          </div>
          <FooterGroup title="Xizmatlar" items={["Shifokorlar uchun obuna", "Bolalar uchun sug'urta", "CRM tizimi", "Mobil ilova"]} />
          <FooterGroup title="Kompaniya" items={["Biz haqimizda", "Yangiliklar", "Karyera", "Kontakt"]} />
          <div>
            <h3 className="font-bold text-white">Biz bilan bog'laning</h3>
            <div className="mt-4 space-y-3 text-sm text-white/55">
              <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-primary-300" /> +998 90 123 45 67</p>
              <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-primary-300" /> info@beesmedical.uz</p>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}

function HeroNote({ icon, title, text, className }: { icon: React.ReactNode; title: string; text: string; className: string }) {
  return (
    <div className={`animate-float-soft absolute z-20 hidden w-[260px] rounded-3xl border border-ink-100/60 bg-white/95 p-5 text-ink-950 shadow-premium-lg backdrop-blur transition hover:-translate-y-1 lg:block ${className}`}>
      <div className="flex gap-4">
        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">{icon}</div>
        <div>
          <h3 className="text-sm font-black leading-5">{title}</h3>
          <p className="mt-2 text-xs leading-5 text-ink-400">{text}</p>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ title, accent, subtitle }: { title: string; accent: string; subtitle: string }) {
  return (
    <div className="text-center">
      <h2 className="text-4xl font-black tracking-[-0.03em] text-ink-950 lg:text-5xl">
        {title} <span className="gradient-gold-text">{accent}</span>
      </h2>
      <p className="mt-4 text-ink-400">{subtitle}</p>
    </div>
  );
}

function ServiceCard({ title, text, icon: Icon }: { title: string; text: string; icon: React.ElementType }) {
  return (
    <div className="animate-fade-up group surface-premium p-8 transition-all duration-300 hover:-translate-y-2 hover:shadow-premium-lg">
      <div className="mb-10 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 transition duration-300 group-hover:-rotate-3 group-hover:scale-105 group-hover:bg-gold-gradient group-hover:text-ink-950">
        <Icon className="h-8 w-8" />
      </div>
      <h3 className="text-xl font-black leading-7 text-ink-950">{title}</h3>
      <p className="mt-4 text-sm leading-7 text-ink-400">{text}</p>
      <div className="mt-8 inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary-400 text-ink-950 transition duration-300 group-hover:bg-ink-950 group-hover:text-primary-300">
        <ArrowRight className="h-5 w-5" />
      </div>
    </div>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div>
      <div className="mx-auto mb-4 flex justify-center">{icon}</div>
      <div className="text-4xl font-black">{value}</div>
      <div className="mt-2 text-sm font-semibold text-ink-900/70">{label}</div>
    </div>
  );
}

function FooterGroup({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="font-bold text-white">{title}</h3>
      <div className="mt-4 space-y-2 text-sm text-white/50">
        {items.map((item) => <p key={item}>{item}</p>)}
      </div>
    </div>
  );
}
