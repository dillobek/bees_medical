'use client';

import { useState } from 'react';
import { Stethoscope } from 'lucide-react';

const TONES = ['bg-primary-400 text-[#1e1e1e]', 'bg-[#1e1e1e] text-primary-400', 'bg-white text-[#1e1e1e]'];

/** Shifokor rasmi; rasm ochilmasa (singan havola) — bosh harflar ko'rsatiladi. */
export default function DoctorAvatar({ doctor, index = 0, className = 'h-14 w-14', text = 'text-lg' }: { doctor: any; index?: number; className?: string; text?: string }) {
  const [broken, setBroken] = useState(false);
  const photo = doctor?.photoUrl || doctor?.photo;
  const initials = `${doctor?.firstName?.[0] || ''}${doctor?.lastName?.[0] || ''}`.toUpperCase();
  return (
    <span className={`grid ${className} shrink-0 place-items-center overflow-hidden rounded-[18px_18px_18px_5px] font-bold ${text} ${TONES[index % TONES.length]}`}>
      {photo && !broken ? <img src={photo} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} /> : initials || <Stethoscope className="h-6 w-6" />}
    </span>
  );
}
