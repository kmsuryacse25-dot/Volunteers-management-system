import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Award, CalendarCheck, Clock, Sparkles, CheckCircle2, Hash, Download } from 'lucide-react';
import { Badge, CardsSkeleton, Chips, Empty, ErrorBox, EventCard, PageHeader, ProgressRing, Section, Stat, StatusBadge } from '../../components/ui.jsx';
import { useFetch } from '../../lib/ctx.jsx';
import { download, fmtDate, fmtTime } from '../../lib/api.js';

const COLORS = ['#0FA3A3', '#1F3F6E', '#5ACFCF', '#7F9DCB', '#B3C7E5', '#0B8585'];
export const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });

export const ChartTip = { contentStyle: { borderRadius: 12, border: 'none', boxShadow: '0 8px 24px rgba(11,31,58,.18)' } };

export default function VolDashboard() {
  const { data: d, loading, error, reload } = useFetch('/volunteers/me/dashboard');
  if (loading) return <CardsSkeleton n={4} />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const p = d.profile;
  const sc = d.status_counts;
  return (
    <div className="space-y-6">
      <PageHeader title="Your dashboard" subtitle="Your impact at a glance."
        actions={<button className="btn-outline" onClick={() => download('/volunteers/me/report.csv', 'my-participation.csv')}><Download className="h-4 w-4" />Participation report</button>} />

      <div className="card flex flex-wrap items-center gap-6 bg-gradient-to-r from-navy-800 to-navy-600 p-6 text-white">
        <ProgressRing value={p.completion} label="profile" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm text-navy-200"><Hash className="h-4 w-4" />Volunteer ID</p>
          <p className="font-display text-2xl font-extrabold tracking-wide">{p.unique_id}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{p.skills.slice(0, 6).map((s) => <Badge key={s.id} className="bg-white/15 text-white">{s.skill}</Badge>)}{p.skills.length === 0 && <span className="text-sm text-navy-200">No skills yet</span>}</div>
        </div>
        {p.completion < 100 && <Link to="/volunteer/profile" className="btn-teal">Complete profile</Link>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Clock} label="Volunteering hours" value={p.stats.hours} to="/volunteer/registrations" />
        <Stat icon={CheckCircle2} label="Events completed" value={p.stats.events_attended} tone="green" to="/volunteer/registrations" />
        <Stat icon={CalendarCheck} label="Upcoming events" value={d.upcoming.length} tone="navy" to="/volunteer/calendar" />
        <Stat icon={Award} label="Certificates" value={p.stats.certificates} tone="amber" to="/volunteer/certificates" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Hours per month" className="lg:col-span-2">
          {d.monthly_hours.length ? (
            <div className="h-60"><ResponsiveContainer><BarChart data={d.monthly_hours.map((m) => ({ ...m, label: monthLabel(m.month) }))}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} /><XAxis dataKey="label" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={30} />
              <Tooltip {...ChartTip} /><Bar dataKey="hours" fill="#0FA3A3" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>
          ) : <Empty title="No hours yet" hint="Attend your first event to see your impact grow." />}
        </Section>
        <Section title="Causes you support">
          {d.by_category.length ? (
            <div className="h-60"><ResponsiveContainer><PieChart><Pie data={d.by_category} dataKey="count" nameKey="category" innerRadius={50} outerRadius={80} paddingAngle={3}>
              {d.by_category.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip {...ChartTip} /></PieChart></ResponsiveContainer></div>
          ) : <Empty title="Nothing yet" />}
          <div className="mt-2 flex flex-wrap gap-2 text-xs">{d.by_category.map((c, i) => <span key={c.category} className="flex items-center gap-1"><i className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{c.category}</span>)}</div>
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Upcoming registered events" className="lg:col-span-2" action={<Link to="/volunteer/registrations" className="text-sm text-teal-600 hover:underline">View all</Link>}>
          {d.upcoming.length ? <ul className="divide-y divide-slate-100 dark:divide-white/10">{d.upcoming.slice(0, 5).map((r) => (
            <li key={r.registration_id}><Link to={`/events/${r.event_id}`} className="flex items-center justify-between gap-3 py-3 hover:text-teal-600">
              <div className="min-w-0"><p className="truncate font-semibold">{r.title}</p><p className="text-xs text-slate-500">{fmtDate(r.start_at)} · {fmtTime(r.start_at)} · {r.role_title}</p></div><StatusBadge status={r.registration_status} /></Link></li>))}</ul>
            : <Empty title="No upcoming events" action={<Link to="/volunteer/events" className="btn-primary btn-sm">Explore events</Link>} />}
        </Section>
        <Section title="Registration status">
          <div className="space-y-2">{['confirmed', 'pending', 'waitlisted', 'rejected', 'cancelled'].map((s) => <div key={s} className="flex items-center justify-between text-sm"><StatusBadge status={s} /><span className="font-bold">{sc[s] || 0}</span></div>)}</div>
          <h3 className="mb-2 mt-5 text-sm font-bold">Interests</h3>{p.interests.length ? <Chips items={p.interests} tone="navy" /> : <p className="text-sm text-slate-500">None selected</p>}
        </Section>
      </div>

      <Section title="Recommended for you" action={<span className="flex items-center gap-1 text-xs text-teal-600"><Sparkles className="h-3.5 w-3.5" />Based on your skills & interests</span>}>
        {d.recommendations.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{d.recommendations.map((e) => <EventCard key={e.id} event={e} />)}</div>
          : <Empty title="No recommendations yet" hint="Add skills and interests to your profile to get matched." action={<Link to="/volunteer/profile" className="btn-primary btn-sm">Update profile</Link>} />}
      </Section>

      <Section title="Participation history">
        {d.completed.length ? <ul className="divide-y divide-slate-100 dark:divide-white/10">{d.completed.map((r) => (
          <li key={r.registration_id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="font-semibold">{r.title}</p><p className="text-xs text-slate-500">{r.ngo_name} · {r.role_title} · {fmtDate(r.start_at)}</p></div><Badge tone="teal">{r.hours}h</Badge></li>))}</ul>
          : <Empty title="No completed events yet" />}
      </Section>
    </div>
  );
}
