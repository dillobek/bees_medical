"use client";

// Bosh admin uchun shifokorni qo'shish / to'liq tahrirlash formasi (o'ng tomondan chiqadi).

import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Banknote, BriefcaseMedical, Camera, Eye, EyeOff, Link2, MessageCircle, Search, ShieldCheck, Trash2, UserRound } from "lucide-react";
import toast from "react-hot-toast";
import { createDoctor, searchTelegramDoctorCandidates, updateDoctor } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";
import { Button, Drawer, Field, FormSection, Toggle, fieldClass, textareaClass } from "../../../components/panel/kit";

type Option = { id: string; nameUz: string };

const blank = {
  firstName: "", lastName: "", phone: "+998", username: "", password: "",
  clinicId: "", specialtyId: "", room: "", workLocation: "",
  experienceYears: "0", avgServiceMin: "30",
  firstVisitPrice: "", followUpPrice: "", familyDiscountPercent: "10", revenueSharePercent: "0",
  paidChatPrice: "0", subscriptionPrice: "0",
  biouz: "", bioru: "", isActive: true, telegramUserId: "",
};
type Form = typeof blank;

const num = (v: unknown, d = "0") => (v === null || v === undefined || v === "" ? d : String(v));

export default function FounderDoctorForm({ open, doctor, clinics, specialties, onClose, onSaved }: {
  open: boolean;
  doctor: any | null;
  clinics: Option[];
  specialties: Option[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<Form>(blank);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tgQuery, setTgQuery] = useState("");
  const [tgResults, setTgResults] = useState<any[]>([]);
  const [tgPicked, setTgPicked] = useState<any>(null);
  const [tgLoading, setTgLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setPhotoFile(null); setRemovePhoto(false); setShowPassword(false); setTgQuery(""); setTgResults([]); setTgPicked(null);
    if (!doctor) { setForm({ ...blank, clinicId: clinics[0]?.id || "", specialtyId: "" }); setPhotoPreview(null); return; }
    setForm({
      firstName: doctor.firstName || "", lastName: doctor.lastName || "", phone: doctor.phone || "+998",
      username: doctor.username || "", password: "",
      clinicId: doctor.clinicId || doctor.clinic?.id || "", specialtyId: doctor.specialtyId || doctor.specialty?.id || "",
      room: doctor.room || "", workLocation: doctor.workLocation || "",
      experienceYears: num(doctor.experienceYears), avgServiceMin: num(doctor.avgServiceMin, "30"),
      firstVisitPrice: num(doctor.firstVisitPrice || doctor.price), followUpPrice: num(doctor.followUpPrice),
      familyDiscountPercent: num(doctor.familyDiscountPercent, "10"), revenueSharePercent: num(doctor.revenueSharePercent),
      paidChatPrice: num(doctor.paidChatPrice), subscriptionPrice: num(doctor.subscriptionPrice),
      biouz: doctor.biouz || "", bioru: doctor.bioru || "", isActive: doctor.isActive !== false, telegramUserId: "",
    });
    setPhotoPreview(doctor.photoUrl || doctor.photo || null);
  }, [open, doctor, clinics]);

  const set = (key: keyof Form, value: string | boolean) => setForm((f) => ({ ...f, [key]: value }));
  const setPhone = (value: string) => {
    let v = value.replace(/[^0-9+]/g, "");
    if (!v.startsWith("+998")) v = "+998" + v.replace(/^\+?(998)?/, "");
    set("phone", v.slice(0, 13));
  };

  const pickPhoto = (file?: File) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast.error("Faqat JPG, PNG yoki WEBP rasm");
    if (file.size > 10 * 1024 * 1024) return toast.error("Rasm 10 MB dan oshmasin");
    setPhotoFile(file); setRemovePhoto(false); setPhotoPreview(URL.createObjectURL(file));
  };

  const searchTelegram = async () => {
    const q = tgQuery.trim();
    if (q.replace(/\D/g, "").length < 7 && q.replace(/^@/, "").length < 2) return toast.error("Telefon (7+ raqam) yoki ism kiriting");
    setTgLoading(true);
    try {
      const { data } = await searchTelegramDoctorCandidates(q);
      setTgResults(Array.isArray(data) ? data : []);
      if (!data?.length) toast.error("Bot foydalanuvchisi topilmadi");
    } catch (e) { toast.error(getErrorMsg(e)); } finally { setTgLoading(false); }
  };

  const chooseTelegram = (u: any) => {
    setTgPicked(u); setTgResults([]);
    setForm((f) => ({ ...f, telegramUserId: u.id, phone: f.phone.length < 13 && u.phone ? u.phone : f.phone, firstName: f.firstName || u.firstName || "", lastName: f.lastName || u.lastName || "" }));
  };

  const save = async () => {
    if (!form.firstName.trim()) return toast.error("Ismni kiriting");
    if (form.phone.length !== 13) return toast.error("Telefon raqamni to‘liq kiriting");
    if (!form.clinicId) return toast.error("Klinikani tanlang");
    if (!form.specialtyId) return toast.error("Mutaxassislikni tanlang");
    if (!doctor && form.password.length < 8) return toast.error("Parol kamida 8 ta belgi");
    if (doctor && form.password && form.password.length < 8) return toast.error("Yangi parol kamida 8 ta belgi");
    if (form.workLocation && !/^https?:\/\//i.test(form.workLocation.trim())) return toast.error("Xarita havolasi https:// bilan boshlansin");

    const fd = new FormData();
    const keys: (keyof Form)[] = ["firstName", "lastName", "phone", "username", "clinicId", "specialtyId", "room", "workLocation", "experienceYears", "avgServiceMin", "firstVisitPrice", "followUpPrice", "familyDiscountPercent", "revenueSharePercent", "paidChatPrice", "subscriptionPrice", "biouz", "bioru"];
    for (const k of keys) fd.append(k, String(form[k] ?? "").trim());
    fd.append("isActive", String(form.isActive));
    if (form.password) fd.append("password", form.password);
    if (form.telegramUserId) fd.append("telegramUserId", form.telegramUserId);
    if (photoFile) fd.append("photo", photoFile);
    if (removePhoto && !photoFile) fd.append("removePhoto", "true");

    setSaving(true);
    try {
      if (doctor) await updateDoctor(doctor.id, fd); else await createDoctor(fd);
      toast.success(doctor ? "Shifokor ma’lumotlari saqlandi" : "Yangi shifokor qo‘shildi");
      onSaved();
    } catch (e) { toast.error(getErrorMsg(e, "Saqlab bo‘lmadi")); }
    finally { setSaving(false); }
  };

  const initials = `${form.firstName[0] || ""}${form.lastName[0] || ""}`.toUpperCase() || "?";
  const linked = doctor?.isTelegramLinked || doctor?.telegramUsername;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="max-w-2xl"
      title={doctor ? `${doctor.firstName} ${doctor.lastName}` : "Yangi shifokor"}
      subtitle={doctor ? "Barcha ma’lumotlarni tahrirlash" : "Shifokor kabineti va bemor ilovasidagi profili"}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Bekor qilish</Button>
        <Button onClick={() => void save()} disabled={saving}>{saving ? "Saqlanmoqda…" : doctor ? "Saqlash" : "Qo‘shish"}</Button>
      </>}
    >
      <FormSection title="Shaxsiy ma’lumotlar" icon={UserRound}>
        <div className="mb-4 flex items-center gap-4">
          <div className="relative">
            {photoPreview ? (
              <img src={photoPreview} alt="" className="h-20 w-20 rounded-2xl object-cover ring-1 ring-line" onError={() => setPhotoPreview(null)} />
            ) : (
              <span className="grid h-20 w-20 place-items-center rounded-2xl bg-primary-100 text-xl font-bold text-primary-800">{initials}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={Camera} onClick={() => fileRef.current?.click()}>{photoPreview ? "Rasmni almashtirish" : "Rasm yuklash"}</Button>
            {photoPreview && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => { setPhotoFile(null); setPhotoPreview(null); setRemovePhoto(true); }}>Olib tashlash</Button>}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.currentTarget.value = ""; }} />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Ism" required><input className={fieldClass} value={form.firstName} onChange={(e) => set("firstName", e.target.value)} /></Field>
          <Field label="Familiya"><input className={fieldClass} value={form.lastName} onChange={(e) => set("lastName", e.target.value)} /></Field>
          <Field label="Telefon" required hint="Bemorlar shu raqamga qo‘ng‘iroq qiladi"><input className={fieldClass} inputMode="tel" value={form.phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Login (kabinetga kirish)"><input className={fieldClass} value={form.username} onChange={(e) => set("username", e.target.value.toLowerCase())} placeholder="masalan: dr.karimova" /></Field>
          <Field label={doctor ? "Yangi parol" : "Parol"} required={!doctor} hint={doctor ? "Bo‘sh qoldirsangiz, eski parol qoladi" : "Kamida 8 ta belgi"} className="sm:col-span-2">
            <div className="relative">
              <input className={`${fieldClass} pr-11`} type={showPassword ? "text" : "password"} value={form.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" />
              <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-label={showPassword ? "Yashirish" : "Ko‘rsatish"}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </div>
          </Field>
        </div>
      </FormSection>

      <FormSection title="Telegram bilan bog‘lash" text="Shifokor @BeesUz_bot ichida kabinetiga parolsiz kiradi" icon={Link2}>
        {tgPicked ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 p-3 text-sm">
            <span className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-emerald-600" /><b>{tgPicked.fullName}</b> {tgPicked.phone}{tgPicked.telegramUsername ? ` · @${tgPicked.telegramUsername}` : ""}</span>
            <Button size="sm" variant="ghost" onClick={() => { setTgPicked(null); set("telegramUserId", ""); }}>Bekor</Button>
          </div>
        ) : (
          <>
            {linked && <p className="mb-2 flex items-center gap-2 text-sm text-emerald-700"><BadgeCheck className="h-4 w-4" />Ulangan{doctor?.telegramUsername ? `: @${doctor.telegramUsername}` : ""}. Boshqa akkauntga o‘tkazish uchun qidiring.</p>}
            <div className="flex gap-2">
              <input className={fieldClass} value={tgQuery} onChange={(e) => setTgQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void searchTelegram()} placeholder="Telefon, ism yoki @username" />
              <Button variant="secondary" icon={Search} onClick={() => void searchTelegram()} disabled={tgLoading}>{tgLoading ? "…" : "Qidirish"}</Button>
            </div>
            {tgResults.length > 0 && (
              <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto">
                {tgResults.map((u) => (
                  <button key={u.id} type="button" disabled={!u.available && u.id !== doctor?.telegramUserId} onClick={() => chooseTelegram(u)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-line p-2.5 text-left text-sm enabled:hover:border-primary-300 enabled:hover:bg-primary-50 disabled:opacity-60">
                    <span className="min-w-0"><b className="block truncate">{u.fullName}</b><span className="text-xs text-ink-400">{u.phone}{u.telegramUsername ? ` · @${u.telegramUsername}` : ""}</span></span>
                    <span className="shrink-0 text-xs font-semibold text-ink-500">{u.available ? "Tanlash" : `Band: ${(u.linkedAs || []).join(", ")}`}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </FormSection>

      <FormSection title="Ish joyi" icon={BriefcaseMedical}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Klinika" required>
            <select className={fieldClass} value={form.clinicId} onChange={(e) => set("clinicId", e.target.value)}>
              <option value="">Tanlang</option>
              {clinics.map((c) => <option key={c.id} value={c.id}>{c.nameUz}</option>)}
            </select>
          </Field>
          <Field label="Mutaxassislik" required>
            <select className={fieldClass} value={form.specialtyId} onChange={(e) => set("specialtyId", e.target.value)}>
              <option value="">Tanlang</option>
              {specialties.map((s) => <option key={s.id} value={s.id}>{s.nameUz}</option>)}
            </select>
          </Field>
          <Field label="Xona / qavat"><input className={fieldClass} value={form.room} onChange={(e) => set("room", e.target.value)} placeholder="204-xona, 2-qavat" /></Field>
          <Field label="Tajriba (yil)"><input className={fieldClass} type="number" min={0} max={70} value={form.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} /></Field>
          <Field label="Xarita havolasi" hint="Yandex yoki Google Maps havolasi — bemor “Xaritada ochish”ni bosganda ochiladi" className="sm:col-span-2">
            <input className={fieldClass} value={form.workLocation} onChange={(e) => set("workLocation", e.target.value)} placeholder="https://yandex.uz/maps/-/…" />
          </Field>
          <Field label="Bitta qabul (daqiqa)"><input className={fieldClass} type="number" min={5} max={480} value={form.avgServiceMin} onChange={(e) => set("avgServiceMin", e.target.value)} /></Field>
          <Field label="Kabinet holati">
            <div className="flex h-11 items-center"><Toggle checked={form.isActive} onChange={(v) => set("isActive", v)} label={form.isActive ? "Faol — bemorlarga ko‘rinadi" : "Faol emas — yashirilgan"} showLabel /></div>
          </Field>
        </div>
      </FormSection>

      <FormSection title="Narxlar va ulush" icon={Banknote}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Birinchi ko‘rik (so‘m)"><input className={fieldClass} type="number" min={0} step={1000} value={form.firstVisitPrice} onChange={(e) => set("firstVisitPrice", e.target.value)} /></Field>
          <Field label="Qayta ko‘rik (so‘m)"><input className={fieldClass} type="number" min={0} step={1000} value={form.followUpPrice} onChange={(e) => set("followUpPrice", e.target.value)} /></Field>
          <Field label="Oilaviy chegirma (%)"><input className={fieldClass} type="number" min={0} max={100} value={form.familyDiscountPercent} onChange={(e) => set("familyDiscountPercent", e.target.value)} /></Field>
          <Field label="Shifokor ulushi (%)" hint="Obuna va chat tushumidan shifokorga tegadigan qism"><input className={fieldClass} type="number" min={0} max={100} value={form.revenueSharePercent} onChange={(e) => set("revenueSharePercent", e.target.value)} /></Field>
        </div>
      </FormSection>

      <FormSection title="Pullik xizmatlar narxi" text="Ruxsatlar ro‘yxatdagi kalitlar bilan yoqiladi" icon={MessageCircle} tone="brand">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Shaxsiy chat (BeCoin / 30 kun)"><input className={fieldClass} type="number" min={0} step={1000} value={form.paidChatPrice} onChange={(e) => set("paidChatPrice", e.target.value)} /></Field>
          <Field label="Shaxsiy obuna (so‘m / oy)"><input className={fieldClass} type="number" min={0} step={1000} value={form.subscriptionPrice} onChange={(e) => set("subscriptionPrice", e.target.value)} /></Field>
        </div>
      </FormSection>

      <FormSection title="Shifokor haqida" icon={ShieldCheck}>
        <div className="grid gap-3">
          <Field label="O‘zbekcha"><textarea className={textareaClass} rows={3} value={form.biouz} onChange={(e) => set("biouz", e.target.value)} placeholder="Ta’lim, yo‘nalishlar, yutuqlar…" /></Field>
          <Field label="Ruscha"><textarea className={textareaClass} rows={3} value={form.bioru} onChange={(e) => set("bioru", e.target.value)} /></Field>
        </div>
      </FormSection>
    </Drawer>
  );
}
