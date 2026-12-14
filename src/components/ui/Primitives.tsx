import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { EventCategory, SimEvent } from '../../sim';

export function PanelCard({
  title,
  subtitle,
  badge,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4 md:p-5 shadow-xl shadow-black/30 backdrop-blur-sm ${className}`}
    >
      {(title || badge) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && (
              <h3 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                {title}
              </h3>
            )}
            {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          </div>
          {badge}
        </div>
      )}
      {children}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-rose-600 to-orange-500 text-white hover:from-rose-500 hover:to-orange-400 border-rose-400/30 shadow-lg shadow-rose-950/40',
  secondary:
    'bg-slate-800/90 text-slate-100 hover:bg-slate-700/90 border-slate-700',
  emerald:
    'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border-emerald-500/40',
  amber:
    'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border-amber-500/40',
  rose:
    'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border-rose-500/40',
  sky:
    'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 border-sky-500/40',
  violet:
    'bg-violet-500/15 text-violet-300 hover:bg-violet-500/25 border-violet-500/40',
};

export function ActionButton({
  variant = 'secondary',
  icon,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs md:text-sm font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

export function StatusPill({
  color = 'slate',
  children,
}: {
  color?: 'slate' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    slate: 'bg-slate-800 text-slate-300 border-slate-700',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    rose: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    sky: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    violet: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${styles[color]}`}
    >
      {children}
    </span>
  );
}

export function MetricTile({
  label,
  value,
  hint,
  accent = 'text-slate-100',
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className={`mt-1 font-mono text-lg md:text-xl font-bold ${accent}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-slate-400">{hint}</div>}
    </div>
  );
}

const EVENT_COLORS: Record<EventCategory, string> = {
  HTTP: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  MVCC: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  STORAGE: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  SHARD: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  SYNC: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  CONFLICT: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  VIEW: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
  FAULT: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
};

export function EventLogPanel({
  events,
  activeFilter,
  onFilterChange,
}: {
  events: SimEvent[];
  activeFilter: EventCategory | 'ALL';
  onFilterChange: (cat: EventCategory | 'ALL') => void;
}) {
  const categories: Array<EventCategory | 'ALL'> = [
    'ALL',
    'HTTP',
    'SHARD',
    'STORAGE',
    'SYNC',
    'CONFLICT',
    'MVCC',
    'VIEW',
    'FAULT',
  ];

  const filtered =
    activeFilter === 'ALL'
      ? events
      : events.filter((e) => e.category === activeFilter);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onFilterChange(cat)}
            className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] font-bold transition ${
              activeFilter === cat
                ? 'border-rose-400/70 bg-rose-500/20 text-rose-200'
                : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-500">
            No events matching filter <span className="font-mono">{activeFilter}</span>.
          </div>
        ) : (
          filtered.map((evt) => (
            <div
              key={evt.id}
              className="rounded-xl border border-slate-800/80 bg-slate-950/75 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] text-slate-500">{evt.time}</span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${EVENT_COLORS[evt.category]}`}
                >
                  {evt.category}
                </span>
                <span className="font-semibold text-slate-100">{evt.title}</span>
              </div>
              <p className="mt-1 font-mono text-[11px] leading-relaxed text-slate-400">
                {evt.detail}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
