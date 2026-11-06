// import { useState } from "react";
// import Image from "next/image";
// import { Phone, Smartphone } from "lucide-react";
// import toast from "react-hot-toast";
// import { registerUser } from "../../../lib/api";
// import BackButton from "./BackButton";

// interface RegisterPageProps {
//   lang: "UZ" | "RU";
//   onDone: (user: any) => void;
//   onBack?: () => void;
//   tgUser?: any;
// }

// export default function RegisterPage({ lang, onDone, onBack, tgUser }: RegisterPageProps) {
//   const [phone, setPhone] = useState("+998");
//   const [firstName, setFirstName] = useState(tgUser?.first_name || "");
//   const [lastName, setLastName] = useState(tgUser?.last_name || "");
//   const [loading, setLoading] = useState(false);

//   const tr = lang === "UZ"
//     ? { title: "Ro'yxatdan o'tish", fn: "Ism", ln: "Familiya", btn: "Davom etish" }
//     : { title: "Регистрация", fn: "Имя", ln: "Фамилия", btn: "Продолжить" };

//   const handlePhone = (val: string) => {
//     let v = val.replace(/[^0-9+]/g, "");
//     if (!v.startsWith("+998")) v = "+998";
//     if (v.length > 13) v = v.slice(0, 13);
//     setPhone(v);
//   };

//   const submit = async () => {
//     if (phone.length !== 13) return toast.error(lang === "UZ" ? "To'g'ri telefon raqam kiriting" : "Введите правильный номер");
//     setLoading(true);
//     try {
//       const payload: any = { phone, firstName, lastName, language: lang };
//       if (tgUser?.id) payload.telegramId = String(tgUser.id);
//       const { data } = await registerUser(payload);
//       toast.success(lang === "UZ" ? "Muvaffaqiyatli!" : "Успешно!");
//       onDone(data);
//     } catch {
//       toast.error(lang === "UZ" ? "Xatolik yuz berdi" : "Произошла ошибка");
//     }
//     setLoading(false);
//   };

//   return (
//     <div className="min-h-screen bg-white flex items-center justify-center p-5">
//       <div className="w-full max-w-sm">
//         {onBack && <BackButton onBack={onBack} lang={lang} />}

//         <div className="flex justify-center mb-8">
//           <div className="w-[200px] h-[80px] overflow-hidden">
//             <Image src="/logo.jpg" alt="Bees" width={400} height={150} className="w-full h-full object-contain scale-125" />
//           </div>
//         </div>

//         <h2 className="text-xl font-semibold text-black mb-1">{tr.title}</h2>
//         <p className="text-sm text-gray-400 mb-6">Bees Healthcare</p>

//         {tgUser && (
//           <div className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2.5 mb-4 text-sm text-black">
//             <Smartphone className="w-4 h-4 text-gray-400 flex-shrink-0" />
//             <span className="text-gray-600">Telegram: {tgUser.first_name} {tgUser.last_name || ""}</span>
//           </div>
//         )}

//         <div className="space-y-3">
//           <div className="relative">
//             <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
//             <input
//               value={phone} onChange={e => handlePhone(e.target.value)}
//               placeholder="+998XXXXXXXXX"
//               className="w-full h-11 pl-10 pr-4 rounded-xl border border-gray-200 bg-white text-black text-sm outline-none focus:border-gray-400 transition"
//             />
//           </div>
//           <input
//             value={firstName} onChange={e => setFirstName(e.target.value)}
//             placeholder={tr.fn}
//             className="w-full h-11 px-4 rounded-xl border border-gray-200 bg-white text-black text-sm outline-none focus:border-gray-400 transition"
//           />
//           <input
//             value={lastName} onChange={e => setLastName(e.target.value)}
//             placeholder={tr.ln}
//             className="w-full h-11 px-4 rounded-xl border border-gray-200 bg-white text-black text-sm outline-none focus:border-gray-400 transition"
//           />
//           <button
//             onClick={submit} disabled={loading}
//             className="w-full h-11 rounded-xl bg-yellow-400 text-black text-sm font-semibold transition hover:bg-yellow-300 disabled:opacity-50"
//           >
//             {loading ? "..." : tr.btn}
//           </button>
//         </div>
//       </div>
//     </div>
//   );
// }

import { useState } from "react";
import Image from "next/image";
import { Phone, Smartphone } from "lucide-react";
import toast from "react-hot-toast";
import { registerUser } from "../../../lib/api";
import BackButton from "./BackButton";

interface RegisterPageProps {
  lang: "UZ" | "RU";
  onDone: (user: any) => void;
  onBack?: () => void;
  tgUser?: any;
}

