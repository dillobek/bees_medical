import Image from "next/image";
import { Globe, ChevronLeft } from "lucide-react";

interface LangPageProps {
  onSelect: (lang: "UZ" | "RU") => void;
  onBack?: () => void;
}

export default function LangPage({ onSelect, onBack }: LangPageProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-blue-50 to-cyan-100">
      <div className="card max-w-sm w-full text-center">
        {onBack && (
          <button
            onClick={onBack}
            className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-[17px] font-medium text-[#f7b500] transition active:bg-[#fff7df]"
          >
            <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
            <span>Orqaga</span>
          </button>
        )}

        <div className="flex justify-center mb-4">
          <div className="overflow-hidden w-[400px] h-[150px]">
            <Image
              src="/bees-medical-logo.png"
              alt="Bee's medical"
              width={534}
              height={338}
              className="h-full w-full object-contain"
              priority
            />
          </div>
        </div>
        <h1 className="text-2xl font-bold mb-2">Bees</h1>
        <p className="text-gray-500 mb-6">{"Тилни танланг / Выберите язык"}</p>
        <div className="space-y-3">
          <button
            onClick={() => onSelect("UZ")}
            className="btn-primary w-full flex items-center justify-center gap-2"
          >
            <Globe className="w-5 h-5" /> {"O'zbek tili"}
          </button>
          <button
            onClick={() => onSelect("RU")}
            className="w-full py-3 rounded-lg border border-gray-300 font-medium hover:bg-gray-50 transition flex items-center justify-center gap-2"
          >
            <Globe className="w-5 h-5" /> {"Русский язык"}
          </button>
        </div>
      </div>
    </div>
  );
}
