"use client";

import { BadgePercent, FileClock, Search, ShieldCheck, UserPlus, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const normalizeJshshr = (value: string) => value.replace(/\D/g, "").slice(0, 14);

export default function OfflineQueueModal(props: any) {
  const [mounted, setMounted] = useState(false);
  const {
    onClose, patientQuery, setPatientQuery, searchPatient, patients, selectedPatient,
    setSelectedPatient, newPatient, setNewPatient, createPatient, doctors, form, setForm,
    createQueue, creating, familyGroupId, startFamily, stopFamily, familyCount,
  } = props;
  const selectedDoctor = doctors.find((item: any) => item.id === form.doctorId);
  const automaticPrice = form.visitType === "FOLLOW_UP"
    ? (selectedDoctor?.followUpPrice || selectedDoctor?.price || 0)
    : (selectedDoctor?.firstVisitPrice || selectedDoctor?.price || 0);
  const jshshrValid = /^\d{14}$/.test(newPatient.pnfl || "");
  const followUpJshshrValid = /^\d{14}$/.test(patientQuery || "");
  const patientFormValid = Boolean(
    newPatient.firstName?.trim()
    && newPatient.lastName?.trim()
    && newPatient.phone?.replace(/\D/g, "").length >= 12
    && newPatient.birthDate
    && jshshrValid,
  );

  const chooseType = (visitType: "FIRST" | "FOLLOW_UP") => {
    setSelectedPatient(undefined);
    setPatientQuery("");
    setForm((current: any) => ({ ...current, visitType, doctorId: "" }));
  };

  const fieldClass = "mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink-900 outline-none transition placeholder:text-ink-300 focus:border-primary-400 focus:ring-4 focus:ring-amber-100";

  useEffect(() => {
    setMounted(true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] grid min-h-[100dvh] place-items-center overflow-y-auto bg-ink-900/65 px-3 py-5 backdrop-blur-sm sm:px-6 sm:py-8" onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" aria-labelledby="offline-queue-title" className="my-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-none" onMouseDown={(event) => event.stopPropagation()}>
        <header className="flex shrink-0 items-start justify-between border-b border-line px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700"><UserPlus className="h-5 w-5" /></span>
            <div>
              <h3 id="offline-queue-title" className="text-lg font-bold text-ink-950 sm:text-xl">Offline bemorni navbatga qo‘shish</h3>
              <p className="mt-1 text-sm leading-5 text-ink-400">Qabul turini tanlang, bemorni kiriting va shifokorga biriktiring.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Modalni yopish" className="ml-3 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-ink-400 transition hover:bg-ink-50 hover:text-ink-950"><X className="h-5 w-5" /></button>
        </header>

        <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-ink-100/70 p-1.5">
            <button type="button" onClick={() => chooseType("FIRST")} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold transition ${form.visitType === "FIRST" ? "bg-white text-ink-950 shadow-sm ring-1 ring-line" : "text-ink-400 hover:text-ink-800"}`}>
              <UserPlus className="h-4 w-4" />Birinchi ko‘ruv
            </button>
            <button type="button" onClick={() => chooseType("FOLLOW_UP")} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold transition ${form.visitType === "FOLLOW_UP" ? "bg-white text-ink-950 shadow-sm ring-1 ring-line" : "text-ink-400 hover:text-ink-800"}`}>
              <FileClock className="h-4 w-4" />Qayta ko‘ruv
            </button>
          </div>

          {form.visitType === "FIRST" ? (
            <section className="mt-5">
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div><h4 className="text-sm font-bold text-ink-900">Yangi bemor ma’lumotlari</h4><p className="mt-0.5 text-xs leading-5 text-ink-500">JSHSHR tibbiy tarixni birlashtiradi va aynan 14 ta raqamdan iborat bo‘lishi shart.</p></div>
              </div>
              <div className="mt-4 grid gap-x-4 gap-y-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-ink-600">Ism *<input value={newPatient.firstName || ""} onChange={(e) => setNewPatient((v: any) => ({ ...v, firstName: e.target.value }))} className={fieldClass} /></label>
                <label className="text-xs font-bold text-ink-600">Familiya *<input value={newPatient.lastName || ""} onChange={(e) => setNewPatient((v: any) => ({ ...v, lastName: e.target.value }))} className={fieldClass} /></label>
                <label className="text-xs font-bold text-ink-600">Telefon *<input type="tel" value={newPatient.phone || ""} onChange={(e) => setNewPatient((v: any) => ({ ...v, phone: e.target.value }))} className={fieldClass} placeholder="+998 90 123 45 67" /></label>
                <label className="text-xs font-bold text-ink-600">Tug‘ilgan sana *<input type="date" value={newPatient.birthDate || ""} onChange={(e) => setNewPatient((v: any) => ({ ...v, birthDate: e.target.value }))} className={fieldClass} /></label>
                <label className="text-xs font-bold text-ink-600">
                  <span className="flex items-center justify-between"><span>JSHSHR *</span><span className={jshshrValid ? "text-emerald-600" : "text-ink-300"}>{newPatient.pnfl?.length || 0}/14</span></span>
                  <input inputMode="numeric" autoComplete="off" minLength={14} maxLength={14} pattern="[0-9]{14}" value={newPatient.pnfl || ""} onChange={(e) => setNewPatient((v: any) => ({ ...v, pnfl: normalizeJshshr(e.target.value) }))} className={`${fieldClass} font-mono  ${newPatient.pnfl && !jshshrValid ? "border-red-300 focus:border-red-400 focus:ring-red-100" : ""}`} placeholder="00000000000000" />
                  {newPatient.pnfl && !jshshrValid ? <span className="mt-1 block text-[11px] font-semibold text-red-500">JSHSHR 14 ta raqam bo‘lishi kerak</span> : null}
                </label>
                <label className="text-xs font-bold text-ink-600">Pasport seriyasi<input value={newPatient.passportSeries || ""} maxLength={9} onChange={(e) => setNewPatient((v: any) => ({ ...v, passportSeries: e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 9) }))} className={`${fieldClass} `} placeholder="AA1234567" /></label>
              </div>
              {!selectedPatient ? <button type="button" disabled={!patientFormValid} onClick={() => void createPatient()} className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-ink-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">Bemorni saqlash</button> : <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">✓ {selectedPatient.firstName} {selectedPatient.lastName} saqlandi</div>}
            </section>
          ) : (
            <section className="mt-5">
              <div><h4 className="font-bold text-ink-950">Bemorni JSHSHR orqali toping</h4><p className="mt-1 text-xs leading-5 text-ink-400">Qayta ko‘ruv uchun bemorning 14 xonali JSHSHR raqamini kiriting.</p></div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <label className={`flex flex-1 items-center gap-2 rounded-xl border bg-white px-3.5 focus-within:ring-4 ${patientQuery && !followUpJshshrValid ? "border-red-300 focus-within:border-red-400 focus-within:ring-red-100" : "border-line focus-within:border-primary-400 focus-within:ring-amber-100"}`}><Search className="h-4 w-4 shrink-0 text-ink-300" /><input inputMode="numeric" minLength={14} maxLength={14} pattern="[0-9]{14}" value={patientQuery} onChange={(event) => setPatientQuery(normalizeJshshr(event.target.value))} onKeyDown={(event) => event.key === "Enter" && followUpJshshrValid && void searchPatient()} placeholder="14 xonali JSHSHR" className="h-11 w-full font-mono outline-none" /><span className="text-xs font-bold text-ink-300">{patientQuery.length}/14</span></label>
                <button type="button" disabled={!followUpJshshrValid} onClick={() => void searchPatient()} className="rounded-xl bg-primary-400 px-6 py-3 text-sm font-bold text-ink-950 transition hover:bg-primary-500 disabled:cursor-not-allowed disabled:opacity-40">Qidirish</button>
              </div>
              <div className="mt-3 space-y-2">{patients.map((patient: any) => <button key={patient.id} type="button" onClick={() => setSelectedPatient(patient)} className={`w-full rounded-xl border bg-white p-4 text-left transition ${selectedPatient?.id === patient.id ? "border-primary-400 ring-4 ring-amber-100" : "border-line hover:border-ink-200"}`}><b>{patient.firstName} {patient.lastName}</b><p className="mt-1 text-xs text-ink-400">{patient.phone} · JSHSHR: {patient.pnfl}</p></button>)}</div>
            </section>
          )}

          {selectedPatient ? (
            <section className="mt-5 border-t border-line pt-5">
              <h4 className="font-bold text-ink-950">Qabul ma’lumotlari</h4>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-ink-600 sm:col-span-2">Shifokor *<select value={form.doctorId} onChange={(event) => setForm((current: any) => ({ ...current, doctorId: event.target.value }))} className={fieldClass}><option value="">Tanlang</option>{doctors.map((doctor: any) => <option key={doctor.id} value={doctor.id}>{doctor.firstName} {doctor.lastName} · {doctor.specialty?.nameUz}</option>)}</select></label>
                <label className="text-xs font-bold text-ink-600">Vaqt *<input type="time" value={form.startTime} onChange={(event) => setForm((current: any) => ({ ...current, startTime: event.target.value }))} className={fieldClass} /></label>
                <label className="text-xs font-bold text-ink-600">Narx (qo‘lda o‘zgartirish mumkin)<input type="number" min="0" step="1000" inputMode="numeric" value={form.finalPrice === "" ? automaticPrice : form.finalPrice} onChange={(event) => setForm((current: any) => ({ ...current, finalPrice: event.target.value }))} className={`${fieldClass} font-bold`} /></label>
                <label className="text-xs font-bold text-ink-600 sm:col-span-2">Izoh<textarea value={form.referralNote} onChange={(event) => setForm((current: any) => ({ ...current, referralNote: event.target.value }))} className={`${fieldClass} h-auto py-3`} rows={2} /></label>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-ink-100/70 p-1.5"><button type="button" onClick={() => setForm((current: any) => ({ ...current, paymentMethod: "CASH" }))} className={`rounded-xl px-4 py-3 text-sm font-bold ${form.paymentMethod === "CASH" ? "bg-white shadow-sm ring-1 ring-line" : "text-ink-400"}`}>Naqd</button><button type="button" onClick={() => setForm((current: any) => ({ ...current, paymentMethod: "CARD" }))} className={`rounded-xl px-4 py-3 text-sm font-bold ${form.paymentMethod === "CARD" ? "bg-white shadow-sm ring-1 ring-line" : "text-ink-400"}`}>Karta</button></div>
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 text-amber-700"><Users className="h-5 w-5" /></span><div><b className="block text-sm">Oilaviy qabul</b><span className="text-xs text-ink-400">2-bemordan boshlab 10% chegirma.</span></div></div>{familyGroupId ? <button type="button" onClick={stopFamily} className="rounded-xl border bg-white px-4 py-2 text-sm font-bold">Guruhni yakunlash</button> : <button type="button" onClick={startFamily} className="rounded-xl bg-amber-200 px-4 py-2 text-sm font-bold text-amber-900">Oilaviy guruh boshlash</button>}</div>{familyGroupId ? <div className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm text-amber-800"><BadgePercent className="h-4 w-4" /><b>{familyCount} ta bemor qo‘shildi.</b></div> : null}</div>
              <button type="button" disabled={creating || !form.doctorId} onClick={() => void createQueue()} className="mt-4 w-full rounded-xl bg-primary-400 px-5 py-3.5 font-bold text-ink-950 transition hover:bg-primary-500 disabled:cursor-not-allowed disabled:opacity-40">{creating ? "Saqlanmoqda..." : "Offline qabulni saqlash"}</button>
            </section>
          ) : null}
        </div>
      </section>
    </div>,
    document.body,
  );
}
