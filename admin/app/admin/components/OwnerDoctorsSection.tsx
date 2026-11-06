"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Stethoscope,
  Award,
  Clock,
  Timer,
  Banknote,
  DoorOpen,
  Pencil,
  Trash2,
  Plus,
  ImagePlus,
  X,
  Eye,
  EyeOff,
  Search,
  BadgeCheck,
  Bot,
  MessageCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getDoctorsByClinic,
  createDoctor,
  updateDoctor,
  deleteDoctor,
  getSpecialties,
  searchTelegramDoctorCandidates,
  updateClinicDoctorPaidChat,
} from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";
import { useRouter } from "next/navigation";

interface Props {
  clinicId: string;
}

const emptyForm = (clinicId: string) => ({
  telegramUserId: "",
  firstName: "",
  lastName: "",
  phone: "",
  username: "",
  password: "",
  specialtyId: "",
  room: "",
  experienceYears: 0,
  price: 0,
  firstVisitPrice: 0,
  followUpPrice: 0,
  revenueSharePercent: 0,
  avgServiceMin: 30,
  clinicId,
  biouz: "",
  bioru: "",
});

export default function OwnerDoctorsSection({ clinicId }: Props) {
  const router = useRouter();
  const [list, setList] = useState<any[]>([]);
  const [specialties, setSpecialties] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm(clinicId));
  const [editId, setEditId] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [candidateQuery, setCandidateQuery] = useState("");
  const [candidates, setCandidates] = useState<any[]>([]);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<any | null>(null);

  const load = useCallback(async () => {
    const [d, s] = await Promise.all([
      getDoctorsByClinic(clinicId),
      getSpecialties(),
    ]);
    setList(d.data);
    setSpecialties(s.data);
  }, [clinicId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!modalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [modalOpen]);

  // ✅ functional update — stale closure muammosi yo'q
  const upd = (k: string, v: any) => setForm((prev) => ({ ...prev, [k]: v }));

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditId(null);
    setForm(emptyForm(clinicId));
    setPhotoFile(null);
    setPhotoPreview(null);
    setShowPassword(false);
    setCandidateQuery("");
    setCandidates([]);
    setSelectedCandidate(null);
  };

  const startCreate = () => {
    closeModal();
    setModalOpen(true);
  };

  const save = async () => {
      if (!form.firstName || !form.phone || !form.username || !form.specialtyId)
      return toast.error("Maydonlarni to'ldiring");
    if (!editId && (form.firstVisitPrice <= 0 || form.followUpPrice < 0))
      return toast.error("Birinchi va qayta ko‘ruv narxlarini kiriting");
    try {
      if (!editId && !form.telegramUserId)
        return toast.error("Avval Telegram botdan ro'yxatdan o'tgan shifokorni tanlang");
      const fd = new FormData();

      // ✅ faqat emptyForm keylarini append qilish — hech qanday noto'g'ri key kirmaydi
      fd.append("firstName", form.firstName);
      fd.append("lastName", form.lastName);
      fd.append("phone", form.phone);
      fd.append("username", form.username.trim().toLowerCase());
      fd.append("specialtyId", form.specialtyId);
      fd.append("room", form.room);
      fd.append("experienceYears", String(form.experienceYears));
      fd.append("price", String(form.firstVisitPrice));
      fd.append("firstVisitPrice", String(form.firstVisitPrice));
      fd.append("followUpPrice", String(form.followUpPrice));
      fd.append("revenueSharePercent", String(Math.min(100, Math.max(0, form.revenueSharePercent))));
      fd.append("avgServiceMin", String(form.avgServiceMin));
      fd.append("clinicId", form.clinicId);
      fd.append("biouz", form.biouz);
      fd.append("bioru", form.bioru);
      if (!editId) fd.append("telegramUserId", form.telegramUserId);

      if (!editId || form.password) {
        fd.append("password", form.password);
      }

      if (photoFile) fd.append("photo", photoFile);

      if (editId) {
        await updateDoctor(editId, fd);
        toast.success("Yangilandi");
      } else {
        if (!form.password) return toast.error("Parol kiriting");
        await createDoctor(fd);
        toast.success("Qo'shildi");
      }

      setForm(emptyForm(clinicId));
      setEditId(null);
      setPhotoFile(null);
      setPhotoPreview(null);
      setModalOpen(false);
      setShowPassword(false);
      load();
    } catch (e) {
      toast.error(getErrorMsg(e));
    }
  };

  const remove = async (id: string) => {
    if (!confirm("O'chirilsinmi?")) return;
    try {
      await deleteDoctor(id);
      toast.success("O'chirildi");
      load();
    } catch (e) {
      toast.error(getErrorMsg(e));
    }
  };

  const searchCandidates = async () => {
    const query = candidateQuery.trim();
    const digits = query.replace(/\D/g, "");
    if (digits.length < 7 && query.replace(/^@/, "").length < 2)
      return toast.error("Kamida 7 ta telefon raqami yoki 2 ta ism harfini kiriting");
    setCandidateLoading(true);
    try {
      const response = await searchTelegramDoctorCandidates(query);
      setCandidates(response.data);
      if (!response.data.length)
        toast.error("Mos bot foydalanuvchisi topilmadi. Telefon formatini tekshiring");
    } catch (error) {
      toast.error(getErrorMsg(error));
    } finally {
      setCandidateLoading(false);
    }
  };

  const chooseCandidate = (candidate: any) => {
    setSelectedCandidate(candidate);
    setForm((previous) => ({
      ...previous,
      telegramUserId: candidate.id,
      phone: candidate.phone || "",
    }));
    setCandidates([]);
  };


  const startEdit = (d: any) => {
    setEditId(d.id);
    setForm({
      firstName: d.firstName ?? "",
      lastName: d.lastName ?? "",
      phone: d.phone ?? "",
      username: d.username ?? "",
      password: "",
      specialtyId: d.specialtyId ?? "",
      room: d.room ?? "",
      experienceYears: d.experienceYears ?? 0,
      price: d.price ?? 0,
      firstVisitPrice: d.firstVisitPrice ?? d.price ?? 0,
      followUpPrice: d.followUpPrice ?? d.price ?? 0,
      revenueSharePercent: d.revenueSharePercent ?? 0,
      avgServiceMin: d.avgServiceMin ?? 30,
      clinicId,
      biouz: d.biouz ?? "",
      bioru: d.bioru ?? "",
      telegramUserId: "",
    });
    setPhotoFile(null);
    setPhotoPreview(d.photoUrl ?? null);
    setModalOpen(true);
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Stethoscope className="w-6 h-6 text-teal-600" /> Shifokorlar
        </h2>
        <button onClick={startCreate} className="btn-primary flex items-center gap-2">
          <Plus className="h-4 w-4" /> Shifokor qo‘shish
        </button>
      </div>

      {modalOpen && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-ink-900/60 p-2 backdrop-blur-sm sm:p-4" onMouseDown={closeModal}>
          <section className="flex h-[calc(100dvh-1rem)] max-h-[900px] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:h-[calc(100dvh-2rem)]" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex shrink-0 items-start justify-between border-b border-line p-4 sm:p-6">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-bold text-ink-900"><Stethoscope className="h-5 w-5 text-teal-600" />{editId ? "Shifokorni tahrirlash" : "Yangi shifokor qo‘shish"}</h3>
                <p className="mt-1 text-sm text-ink-400">{editId ? "Shifokor ma'lumotlarini yangilang." : "Botda ro'yxatdan o'tgan shifokorni tanlab, kabinet ma'lumotlarini kiriting."}</p>
              </div>
              <button onClick={closeModal} className="rounded-lg p-2 text-ink-300 hover:bg-ink-100/70 hover:text-ink-600" aria-label="Modalni yopish"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto overscroll-contain p-4 sm:p-6 md:grid-cols-2 lg:grid-cols-3">
        {!editId && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 md:col-span-2 lg:col-span-3">
            <div className="mb-3 flex items-start gap-3">
              <Bot className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold text-ink-900">Telegram orqali tasdiqlash majburiy</p>
                <p className="text-sm text-ink-500">Shifokor avval @BeesUz_bot botida /start bosib, telefon raqamini yuborsin. So'ng telefon yoki ism bilan qidiring.</p>
              </div>
            </div>
            {selectedCandidate ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white p-3">
                <div className="flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-emerald-600" /><div><p className="font-semibold text-ink-900">{selectedCandidate.name}</p><p className="text-sm text-ink-400">{selectedCandidate.phone} · Telegram tasdiqlangan</p></div></div>
                <button type="button" className="text-sm font-semibold text-amber-700 hover:text-amber-900" onClick={() => { setSelectedCandidate(null); upd("telegramUserId", ""); }}>Boshqasini tanlash</button>
              </div>
            ) : (
              <div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input value={candidateQuery} onChange={(event) => setCandidateQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchCandidates(); } }} className="input" placeholder="Telefon, ism yoki @username" />
                  <button type="button" onClick={() => void searchCandidates()} disabled={candidateLoading} className="btn-primary flex shrink-0 items-center justify-center gap-2 disabled:opacity-60"><Search className="h-4 w-4" /> {candidateLoading ? "Qidirilmoqda" : "Qidirish"}</button>
                </div>
                {candidates.length > 0 && <div className="mt-2 divide-y rounded-lg border bg-white shadow-sm">{candidates.map((candidate) => <button key={candidate.id} type="button" disabled={candidate.available === false} onClick={() => chooseCandidate(candidate)} className="flex w-full items-center justify-between gap-3 p-3 text-left enabled:hover:bg-ink-50 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:opacity-70"><span><span className="block font-semibold text-ink-900">{candidate.name}</span><span className="text-sm text-ink-400">{candidate.phone}{candidate.telegramUsername ? ` · @${candidate.telegramUsername}` : ""}</span>{candidate.available === false ? <span className="mt-1 block text-xs font-semibold text-amber-700">Allaqachon ulangan: {candidate.linkedDoctor?.firstName} {candidate.linkedDoctor?.lastName} · {candidate.linkedDoctor?.clinic?.nameUz}</span> : null}</span><span className={`text-xs font-bold ${candidate.available === false ? "text-ink-300" : "text-emerald-600"}`}>{candidate.available === false ? "Band" : "Tanlash"}</span></button>)}</div>}
              </div>
            )}
          </div>
        )}
        {[
          { label: "Ism", key: "firstName", placeholder: "Ism" },
          { label: "Familiya", key: "lastName", placeholder: "Familiya" },
          { label: "Telefon", key: "phone", placeholder: "+998901234567" },
        ].map(({ label, key, placeholder }) => (
          <div key={key}>
            <label className="label">{label}</label>
            <input
              value={(form as any)[key]}
              onChange={(e) => upd(key, e.target.value)}
              placeholder={placeholder}
              className="input"
              readOnly={!editId && key === "phone"}
            />
          </div>
        ))}

        <div>
          <label className="label">Username</label>
          <input value={form.username} onChange={(e) => upd("username", e.target.value.toLowerCase())} placeholder="doctor.username" className="input" autoComplete="username" />
        </div>

        <div>
          <label className="label">
            {editId ? "Yangi parol (ixtiyoriy)" : "Parol"}
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={(e) => upd("password", e.target.value)}
              placeholder="Пароль"
              className="input pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4 text-ink-400" />
              ) : (
                <Eye className="w-4 h-4 text-ink-400" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label className="label">Mutaxassislik</label>
          <select
            value={form.specialtyId}
            onChange={(e) => upd("specialtyId", e.target.value)}
            className="input"
            title="Mutaxassislik"
          >
            <option value="">Tanlang</option>
            {specialties.map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.nameUz}
              </option>
            ))}
          </select>
        </div>

        {[
          { label: "Tajriba (yil)", key: "experienceYears", placeholder: "0" },
          { label: "Birinchi ko‘ruv narxi (so‘m)", key: "firstVisitPrice", placeholder: "150000" },
          { label: "Qayta ko‘ruv narxi (so‘m)", key: "followUpPrice", placeholder: "80000" },
          { label: "Shifokor ulushi (%)", key: "revenueSharePercent", placeholder: "40" },
          {
            label: "O'rtacha xizmat (min)",
            key: "avgServiceMin",
            placeholder: "30",
          },
        ].map(({ label, key, placeholder }) => (
          <div key={key}>
            <label className="label">{label}</label>
            <input
              type="number"
              value={(form as any)[key]}
              onChange={(e) => upd(key, +e.target.value)}
              placeholder={placeholder}
              className="input"
            />
          </div>
        ))}

        <div>
          <label className="label">Xona (room)</label>
          <input
            value={form.room}
            onChange={(e) => upd("room", e.target.value)}
            placeholder="101"
            className="input"
          />
        </div>

        <div className="md:col-span-2 lg:col-span-3">
          <label className="label">Bio (O&#39;zbek tilida)</label>
          <textarea
            value={form.biouz}
            onChange={(e) => upd("biouz", e.target.value)}
            placeholder="Shifokor haqida qisqacha ma'lumot (o'zbek tilida)..."
            rows={3}
            className="input resize-none"
          />
        </div>


        <div className="md:col-span-2 lg:col-span-3">
          <label className="label">Bio (Rus tilida)</label>
          <textarea
            value={form.bioru}
            onChange={(e) => upd("bioru", e.target.value)}
            placeholder="Краткая информация о враче (на русском)..."
            rows={3}
            className="input resize-none"
          />
        </div>

        <div className="md:col-span-2 lg:col-span-3">
          <label className="label">Profil rasm</label>
          <div className="flex items-center gap-3 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handlePhoto}
              className="hidden"
              id="doctor-photo-input"
            />
            <label
              htmlFor="doctor-photo-input"
              className="flex items-center gap-2 cursor-pointer px-4 py-2 border-2 border-dashed border-ink-200 rounded-lg text-ink-400 hover:border-teal-400 hover:text-teal-600 transition-colors text-sm"
            >
              <ImagePlus className="w-4 h-4" />
              Rasm tanlash
            </label>
            {photoPreview && (
              <div className="relative w-16 h-16 flex-shrink-0">
                <div className="w-full h-full rounded-full overflow-hidden border-2 border-teal-400">
                  <img
                    src={photoPreview}
                    alt="preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <button
                  onClick={clearPhoto}
                  className="absolute -top-0 -right-0 z-20 bg-black/50 text-white rounded-full w-5 h-5 flex items-center justify-center hover:bg-black/70 transition-colors"
                  title="Rasmni olib tashlash"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {photoFile && (
              <span className="text-sm text-ink-400 truncate max-w-[180px]">
                {photoFile.name}
              </span>
            )}
          </div>
          <p className="text-xs text-ink-300 mt-1">
            JPG, JPEG, PNG, WEBP formatlar qabul qilinadi
          </p>
        </div>

            </div>
            <div className="flex shrink-0 justify-end gap-3 border-t border-line bg-white p-4 sm:px-6">
              <button type="button" onClick={closeModal} className="rounded-lg border border-line px-4 py-2 font-semibold text-ink-500 hover:bg-ink-50">Bekor qilish</button>
              <button onClick={save} className="btn-primary flex items-center justify-center gap-2">
                {editId ? <><Pencil className="h-4 w-4" /> Yangilash</> : <><Plus className="h-4 w-4" /> Qo&#39;shish</>}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}


      <div className="space-y-2">
        {list.map((d: any) => (
          <div
            key={d.id}
            onClick={() => router.push(`/admin/doctor-info/${d.id}`)}
            className="flex items-center justify-between p-3 bg-ink-50 rounded-lg cursor-pointer hover:bg-ink-100/70 transition-colors"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(`/admin/doctor-info/${d.id}`);
              }
            }}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {d.photoUrl && (
                <img
                  src={d.photoUrl}
                  alt={d.firstName}
                  className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                />
              )}
              <span className="font-medium">
                {d.firstName} {d.lastName}
              </span>
              <span className="text-ink-400 text-sm flex items-center gap-1">
                <Award className="w-3 h-3" /> {d.specialty?.nameUz || "—"}
              </span>
              <span className="text-ink-400 text-sm flex items-center gap-1">
                <Clock className="w-3 h-3" /> {d.experienceYears} yil
              </span>
              <span className="text-ink-400 text-sm flex items-center gap-1">
                <Timer className="w-3 h-3" /> {d.avgServiceMin} min
              </span>
              <span className="text-green-600 text-sm font-medium flex items-center gap-1">
                <Banknote className="w-3 h-3" /> {d.price?.toLocaleString()}{" "}
                so&#39;m
              </span>
              {d.room && (
                <span className="text-blue-600 text-sm font-medium flex items-center gap-1">
                  <DoorOpen className="w-3 h-3" /> {d.room}-xona
                </span>
              )}
              {d.isTelegramLinked && (
                <span className="flex items-center gap-1 text-sm font-medium text-emerald-600">
                  <BadgeCheck className="h-3.5 w-3.5" /> Telegram ulangan
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  try { await updateClinicDoctorPaidChat(d.id, { enabled: !d.paidChatEnabled, price: d.paidChatPrice || 10000 }); await load(); toast.success(d.paidChatEnabled ? "Pullik chat o‘chirildi" : "Pullik chat yoqildi"); }
                  catch (error) { toast.error(getErrorMsg(error)); }
                }}
                className={d.paidChatEnabled ? "text-emerald-600" : "text-ink-300"}
                title={d.paidChatEnabled ? "Pullik chatni o‘chirish" : "Pullik chatni yoqish"}
              >
                <MessageCircle className="w-4 h-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  startEdit(d);
                }}
                className="text-blue-500 hover:text-blue-700"
                title="Tahrirlash"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  remove(d.id);
                }}
                className="text-red-500 hover:text-red-700"
                title="O'chirish"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {list.length === 0 && (
          <p className="text-ink-300 text-sm text-center py-4">
            Shifokorlar topilmadi
          </p>
        )}
      </div>
    </div>
  );
}
