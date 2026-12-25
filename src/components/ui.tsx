import { ReactNode, ButtonHTMLAttributes } from 'react';
import { cn } from '../utils/cn';

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('w-full min-w-0 max-w-full rounded-xl border border-line bg-surface', className)}>{children}</section>;
}

export function CardHeader({ title, hint, right }: { title: string; hint?: string; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
      <div className="min-w-0 flex-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{title}</h2>
        {hint && <p className="mt-1 text-[13px] leading-snug text-muted">{hint}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' | 'danger'; size?: 'sm' | 'md' };

export function Btn({ variant = 'ghost', size = 'md', className, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cn(
        'inline-flex min-w-0 max-w-full select-none items-center justify-center gap-1.5 rounded-lg text-center font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none',
        size === 'md' ? 'min-h-[44px] px-4 py-2 text-sm' : 'min-h-[40px] px-3 py-1.5 text-[13px]',
        variant === 'primary' && 'bg-accent text-accent-fg hover:opacity-90',
        variant === 'soft' && 'bg-accent-soft text-accent hover:opacity-80',
        variant === 'ghost' && 'border border-line bg-surface text-fg hover:bg-subtle',
        variant === 'danger' && 'border border-line bg-surface text-danger hover:bg-subtle',
        className,
      )}
    />
  );
}

export function Segmented<T extends string>({
  value, onChange, options, className,
}: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cn('flex w-full min-w-0 flex-wrap gap-0.5 rounded-lg bg-subtle p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-[40px] min-w-0 flex-1 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors',
            value === o.value ? 'bg-surface text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block min-w-0', className)}>
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

export const selectCls =
  'min-h-[44px] w-full min-w-0 max-w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20';

export function Spinner() {
  return <span className="spin inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent" />;
}

export function Icon({ name, className }: { name: 'sun' | 'moon' | 'play' | 'stop' | 'pdf' | 'trash' | 'check' | 'alert' | 'info' | 'back' | 'music' | 'book' | 'clock'; className?: string }) {
  const p: Record<string, ReactNode> = {
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
    play: <path d="M7 4.5v15l12-7.5z" fill="currentColor" />,
    stop: <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />,
    pdf: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 14h6M9 17h4" /></>,
    trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
    alert: <><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18v.5" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
    back: <path d="M15 5l-7 7 7 7" />,
    music: <><path d="M9 18V5l11-2v13" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>,
    book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" className={cn('h-[18px] w-[18px]', className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {p[name]}
    </svg>
  );
}
