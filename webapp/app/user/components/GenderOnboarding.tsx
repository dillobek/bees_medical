'use client';
import { useState } from 'react';
import { UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { updateUserGender } from '../../../lib/api';

export default function GenderOnboarding({ user, lang, onDone }: { user:any; lang:'UZ'|'RU'; onDone:(user:any)=>void }) {
  const [gender,setGender]=useState<'MALE'|'FEMALE'|''>(''); const [saving,setSaving]=useState(false);
  const save=async()=>{if(!gender)return toast.error(lang==='UZ'?'Jinsni tanlang':'Выберите пол');setSaving(true);try{const {data}=await updateUserGender(user.id,gender);onDone({...user,...data,gender});toast.success(lang==='UZ'?'Saqlandi':'Сохранено')}catch{toast.error(lang==='UZ'?'Saqlanmadi':'Не удалось сохранить')}finally{setSaving(false)}};
  return <main className="grid min-h-[var(--tg-viewport-height,100dvh)] place-items-center bg-white p-5"><section className="w-full max-w-sm rounded-[28px] border border-slate-200 p-6 text-center shadow-sm"><div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-amber-100 text-amber-600"><UserRound className="h-8 w-8"/></div><h1 className="mt-5 text-2xl font-black">{lang==='UZ'?'Jinsni tanlang':'Выберите пол'}</h1><p className="mt-2 text-sm text-slate-500">{lang==='UZ'?'WebApp’dan foydalanishni davom ettirish uchun ma’lumotni to‘ldiring.':'Заполните данные, чтобы продолжить использование WebApp.'}</p><div className="mt-6 grid grid-cols-2 gap-3"><button onClick={()=>setGender('MALE')} className={`rounded-2xl border p-4 font-bold ${gender==='MALE'?'border-amber-400 bg-amber-50':'border-slate-200'}`}>{lang==='UZ'?'Erkak':'Мужчина'}</button><button onClick={()=>setGender('FEMALE')} className={`rounded-2xl border p-4 font-bold ${gender==='FEMALE'?'border-amber-400 bg-amber-50':'border-slate-200'}`}>{lang==='UZ'?'Ayol':'Женщина'}</button></div><button disabled={!gender||saving} onClick={()=>void save()} className="mt-5 h-12 w-full rounded-2xl bg-amber-400 font-bold text-slate-950 disabled:opacity-40">{saving?'...':lang==='UZ'?'Davom etish':'Продолжить'}</button></section></main>;
}
