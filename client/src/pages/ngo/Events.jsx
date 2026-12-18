import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, PlusCircle, Settings, Trash2 } from 'lucide-react';
import NgoGate from '../../components/NgoGate.jsx';
import { Banner, Confirm, Empty, ErrorBox, PageHeader, PageLoader, SearchBox, StatusBadge, Table, Tabs } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api, fmtDateTime } from '../../lib/api.js';

function Body() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/events?mine=1');
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const rows = data.filter((e) => (tab === 'all' || e.status.toLowerCase() === tab) && e.title.toLowerCase().includes(q.toLowerCase()));
  const count = (s) => data.filter((e) => e.status.toLowerCase() === s).length;
  const remove = async () => {
    setBusy(true);
    try { await api(`/events/${del.id}`, { method: 'DELETE' }); toast.success('Event deleted'); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); setDel(null); }
  };
  return (
    <div>
      <PageHeader title="My events" subtitle="Create, edit and manage your events." actions={<Link to="/ngo/events/new" className="btn-primary"><PlusCircle className="h-4 w-4" />Create event</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All', count: data.length }, { value: 'upcoming', label: 'Upcoming', count: count('upcoming') }, { value: 'ongoing', label: 'Ongoing', count: count('ongoing') }, { value: 'completed', label: 'Completed', count: count('completed') }, { value: 'cancelled', label: 'Cancelled', count: count('cancelled') }]} />
        <SearchBox value={q} onChange={setQ} placeholder="Search events" className="ml-auto w-full sm:w-64" />
      </div>
      <div className="card">
        {rows.length === 0 ? <div className="p-6"><Empty title="No events" action={<Link to="/ngo/events/new" className="btn-primary btn-sm">Create your first event</Link>} /></div> : (
          <Table head={['Event', 'When', 'Volunteers', 'Status', '']}>{rows.map((e) => (
            <tr key={e.id}>
              <td className="td"><div className="flex items-center gap-3"><Banner src={e.banner} category={e.category} className="h-10 w-14 shrink-0 rounded-lg" /><div><Link to={`/ngo/events/${e.id}`} className="font-semibold hover:text-teal-600">{e.title}</Link><p className="text-xs text-slate-500">{e.category} · {e.city}</p></div></div></td>
              <td className="td whitespace-nowrap text-xs">{fmtDateTime(e.start_at)}</td>
              <td className="td">{e.filled_slots}/{e.total_slots}</td>
              <td className="td"><StatusBadge status={e.status} /></td>
              <td className="td whitespace-nowrap text-right">
                <Link to={`/ngo/events/${e.id}`} className="btn-ghost btn-sm" aria-label="Manage"><Settings className="h-4 w-4" /></Link>
                {!['Completed', 'Cancelled'].includes(e.status) && <Link to={`/ngo/events/${e.id}/edit`} className="btn-ghost btn-sm" aria-label="Edit"><Pencil className="h-4 w-4" /></Link>}
                <button className="btn-ghost btn-sm text-rose-600" onClick={() => setDel(e)} aria-label="Delete"><Trash2 className="h-4 w-4" /></button></td>
            </tr>))}</Table>
        )}
      </div>
      <Confirm open={!!del} title="Delete event?" message={`"${del?.title}" will be removed and registered volunteers notified. Events with attendance cannot be deleted.`} confirmLabel="Delete" danger busy={busy} onConfirm={remove} onClose={() => setDel(null)} />
    </div>
  );
}
export default function NgoEvents() { return <NgoGate><Body /></NgoGate>; }
