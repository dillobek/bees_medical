import { ReactNode } from 'react';

interface PanelCardProps {
  title: string;
  icon: ReactNode;
  description: string;
  onClick?: () => void;
  className?: string;
}

export default function PanelCard({ title, icon, description, onClick, className = '' }: PanelCardProps) {
  return (
    <div
      onClick={onClick}
      className={`card-hover group cursor-pointer ${className}`}
    >
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 transition-all duration-300 group-hover:scale-105 group-hover:bg-gold-gradient group-hover:text-ink-950">
          {icon}
        </div>
        <h3 className="mb-1 text-lg font-bold text-ink-900">{title}</h3>
        <p className="text-sm text-ink-400">{description}</p>
      </div>
    </div>
  );
}
