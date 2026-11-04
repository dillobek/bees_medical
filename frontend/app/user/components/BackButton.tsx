import { ChevronLeft } from 'lucide-react';

interface BackButtonProps {
  onBack: () => void;
  lang?: 'UZ' | 'RU';
}

export default function BackButton({ onBack, lang }: BackButtonProps) {
  return (
    <button
      onClick={onBack}
      className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-[17px] font-medium text-[#f7b500] transition active:bg-[#fff7df] dark:active:bg-[#f7b500]/15"
    >
      <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
      <span>
        {lang === 'UZ' ? 'Orqaga' : lang === 'RU' ? 'Назад' : 'Back'}
      </span>
    </button>
  );
}
