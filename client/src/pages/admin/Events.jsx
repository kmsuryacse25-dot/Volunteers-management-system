import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Empty, ErrorBox, PageHeader, PageLoader, SearchBox, StatusBadge, Table, Tabs } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { download, fmtDateTime } from '../../lib/api.js';

export default function AdminEvents() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/admin/events');
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const rows = data.filter((e) => (tab === 'all' || e.status.toLowerCase() === tab) && `${e.title} ${e.ngo_name} ${e.city}`.toLowerCase().includes(q.toLowerCase()));
  const n = (s) => data.filter((e) => e.status.toLowerCase() === s).length;
  return (
    <div>
      <PageHeader title="All events" subtitle="Every event on the platform." actions={<button className="btn-outline" onClick={() => download('/admin/reports/platform.csv', 'platform-report.csv').catch((e) => toast.error(e.message))}><Download className="h-4 w-4" />Platform report</button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All', count: data.length }, { value: 'upcoming', label: 'Upcoming', count: n('upcoming') }, { value: 'ongoing', label: 'Ongoing', count: n('ongoing') }, { value: 'completed', label: 'Completed', count: n('completed') }, { value: 'cancelled', label: 'Cancelled', count: n('cancelled') }]} />
        <SearchBox value={q} onChange={setQ} placeholder="Search events or NGOs" className="ml-auto w-full sm:w-64" />
      </div>
      <div className="card">{rows.length === 0 ? <div className="p-6"><Empty title="No events" /></div> : (
        <Table head={['Event', 'NGO', 'When', 'Registrations', 'Status']}>{rows.map((e) => (
          <tr key={e.id}><td className="td"><Link to={`/events/${e.id}`} className="font-semibold hover:text-teal-600">{e.title}</Link><p className="text-xs text-slate-500">{e.category} · {e.city}</p></td><td className="td">{e.ngo_name}</td><td className="td whitespace-nowrap text-xs">{fmtDateTime(e.start_at)}</td><td className="td">{e.registrations}</td><td className="td"><StatusBadge status={e.status} /></td></tr>))}</Table>)}</div>
    </div>
  );
}
