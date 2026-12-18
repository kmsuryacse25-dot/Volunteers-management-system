import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarCheck, CalendarClock, CalendarX, Clock, ClipboardCheck, Hourglass, PlusCircle, UserCheck, Users } from 'lucide-react';
import NgoGate from '../../components/NgoGate.jsx';
import { CardsSkeleton, Empty, ErrorBox, PageHeader, Section, Stat, StatusBadge, Table } from '../../components/ui.jsx';
import { ChartTip, monthLabel } from '../volunteer/Dashboard.jsx';
import { useFetch } from '../../lib/ctx.jsx';
import { timeAgo } from '../../lib/api.js';

function Body() {
  const { data: d, loading, error, reload } = useFetch('/ngos/me/dashboard');
  if (loading) return <CardsSkeleton n={4} />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const c = d.cards;
  const short = (s) => (s.length > 14 ? `${s.slice(0, 13)}…` : s);
  return (
    <div className="space-y-6">
      <PageHeader title={d.ngo.name} subtitle={`NGO ID ${d.ngo.ngo_code} · ${d.rating?.avg ? `${d.rating.avg} ★ from ${d.rating.count} reviews` : 'No reviews yet'}`}
        actions={<Link to="/ngo/events/new" className="btn-primary"><PlusCircle className="h-4 w-4" />Create event</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={CalendarCheck} label="Total events" value={c.total_events} to="/ngo/events" />
        <Stat icon={CalendarClock} label="Upcoming / ongoing" value={c.upcoming} tone="navy" to="/ngo/events" />
        <Stat icon={ClipboardCheck} label="Completed" value={c.completed} tone="green" to="/ngo/events" />
        <Stat icon={CalendarX} label="Cancelled" value={c.cancelled} tone="red" to="/ngo/events" />
        <Stat icon={Users} label="Registered volunteers" value={c.volunteers} />
        <Stat icon={Hourglass} label="Pending approvals" value={c.pending_approvals} tone="amber" to="/ngo/events" />
        <Stat icon={UserCheck} label="Attendance records" value={c.attendance_records} tone="green" />
        <Stat icon={Clock} label="Volunteer hours" value={c.volunteer_hours} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Event-wise volunteers">
          {d.event_stats.length ? <div className="h-72"><ResponsiveContainer><BarChart data={d.event_stats.map((e) => ({ ...e, name: short(e.title) }))}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} /><XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={60} fontSize={11} /><YAxis tickLine={false} axisLine={false} width={30} />
            <Tooltip {...ChartTip} /><Legend /><Bar dataKey="registered" name="Registered" fill="#7F9DCB" radius={[6, 6, 0, 0]} /><Bar dataKey="confirmed" name="Confirmed" fill="#0FA3A3" radius={[6, 6, 0, 0]} /><Bar dataKey="attended" name="Attended" fill="#1F3F6E" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div> : <Empty title="No events yet" />}
        </Section>
        <Section title="Role-wise allocation (open events)">
          {d.role_stats.length ? <div className="h-72"><ResponsiveContainer><BarChart data={d.role_stats} layout="vertical" margin={{ left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.2} /><XAxis type="number" tickLine={false} axisLine={false} /><YAxis type="category" dataKey="role" tickLine={false} axisLine={false} width={110} fontSize={11} />
            <Tooltip {...ChartTip} /><Legend /><Bar dataKey="registered" name="Registered" fill="#B3C7E5" radius={[0, 6, 6, 0]} /><Bar dataKey="confirmed" name="Confirmed" fill="#0FA3A3" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div> : <Empty title="No open roles" />}
        </Section>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Registrations per month">
          {d.monthly_registrations.length ? <div className="h-56"><ResponsiveContainer><LineChart data={d.monthly_registrations.map((m) => ({ ...m, label: monthLabel(m.month) }))}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} /><XAxis dataKey="label" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={30} /><Tooltip {...ChartTip} />
            <Line type="monotone" dataKey="registrations" stroke="#0FA3A3" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer></div> : <Empty title="No data" />}
        </Section>
        <Section title="Recent registrations" className="lg:col-span-2">
          {d.recent_registrations.length ? <Table head={['Volunteer', 'Event', 'Role', 'Status', 'When']}>{d.recent_registrations.map((r) => (
            <tr key={r.id}><td className="td font-medium">{r.volunteer}</td><td className="td">{r.event}</td><td className="td">{r.role}</td><td className="td"><StatusBadge status={r.status} /></td><td className="td text-xs text-slate-500">{timeAgo(`${r.created_at.replace(' ', 'T')}Z`)}</td></tr>))}</Table> : <Empty title="No registrations yet" />}
        </Section>
      </div>
    </div>
  );
}

export default function NgoDashboard() { return <NgoGate><Body /></NgoGate>; }