export default function RegisterPage({ lang, onDone, onBack, tgUser }: RegisterPageProps) {
  const [phone, setPhone] = useState("+998");
  const [firstName, setFirstName] = useState(tgUser?.first_name || "");
  const [lastName, setLastName] = useState(tgUser?.last_name || "");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "">("");
  const [loading, setLoading] = useState(false);

  const tr = lang === "UZ"
    ? { title: "Ro'yxatdan o'tish", fn: "Ism", ln: "Familiya", btn: "Davom etish" }
    : { title: "Регистрация", fn: "Имя", ln: "Фамилия", btn: "Продолжить" };

  const handlePhone = (val: string) => {
    let v = val.replace(/[^0-9+]/g, "");
    if (!v.startsWith("+998")) v = "+998";
    if (v.length > 13) v = v.slice(0, 13);
    setPhone(v);
  };

  const submit = async () => {
    if (phone.length !== 13) return toast.error(lang === "UZ" ? "To'g'ri telefon raqam kiriting" : "Введите правильный номер");
    if (!gender) return toast.error(lang === "UZ" ? "Jinsni tanlang" : "Выберите пол");
    setLoading(true);
    try {
      // Telegram imzolangan initData — server telegramId ni faqat shundan oladi.
      const initData = typeof window !== "undefined" ? (window as any).Telegram?.WebApp?.initData || "" : "";
      if (!initData) {
        toast.error(lang === "UZ" ? "Ilovani Telegram bot orqali oching" : "Откройте приложение через Telegram-бот");
        setLoading(false);
        return;
      }
      const payload: any = { initData, phone, firstName, lastName, language: lang, gender };
      const { data } = await registerUser(payload);
      toast.success(lang === "UZ" ? "Muvaffaqiyatli!" : "Успешно!");
      onDone(data);
    } catch (error: any) {
      const message = error?.response?.data?.message;
      toast.error(typeof message === "string" ? message : (lang === "UZ" ? "Xatolik yuz berdi" : "Произошла ошибка"));
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-5">
      <div className="w-full max-w-sm">
        {onBack && <BackButton onBack={onBack} lang={lang} />}

        <div className="flex justify-center mb-8">
          <div className="w-[200px] h-[80px] overflow-hidden">
            <Image src="/bees-medical-logo.png" alt="Bee's medical" width={534} height={338} className="h-full w-full object-contain" priority />
          </div>
        </div>

        <h2 className="text-xl font-semibold text-black mb-1">{tr.title}</h2>
        <p className="text-sm text-gray-400 mb-6">Bees Healthcare</p>

        {tgUser && (
          <div className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2.5 mb-4 text-sm text-black">
            <Smartphone className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="text-gray-600">Telegram: {tgUser.first_name} {tgUser.last_name || ""}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              value={phone} onChange={e => handlePhone(e.target.value)}
              placeholder="+998XXXXXXXXX"
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-gray-200 bg-white text-black text-sm outline-none focus:border-gray-400 transition"
            />
          </div>
          <input
            value={firstName} onChange={e => setFirstName(e.target.value)}
            placeholder={tr.fn}
            className="w-full h-11 px-4 rounded-xl border border-gray-200 bg-white text-black text-sm outline-none focus:border-gray-400 transition"
          />
          <input
            value={lastName} onChange={e => setLastName(e.target.value)}
            placeholder={tr.ln}
            className="w-full h-11 px-4 rounded-xl border border-gray-200 bg-white text-black text-sm outline-none focus:border-gray-400 transition"
          />
          <div><p className="mb-2 text-sm font-medium text-gray-600">{lang === "UZ" ? "Jinsingiz" : "Ваш пол"}</p><div className="grid grid-cols-2 gap-3"><button type="button" onClick={()=>setGender("MALE")} className={`h-11 rounded-xl border text-sm font-semibold transition ${gender==="MALE"?"border-yellow-400 bg-yellow-50 text-black":"border-gray-200 text-gray-500"}`}>{lang === "UZ" ? "Erkak" : "Мужчина"}</button><button type="button" onClick={()=>setGender("FEMALE")} className={`h-11 rounded-xl border text-sm font-semibold transition ${gender==="FEMALE"?"border-yellow-400 bg-yellow-50 text-black":"border-gray-200 text-gray-500"}`}>{lang === "UZ" ? "Ayol" : "Женщина"}</button></div></div>
          <button
            onClick={submit} disabled={loading}
            className="w-full h-11 rounded-xl bg-yellow-400 text-black text-sm font-semibold transition hover:bg-yellow-300 disabled:opacity-50"
          >
            {loading ? "..." : tr.btn}
          </button>
        </div>
      </div>
    </div>
  );
}
