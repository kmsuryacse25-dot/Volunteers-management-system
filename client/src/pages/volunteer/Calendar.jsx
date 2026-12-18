import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ErrorBox, PageHeader, PageLoader, Section, cx } from '../../components/ui.jsx';
import { useFetch } from '../../lib/ctx.jsx';
import { fmtDate, fmtTime, toDate } from '../../lib/api.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export default function VolCalendar() {
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [selected, setSelected] = useState(null);
  const { data, loading, error, reload } = useFetch('/events');

  const byDay = useMemo(() => {
    const m = {};
    (data || []).filter((e) => e.status !== 'Cancelled').forEach((e) => { (m[key(toDate(e.start_at))] ||= []).push(e); });
    return m;
  }, [data]);

  if (loading) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  const first = cursor.getDay();
  const total = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1))];
  const today = key(new Date());
  const move = (n) => { setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1)); setSelected(null); };
  const sel = selected ? byDay[key(selected)] || [] : [];

  return (
    <div>
      <PageHeader title="Event calendar" subtitle="Teal dots are events you are registered for." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Section className="lg:col-span-2" title={cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
          action={<div className="flex gap-1"><button className="btn-ghost btn-sm" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
            <button className="btn-ghost btn-sm" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }}>Today</button>
            <button className="btn-ghost btn-sm" onClick={() => move(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></button></div>}>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">{DAYS.map((d) => <div key={d} className="py-2">{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const ev = byDay[key(d)] || [];
              const isSel = selected && key(selected) === key(d);
              return (
                <button key={i} onClick={() => setSelected(d)} className={cx('flex min-h-[3.5rem] flex-col items-center rounded-xl border p-1.5 text-sm transition sm:min-h-[4.5rem]',
                  isSel ? 'border-teal-500 bg-teal-50 dark:bg-teal-500/10' : 'border-transparent hover:bg-slate-100 dark:hover:bg-white/5', key(d) === today && 'ring-1 ring-teal-400')}>
                  <span className="font-medium">{d.getDate()}</span>
                  <span className="mt-1 flex flex-wrap justify-center gap-0.5">{ev.slice(0, 3).map((e) => <i key={e.id} className={cx('h-1.5 w-1.5 rounded-full', e.my_registration ? 'bg-teal-500' : 'bg-navy-300')} />)}</span>
                </button>
              );
            })}
          </div>
        </Section>
        <Section title={selected ? fmtDate(selected) : 'Select a day'}>
          {!selected ? <p className="text-sm text-slate-500">Choose a date to see events.</p> : !sel.length ? <p className="text-sm text-slate-500">No events on this day.</p> : (
            <ul className="space-y-3">{sel.map((e) => (
              <li key={e.id}><Link to={`/events/${e.id}`} className="block rounded-xl border border-slate-200 p-3 transition hover:border-teal-500 dark:border-white/10">
                <p className="font-semibold">{e.title}</p><p className="text-xs text-slate-500">{fmtTime(e.start_at)} · {e.venue}</p>{e.my_registration && <p className="mt-1 text-xs font-medium capitalize text-teal-600">You: {e.my_registration.status}</p>}</Link></li>))}</ul>
          )}
        </Section>
      </div>
    </div>
  );
}
