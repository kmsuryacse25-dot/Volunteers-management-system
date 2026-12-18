import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Building2, CalendarDays, Clock, Download, Hourglass, ShieldCheck, ShieldX, Users, ClipboardList } from 'lucide-react';
import { Badge, CardsSkeleton, Empty, ErrorBox, PageHeader, Section, Stat, StatusBadge } from '../../components/ui.jsx';
import { ChartTip, monthLabel } from '../volunteer/Dashboard.jsx';
import { useFetch } from '../../lib/ctx.jsx';
import { download, timeAgo } from '../../lib/api.js';

const PIE = { approved: '#0FA3A3', pending: '#F59E0B', rejected: '#E11D48', suspended: '#64748B', more_documents: '#7F9DCB' };

export default function AdminDashboard() {
  const { data: d, loading, error, reload } = useFetch('/admin/dashboard');
  if (loading) return <CardsSkeleton n={4} />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const c = d.cards;
  return (
    <div className="space-y-6">
      <PageHeader title="Platform overview" subtitle="Everything happening across VolunteerHub."
        actions={<button className="btn-outline" onClick={() => download('/admin/reports/platform.csv', 'platform-report.csv')}><Download className="h-4 w-4" />Platform report</button>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Building2} label="Registered NGOs" value={c.total_ngos} to="/admin/verification" />
        <Stat icon={Hourglass} label="Pending approvals" value={c.pending} tone="amber" to="/admin/verification" />
        <Stat icon={ShieldCheck} label="Approved NGOs" value={c.approved} tone="green" to="/admin/verification" />
        <Stat icon={ShieldX} label="Rejected NGOs" value={c.rejected} tone="red" to="/admin/verification" />
        <Stat icon={Users} label="Volunteers" value={c.volunteers} tone="navy" to="/admin/volunteers" />
        <Stat icon={CalendarDays} label="Total events" value={c.events} to="/admin/events" hint={`${c.upcoming_events} upcoming`} />
        <Stat icon={ClipboardList} label="Registrations" value={c.registrations} tone="navy" />
        <Stat icon={Clock} label="Volunteer hours" value={c.volunteer_hours} tone="green" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Platform activity" className="lg:col-span-2">
          <div className="h-72"><ResponsiveContainer><AreaChart data={d.activity.map((a) => ({ ...a, label: monthLabel(a.month) }))}>
            <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0FA3A3" stopOpacity={0.5} /><stop offset="95%" stopColor="#0FA3A3" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} /><XAxis dataKey="label" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={30} /><Tooltip {...ChartTip} /><Legend />
            <Area type="monotone" dataKey="registrations" name="Registrations" stroke="#0FA3A3" fill="url(#g1)" strokeWidth={2} /><Area type="monotone" dataKey="users" name="New users" stroke="#1F3F6E" fill="none" strokeWidth={2} /><Area type="monotone" dataKey="events" name="New events" stroke="#F59E0B" fill="none" strokeWidth={2} />
          </AreaChart></ResponsiveContainer></div>
        </Section>
        <Section title="NGO status">
          <div className="h-52"><ResponsiveContainer><PieChart><Pie data={d.ngo_status} dataKey="count" nameKey="status" innerRadius={45} outerRadius={80} paddingAngle={3}>{d.ngo_status.map((s) => <Cell key={s.status} fill={PIE[s.status] || '#94A3B8'} />)}</Pie><Tooltip {...ChartTip} /></PieChart></ResponsiveContainer></div>
          <div className="flex flex-wrap justify-center gap-2 text-xs">{d.ngo_status.map((s) => <span key={s.status} className="flex items-center gap-1 capitalize"><i className="h-2 w-2 rounded-full" style={{ background: PIE[s.status] }} />{s.status.replace('_', ' ')} ({s.count})</span>)}</div>
        </Section>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Events by category"><div className="h-60"><ResponsiveContainer><BarChart data={d.events_by_category} layout="vertical" margin={{ left: 20 }}><XAxis type="number" hide /><YAxis type="category" dataKey="category" width={120} fontSize={11} tickLine={false} axisLine={false} /><Tooltip {...ChartTip} /><Bar dataKey="count" fill="#0FA3A3" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div></Section>
        <Section title="Pending verification requests" action={<Link to="/admin/verification" className="text-sm text-teal-600 hover:underline">Review</Link>}>
          {d.recent_requests.length ? <ul className="divide-y divide-slate-100 dark:divide-white/10">{d.recent_requests.map((n) => <li key={n.id}><Link to={`/admin/verification?open=${n.id}`} className="flex items-center justify-between py-2.5 hover:text-teal-600"><span><b className="text-sm">{n.name}</b><br /><span className="text-xs text-slate-500">{n.city} · {timeAgo(`${n.created_at.replace(' ', 'T')}Z`)}</span></span><StatusBadge status={n.status} /></Link></li>)}</ul> : <Empty title="No pending requests" />}
        </Section>
        <Section title="Recent registrations"><ul className="divide-y divide-slate-100 dark:divide-white/10">{d.recent_registrations.map((u) => <li key={u.unique_id} className="flex items-center justify-between py-2.5 text-sm"><span><b>{u.name}</b><br /><span className="text-xs text-slate-500">{u.unique_id}</span></span><Badge tone={u.role === 'ngo_admin' ? 'navy' : 'teal'}>{u.role === 'ngo_admin' ? 'NGO' : 'Volunteer'}</Badge></li>)}</ul></Section>
      </div>
    </div>
  );
}
