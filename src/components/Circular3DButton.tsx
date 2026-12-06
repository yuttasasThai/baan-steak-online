import React from 'react';

export type Circle3DTone =
  | 'emerald'
  | 'red'
  | 'amber'
  | 'obsidian'
  | 'teal'
  | 'gold'
  | 'rose'
  | 'crimson'
  | 'indigo'
  | 'sky'
  | 'pearl';

export const CIRCLE_3D_TONE_CLASSES: Record<Circle3DTone, string> = {
  emerald:
    'bg-gradient-to-b from-emerald-300 via-emerald-500 to-emerald-700 text-white border border-emerald-300/60 shadow-[inset_0_2px_2px_rgba(255,255,255,0.7),inset_0_-3px_4px_rgba(0,0,0,0.22),0_4px_0_#047857,0_7px_14px_rgba(16,185,129,0.28)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.25),0_1px_0_#047857]',
  red:
    'bg-gradient-to-b from-rose-300 via-red-500 to-red-700 text-white border border-rose-300/50 shadow-[inset_0_2px_2px_rgba(255,255,255,0.65),inset_0_-3px_4px_rgba(0,0,0,0.24),0_4px_0_#991b1b,0_7px_14px_rgba(220,38,38,0.28)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.25),0_1px_0_#991b1b]',
  amber:
    'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 text-stone-950 border border-amber-100/80 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),inset_0_-3px_4px_rgba(0,0,0,0.18),0_4px_0_#b45309,0_7px_14px_rgba(245,158,11,0.25)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.2),0_1px_0_#b45309]',
  obsidian:
    'bg-gradient-to-b from-stone-600 via-stone-800 to-stone-950 text-amber-300 border border-stone-500/50 shadow-[inset_0_2px_2px_rgba(255,255,255,0.35),inset_0_-3px_4px_rgba(0,0,0,0.45),0_4px_0_#1c1917,0_7px_14px_rgba(28,25,23,0.3)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.4),0_1px_0_#1c1917]',
  teal:
    'bg-gradient-to-b from-teal-300 via-teal-500 to-emerald-700 text-white border border-teal-200/60 shadow-[inset_0_2px_2px_rgba(255,255,255,0.7),inset_0_-3px_4px_rgba(0,0,0,0.22),0_4px_0_#0f766e,0_7px_14px_rgba(13,148,136,0.28)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.25),0_1px_0_#0f766e]',
  gold:
    'bg-gradient-to-b from-yellow-100 via-amber-300 to-orange-500 text-stone-950 border border-yellow-100/80 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),inset_0_-3px_4px_rgba(0,0,0,0.18),0_4px_0_#c2410c,0_7px_14px_rgba(249,115,22,0.24)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.2),0_1px_0_#c2410c]',
  rose:
    'bg-gradient-to-b from-rose-200 via-rose-400 to-rose-600 text-white border border-rose-200/70 shadow-[inset_0_2px_2px_rgba(255,255,255,0.7),inset_0_-3px_4px_rgba(0,0,0,0.2),0_4px_0_#be123c,0_7px_14px_rgba(225,29,72,0.22)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.22),0_1px_0_#be123c]',
  crimson:
    'bg-gradient-to-b from-red-400 via-rose-600 to-rose-800 text-white border border-red-300/50 shadow-[inset_0_2px_2px_rgba(255,255,255,0.55),inset_0_-3px_4px_rgba(0,0,0,0.3),0_4px_0_#881337,0_7px_14px_rgba(159,18,57,0.26)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.3),0_1px_0_#881337]',
  indigo:
    'bg-gradient-to-b from-indigo-300 via-indigo-500 to-indigo-700 text-white border border-indigo-200/60 shadow-[inset_0_2px_2px_rgba(255,255,255,0.68),inset_0_-3px_4px_rgba(0,0,0,0.22),0_4px_0_#3730a3,0_7px_14px_rgba(79,70,229,0.28)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.26),0_1px_0_#3730a3]',
  sky:
    'bg-gradient-to-b from-sky-300 via-sky-500 to-blue-700 text-white border border-sky-200/70 shadow-[inset_0_2px_2px_rgba(255,255,255,0.72),inset_0_-3px_4px_rgba(0,0,0,0.22),0_4px_0_#1d4ed8,0_7px_14px_rgba(37,99,235,0.26)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.26),0_1px_0_#1d4ed8]',
  pearl:
    'bg-gradient-to-b from-white via-stone-100 to-stone-200 text-stone-700 border border-stone-300/90 shadow-[inset_0_2px_2px_rgba(255,255,255,0.95),inset_0_-2px_3px_rgba(0,0,0,0.1),0_4px_0_#a8a29e,0_6px_12px_rgba(0,0,0,0.1)] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.12),0_1px_0_#a8a29e]',
};

export interface Circular3DButtonProps {
  icon: React.ReactNode;
  label: string;
  title?: string;
  tone: Circle3DTone;
  onClick: () => void;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  badge?: number | string;
  active?: boolean;
  className?: string;
}

export const Circular3DButton: React.FC<Circular3DButtonProps> = ({
  icon,
  label,
  title,
  tone,
  onClick,
  disabled = false,
  size = 'md',
  badge,
  active = false,
  className = '',
}) => {
  const circleSizeClass =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'lg'
      ? 'w-11 h-11 sm:w-12 sm:h-12'
      : 'w-10 h-10';

  const activeRingClass = active
    ? 'ring-2 ring-offset-2 ring-red-500 scale-105'
    : '';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      aria-label={title || label}
      className={`group inline-flex flex-col items-center justify-start gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none ${className}`}
    >
      <span className="relative inline-flex">
        <span
          className={`${circleSizeClass} rounded-full flex items-center justify-center transition-all duration-150 group-hover:brightness-105 group-active:translate-y-[3px] ${CIRCLE_3D_TONE_CLASSES[tone]} ${activeRingClass}`}
        >
          {icon}
        </span>
        {badge !== undefined && badge !== null && (
          <span
            className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums border border-white shadow-xs ${
              active
                ? 'bg-red-600 text-white'
                : 'bg-stone-900 text-white'
            }`}
          >
            {badge}
          </span>
        )}
      </span>
      <span
        className={`text-[10px] leading-tight text-center whitespace-nowrap ${
          active ? 'font-black text-stone-950' : 'font-bold text-stone-700'
        }`}
      >
        {label}
      </span>
    </button>
  );
};
