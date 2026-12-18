import { useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import NgoGate from '../../components/NgoGate.jsx';
import { Empty, ErrorBox, Modal, PageHeader, PageLoader, Section, Spinner, Stars } from '../../components/ui.jsx';
import { ChartTip } from '../volunteer/Dashboard.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api, fmtDate } from '../../lib/api.js';

function Body() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/feedback/ngo');
  const [target, setTarget] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const dist = [1, 2, 3, 4, 5].map((r) => ({ star: `${r}★`, count: data.distribution.find((d) => d.rating === r)?.count || 0 }));
  const submit = async () => {
    setBusy(true);
    try { await api('/feedback/volunteer', { method: 'POST', body: { event_id: target.event_id, volunteer_id: target.volunteer_id, rating, comment } }); toast.success('Feedback saved'); setTarget(null); setComment(''); setRating(5); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Reviews & feedback" subtitle="What volunteers say about you, and your feedback on them." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Overall rating"><p className="text-5xl font-extrabold">{data.summary.avg ?? '-'}</p><Stars value={data.summary.avg || 0} /><p className="mt-1 text-sm text-slate-500">{data.summary.count} reviews</p>
          <div className="mt-4 h-32"><ResponsiveContainer><BarChart data={dist}><XAxis dataKey="star" tickLine={false} axisLine={false} /><YAxis hide allowDecimals={false} /><Tooltip {...ChartTip} /><Bar dataKey="count" fill="#0FA3A3" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></Section>
        <Section title="Volunteer reviews" className="lg:col-span-2">
          {data.reviews.length === 0 ? <Empty title="No reviews yet" hint="Volunteers can review events they attended." /> : (
            <ul className="max-h-96 space-y-4 overflow-y-auto">{data.reviews.map((r, i) => <li key={i} className="border-b border-slate-100 pb-3 last:border-0 dark:border-white/10"><div className="flex items-center justify-between"><Stars value={r.rating} size="h-4 w-4" /><span className="text-xs text-slate-400">{fmtDate(`${r.created_at.replace(' ', 'T')}Z`)}</span></div>
              {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}<p className="text-xs text-slate-500">{r.reviewer} · {r.event}</p></li>)}</ul>)}
        </Section>
      </div>
      <Section title="Rate your volunteers">
        {data.to_rate.length === 0 ? <Empty title="All caught up" hint="Volunteers who attended your events will appear here." /> : (
          <ul className="divide-y divide-slate-100 dark:divide-white/10">{data.to_rate.map((v) => (
            <li key={`${v.event_id}-${v.volunteer_id}`} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="font-semibold">{v.volunteer}</p><p className="text-xs text-slate-500">{v.event} · {v.hours}h</p></div><button className="btn-teal btn-sm" onClick={() => setTarget(v)}>Give feedback</button></li>))}</ul>)}
      </Section>
      <Modal open={!!target} onClose={() => setTarget(null)} title={`Feedback for ${target?.volunteer || ''}`}
        footer={<><button className="btn-outline" onClick={() => setTarget(null)}>Cancel</button><button className="btn-primary" onClick={submit} disabled={busy}>{busy && <Spinner className="h-4 w-4" />}Submit</button></>}>
        <Stars value={rating} onChange={setRating} size="h-8 w-8" /><textarea className="input mt-4" rows={3} maxLength={600} placeholder="Comments (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      </Modal>
    </div>
  );
}
export default function NgoFeedback() { return <NgoGate><Body /></NgoGate>; }
