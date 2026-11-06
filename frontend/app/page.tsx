import Image from "next/image";
import { Jost } from "next/font/google";
import s from "./landing.module.css";

// Logodagi geometrik shriftga yaqin bitta oila — sarlavhalar ham, matn ham.
const jost = Jost({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jost",
  display: "swap",
});

const BOT_URL = "https://t.me/BeesUz_bot";
const WEBAPP_URL = "https://web.bees.uz/user";
const DOCTOR_URL = "https://my.bees.uz";
const CLINIC_URL = "https://sir.bees.uz";

const steps = [
  ["Hududni tanlang", "Viloyat yoki shahar bo'yicha yaqin klinikalar chiqadi."],
  ["Klinikani tanlang", "Har bir klinikadagi mutaxassisliklar ro'yxati bilan."],
  ["Shifokorni tanlang", "Ism, mutaxassislik va qabul narxi oldindan ko'rinadi."],
  ["Kun va vaqtni belgilang", "Faqat bo'sh vaqtlar ko'rsatiladi. Navbat shu zahoti olinadi."],
] as const;

const audiences = [
  {
    id: "bemorlar",
    name: "Bemorlar uchun",
    text: "Navbat, tashxis va retseptlar Telegram ichida, bitta joyda saqlanadi.",
    cta: { label: "Mini ilovani ochish", href: WEBAPP_URL },
    features: [
      ["Navbat olish va bekor qilish", "Kutilayotgan navbatni bitta tugma bilan bekor qilasiz."],
      ["Tashxis va retseptlar tarixi", "Shifokor yozgan har bir tashxis saqlanib qoladi."],
      ["Farzandlar profili", "Bolalar uchun alohida profil va navbatlar."],
      ["Shifokorga savol", "Qabulga bormasdan onlayn maslahat olish."],
    ],
  },
  {
    id: "shifokorlar",
    name: "Shifokorlar uchun",
    text: "Qabul jadvali, bemorlar va retseptlar uchun shaxsiy kabinet.",
    cta: { label: "Shifokor kabinetiga kirish", href: DOCTOR_URL },
    features: [
      ["Ish jadvali va dam olish kunlari", "Bemorlar faqat bo'sh vaqtingizga yozila oladi."],
      ["Navbatlarni boshqarish", "Qabul qilish, yakunlash va bemorni qo'lda qo'shish."],
      ["Tashxis va retsept yozish", "Bemorga darhol uning ilovasida ko'rinadi."],
      ["Pullik konsultatsiya va obuna", "Onlayn maslahatlar orqali qo'shimcha daromad."],
    ],
  },
  {
    id: "klinikalar",
    name: "Klinikalar uchun",
    text: "Shifokorlar, xodimlar va navbatlar uchun CRM. Bemorlar sizni botda topadi.",
    cta: { label: "Klinika kabinetiga kirish", href: CLINIC_URL },
    features: [
      ["Shifokorlar va xodimlar", "Har bir xodimga o'z paneli va huquqlari."],
      ["Navbatlar va bemorlar bazasi", "Bot, sayt va qabulxonadan kelgan navbatlar bir joyda."],
      ["Laboratoriya va hamshiralar", "Tahlillar va uyga chaqiruvlar uchun alohida bo'lim."],
      ["Sug'urta paketlari", "Bolalar uchun o'z paketlaringizni sotuvga chiqaring."],
    ],
  },
] as const;

