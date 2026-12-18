import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Loader2, X, AlertTriangle, Inbox, Star, CalendarDays, MapPin, Users, Clock, Leaf, GraduationCap, HeartPulse, PawPrint,
  Utensils, Siren, Palette, Baby, HandHeart, Sparkles, Building2, Search, Sprout, Briefcase,
} from 'lucide-react';
import { fmtDate, fmtTime } from '../lib/api.js';

export const cx = (...a) => a.filter(Boolean).join(' ');

export function Spinner({ className = 'h-5 w-5' }) { return <Loader2 className={cx('animate-spin', className)} aria-label="Loading" />; }

export function PageLoader({ label = 'Loading...' }) {
  return <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-slate-500"><Spinner className="h-8 w-8 text-teal-500" /><p className="text-sm">{label}</p></div>;
}
export function Skeleton({ className = 'h-24' }) { return <div className={cx('skeleton rounded-2xl', className)} />; }
export function CardsSkeleton({ n = 4, className = 'h-28' }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className={className} />)}</div>;
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-8 text-center" role="alert">
      <AlertTriangle className="h-8 w-8 text-rose-500" />
      <p className="font-medium text-slate-800 dark:text-white">{error?.message || 'Something went wrong'}</p>
      {onRetry && <button className="btn-outline btn-sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}
export function Empty({ title = 'Nothing here yet', hint, action, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-white/15">
      <Icon className="h-9 w-9 text-slate-300 dark:text-slate-600" />
      <p className="font-semibold text-slate-700 dark:text-slate-200">{title}</p>
      {hint && <p className="max-w-sm text-sm text-slate-500">{hint}</p>}
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3 animate-fadeUp">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div>
      {label && <label className="label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs font-medium text-rose-600" role="alert">{error}</p>}
    </div>
  );
}

const TONES = {
  teal: 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200',
  navy: 'bg-navy-100 text-navy-800 dark:bg-white/10 dark:text-slate-200',
  green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  red: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  slate: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  sky: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
};
export function Badge({ tone = 'slate', children, className }) { return <span className={cx('badge', TONES[tone], className)}>{children}</span>; }

const STATUS_TONE = {
  approved: 'green', confirmed: 'green', completed: 'slate', upcoming: 'teal', ongoing: 'sky', pending: 'amber', waitlisted: 'amber', more_documents: 'amber',
  rejected: 'red', cancelled: 'red', suspended: 'red', active: 'green', submitted: 'sky', resubmitted: 'sky', reactivated: 'green',
};
export function StatusBadge({ status }) {
  const s = String(status || '').toLowerCase();
  return <Badge tone={STATUS_TONE[s] || 'slate'} className="capitalize">{s.replace('_', ' ')}</Badge>;
}

export function Stat({ icon: Icon, label, value, hint, tone = 'teal', onClick, to }) {
  const inner = (
    <>
      <div className={cx('mb-3 flex h-10 w-10 items-center justify-center rounded-xl', tone === 'teal' ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300' : tone === 'amber' ? 'bg-amber-500/15 text-amber-600' : tone === 'red' ? 'bg-rose-500/15 text-rose-600' : tone === 'green' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-navy-500/15 text-navy-600 dark:text-navy-200')}>
        {Icon && <Icon className="h-5 w-5" />}
      </div>
      <p className="text-2xl font-extrabold text-navy-900 dark:text-white">{value ?? '-'}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </>
  );
  const cls = 'card block p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-lg animate-fadeUp';
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  if (onClick) return <button onClick={onClick} className={cx(cls, 'w-full')}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

export function Section({ title, action, children, className }) {
  return (
    <section className={cx('card p-5', className)}>
      {(title || action) && <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-base font-bold">{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

export function Modal({ open, onClose, title, children, wide, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm" onClick={onClose} />
      <div className={cx('relative flex max-h-[92vh] w-full animate-fadeUp flex-col rounded-t-2xl bg-white shadow-2xl dark:bg-navy-900 sm:rounded-2xl', wide ? 'sm:max-w-4xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-white/10">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ open, title, message, confirmLabel = 'Confirm', danger, onConfirm, onClose, busy }) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} disabled={busy} onClick={onConfirm}>{busy && <Spinner className="h-4 w-4" />}{confirmLabel}</button></>}>
      <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
    </Modal>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search...', className }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input className="input pl-9" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cx('whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium transition', value === t.value ? 'bg-white text-navy-900 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-white')}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 text-xs dark:bg-white/10">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Stars({ value = 0, onChange, size = 'h-5 w-5' }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="inline-flex" role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} onMouseEnter={() => onChange && setHover(n)} onMouseLeave={() => setHover(0)}
          className={cx(onChange ? 'cursor-pointer' : 'cursor-default')} aria-label={`${n} star${n > 1 ? 's' : ''}`}>
          <Star className={cx(size, (hover || Math.round(value)) >= n ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600')} />
        </button>
      ))}
    </div>
  );
}

export function ProgressRing({ value, size = 84, label }) {
  const r = 34, c = 2 * Math.PI * r, off = c - (Math.min(100, value) / 100) * c;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 80 80" className="-rotate-90" width={size} height={size}>
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className="stroke-slate-200 dark:stroke-white/10" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} className="stroke-teal-500 transition-all duration-700" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-lg font-extrabold">{value}%</span>{label && <span className="text-[10px] text-slate-500">{label}</span>}</div>
    </div>
  );
}

export function Avatar({ name = '?', src, className = 'h-10 w-10' }) {
  if (src) return <img src={src} alt="" className={cx('rounded-full object-cover', className)} />;
  const ini = name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return <div className={cx('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-navy-600 text-sm font-bold text-white', className)}>{ini}</div>;
}

export const CATEGORY_STYLE = {
  Education: { icon: GraduationCap, grad: 'from-sky-500 to-navy-700' },
  Healthcare: { icon: HeartPulse, grad: 'from-rose-500 to-navy-700' },
  Environment: { icon: Leaf, grad: 'from-emerald-500 to-teal-700' },
  'Animal Welfare': { icon: PawPrint, grad: 'from-amber-500 to-navy-700' },
  'Disaster Relief': { icon: Siren, grad: 'from-orange-500 to-navy-800' },
  'Food & Hunger': { icon: Utensils, grad: 'from-yellow-500 to-teal-700' },
  'Women Empowerment': { icon: Sparkles, grad: 'from-fuchsia-500 to-navy-700' },
  'Child Welfare': { icon: Baby, grad: 'from-pink-500 to-navy-700' },
  'Elder Care': { icon: HandHeart, grad: 'from-indigo-500 to-teal-700' },
  'Arts & Culture': { icon: Palette, grad: 'from-violet-500 to-navy-700' },
  'Community Development': { icon: Building2, grad: 'from-teal-500 to-navy-700' },
};
export const catStyle = (c) => CATEGORY_STYLE[c] || { icon: Sprout, grad: 'from-teal-500 to-navy-700' };

export function Banner({ src, category, className = 'h-36' }) {
  const { icon: Icon, grad } = catStyle(category);
  if (src) return <img src={src} alt="" loading="lazy" className={cx('w-full object-cover', className)} />;
  return (
    <div className={cx('relative flex w-full items-center justify-center overflow-hidden bg-gradient-to-br', grad, className)}>
      <Icon className="h-14 w-14 text-white/80" />
      <div className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
      <div className="absolute -bottom-8 -left-4 h-24 w-24 rounded-full bg-white/10" />
    </div>
  );
}

export function EventCard({ event: e, to }) {
  const full = e.is_full;
  const mine = e.my_registration;
  return (
    <Link to={to || `/events/${e.id}`} className="card group flex flex-col overflow-hidden transition duration-200 hover:-translate-y-1 hover:shadow-xl animate-fadeUp">
      <div className="relative">
        <Banner src={e.banner} category={e.category} className="h-36 transition duration-500 group-hover:scale-[1.03]" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Badge tone="navy" className="bg-white/90 text-navy-800 backdrop-blur">{e.category}</Badge>
        </div>
        <div className="absolute right-3 top-3"><StatusBadge status={e.status} /></div>
        {e.match_score !== undefined && <div className="absolute bottom-3 right-3"><Badge tone="teal" className="bg-teal-500 text-white"><Sparkles className="h-3 w-3" />{e.match_score}% match</Badge></div>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-medium text-teal-600 dark:text-teal-300">{e.ngo_name}</p>
        <h3 className="line-clamp-2 text-base font-bold leading-snug">{e.title}</h3>
        <div className="mt-auto space-y-1 pt-2 text-xs text-slate-500 dark:text-slate-400">
          <p className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{fmtDate(e.start_at, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtTime(e.start_at)}</p>
          <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{e.venue}, {e.city}{e.distance_km != null && ` · ${Math.round(e.distance_km)} km`}</p>
          <p className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{e.filled_slots}/{e.total_slots} spots filled</p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {mine ? <StatusBadge status={mine.status} /> : e.registration_open ? (full ? <Badge tone="amber">Waitlist open</Badge> : <Badge tone="green">Open</Badge>) : null}
          {e.why && <span className="line-clamp-1 text-xs text-slate-400" title={e.why}>{e.best_role}</span>}
        </div>
      </div>
    </Link>
  );
}

export function Table({ head, children, empty }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 dark:divide-white/10">
        <thead><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100 dark:divide-white/5">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}

export function Chips({ items = [], tone = 'teal' }) {
  return <div className="flex flex-wrap gap-1.5">{items.map((s) => <Badge key={s} tone={tone}>{s}</Badge>)}</div>;
}
export const DUR = (h) => (h < 1 ? `${h * 60} min` : `${h} hr${h > 1 ? 's' : ''}`);
export { Briefcase, Clock };
