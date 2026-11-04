import { ArrowLeft } from 'lucide-react';

interface BackButtonProps {
  onBack: () => void;
  label?: string;
  color?: string;
}

export default function BackButton({ onBack, label, color = 'text-ink-600 hover:text-ink-950' }: BackButtonProps) {
  return (
    <button
      onClick={onBack}
      className={`ring-focus mb-4 inline-flex items-center gap-2 rounded-full border border-transparent px-3 py-1.5 -ml-3 transition-all duration-150 hover:border-ink-100 hover:bg-ink-50 ${color}`}
    >
      <ArrowLeft className="h-4 w-4" />
      <span className="text-sm font-semibold">{label || 'Orqaga'}</span>
    </button>
  );
}