export default function HomePage() {
  return (
    <main className={`${jost.variable} ${s.page}`}>
      <div className={s.wrap}>
        <header className={s.header}>
          <a href="/" aria-label="Bee's Medical bosh sahifa">
            <Image src="/bees-medical-logo.png" alt="Bee's Medical" width={514} height={310} className={s.logo} priority />
          </a>
          <nav className={s.nav} aria-label="Bo'limlar">
            <a href="#bemorlar">Bemorlarga</a>
            <a href="#shifokorlar">Shifokorlarga</a>
            <a href="#klinikalar">Klinikalarga</a>
          </nav>
          <a href={BOT_URL} className={`${s.btn} ${s.btnDark} ${s.btnSmall}`}>
            Botni ochish
          </a>
        </header>

        <section className={s.hero}>
          <div>
            <h1 className={s.heroTitle}>Shifokorga navbat Telegram&apos;ning o&apos;zida</h1>
            <p className={s.heroLead}>
              Hudud, klinika, shifokor va bo&apos;sh vaqtni tanlang. Navbat bir daqiqada tayyor, ilova yuklab olish shart emas.
            </p>
            <div className={s.heroActions}>
              <a href={BOT_URL} className={`${s.btn} ${s.btnHoney}`}>
                @BeesUz_bot ni ochish
              </a>
              <a href={WEBAPP_URL} className={`${s.btn} ${s.btnGhost}`}>
                Mini ilovani ochish
              </a>
            </div>
            <p className={s.heroNote}>Bepul. Ro&apos;yxatdan o&apos;tish uchun faqat telefon raqamingiz kerak.</p>
          </div>

          <div className={s.stage}>
            <span className={s.petalHoney} aria-hidden="true" />
            <span className={s.petalDark} aria-hidden="true" />
            <ChatMock />
          </div>
        </section>
      </div>

      <section className={s.section} aria-labelledby="steps-title">
        <div className={s.wrap}>
          <h2 id="steps-title" className={s.sectionTitle}>Navbat to&apos;rt qadamda olinadi</h2>
          <p className={s.sectionLead}>Botda ham, Mini ilovada ham jarayon bir xil. Tasdiqlangan navbat &laquo;Navbatlarim&raquo; bo&apos;limida turadi.</p>
          <ol className={s.steps}>
            {steps.map(([title, text]) => (
              <li key={title} className={s.stepItem}>
                <h3 className={s.stepTitle}>{title}</h3>
                <p className={s.stepText}>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={s.section} aria-labelledby="who-title">
        <div className={s.wrap}>
          <h2 id="who-title" className={s.sectionTitle}>Bitta platforma, uch xil kabinet</h2>
          <div className={s.audiences}>
            {audiences.map((a) => (
              <article key={a.id} id={a.id} className={s.audience}>
                <div>
                  <h3 className={s.audienceName}>{a.name}</h3>
                  <p className={s.audienceText}>{a.text}</p>
                  <a href={a.cta.href} className={`${s.btn} ${s.btnDark} ${s.btnSmall}`}>
                    {a.cta.label}
                  </a>
                </div>
                <ul className={s.features}>
                  {a.features.map(([title, text]) => (
                    <li key={title} className={s.feature}>
                      <span className={s.featureTitle}>{title}</span>
                      <span className={s.featureText}>{text}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={s.wrap} aria-labelledby="insurance-title">
        <div className={s.insurance}>
          <div>
            <h2 id="insurance-title" className={s.sectionTitle}>Bolalar uchun tibbiy sug&apos;urta</h2>
            <p className={s.sectionLead}>
              Klinikalar o&apos;z sug&apos;urta paketlarini Bee&apos;s Medical orqali taklif qiladi. Paketni Mini ilovada tanlab, Click orqali to&apos;laysiz.
            </p>
            <div className={s.heroActions}>
              <a href={WEBAPP_URL} className={`${s.btn} ${s.btnDark}`}>
                Paketlarni ko&apos;rish
              </a>
            </div>
          </div>
          <div className={s.insuranceArt} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      </section>

      <section className={`${s.wrap} ${s.section}`} aria-labelledby="final-title">
        <div className={s.final}>
          <h2 id="final-title" className={s.finalTitle}>Keyingi navbatingizni hozir oling</h2>
          <div className={s.heroActions} style={{ marginTop: 0 }}>
            <a href={BOT_URL} className={`${s.btn} ${s.btnHoney}`}>
              Botni ochish
            </a>
            <a href={WEBAPP_URL} className={`${s.btn} ${s.btnGhost}`}>
              Mini ilovani ochish
            </a>
          </div>
        </div>
      </section>

      <div className={s.wrap}>
        <footer className={s.footer} style={{ marginTop: 0 }}>
          <Image src="/bees-medical-logo.png" alt="Bee's Medical" width={514} height={310} className={s.logo} />
          <nav className={s.footerLinks} aria-label="Havolalar">
            <a href={BOT_URL}>Telegram bot</a>
            <a href={DOCTOR_URL}>Shifokor kabineti</a>
            <a href={WEBAPP_URL}>Mini ilova</a>
            <a href={CLINIC_URL}>Klinika kabineti</a>
          </nav>
          <p className={s.copy}>© {new Date().getFullYear()} Bee&apos;s Medical</p>
        </footer>
      </div>
    </main>
  );
}

/** Botdagi haqiqiy oqim: vaqt tanlash -> tasdiqlash -> navbat olindi. */
function ChatMock() {
  return (
    <div
      className={s.phone}
      role="img"
      aria-label="Telegram botda navbat olish: bo'sh vaqt tanlanadi, ma'lumotlar tasdiqlanadi va navbat olinadi"
    >
      <div className={s.screen} aria-hidden="true">
        <div className={s.chatTop}>
          <span className={s.chatAvatar}>B</span>
          <div>
            <div className={s.chatName}>Bee&apos;s Medical</div>
            <div className={s.chatStatus}>bot</div>
          </div>
        </div>
        <div className={s.chatBody}>
          <div className={`${s.msg} ${s.step} ${s.s1}`}>
            🕐 Vaqtni tanlang:
            <div className={s.slots}>
              <span className={s.slot}>09:00</span>
              <span className={s.slot}>09:30</span>
              <span className={`${s.slot} ${s.slotPicked}`}>10:00</span>
              <span className={s.slot}>11:30</span>
              <span className={s.slot}>14:00</span>
              <span className={s.slot}>15:30</span>
            </div>
          </div>
          <div className={`${s.msg} ${s.msgUser} ${s.step} ${s.s2}`}>🕐 10:00</div>
          <div className={`${s.msg} ${s.step} ${s.s3}`}>
            <div className={s.msgStrong}>✅ Tasdiqlang:</div>
            <div className={s.confirmRow}><span>Shifokor</span><span>Pediatr</span></div>
            <div className={s.confirmRow}><span>Sana</span><span>12-noyabr</span></div>
            <div className={s.confirmRow}><span>Vaqt</span><span>10:00 — 10:30</span></div>
          </div>
          <div className={`${s.msg} ${s.msgUser} ${s.step} ${s.s4}`}>✅ Ha</div>
          <div className={`${s.msg} ${s.done} ${s.step} ${s.s5}`}>🎉 Navbat muvaffaqiyatli olindi!</div>
        </div>
      </div>
    </div>
  );
}
