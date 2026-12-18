import { useEffect, useState } from 'react';
import { Badge, Empty, ErrorBox, PageHeader, PageLoader, SearchBox, Table } from '../../components/ui.jsx';
import { useFetch } from '../../lib/ctx.jsx';
import { fmtDateTime } from '../../lib/api.js';

const GROUPS = ['', 'ngo', 'event', 'registration', 'ai', 'user', 'document', 'auth'];

export default function AdminLogs() {
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [action, setAction] = useState('');
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  const p = new URLSearchParams(); if (dq) p.set('q', dq); if (action) p.set('action', action);
  const { data, loading, error, reload } = useFetch(`/admin/logs?${p}`);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const tone = (a) => (/reject|suspend|delet|cancel/.test(a) ? 'red' : /approve|reactivat|created|completed/.test(a) ? 'green' : 'slate');
  return (
    <div>
      <PageHeader title="Audit log" subtitle="A record of sensitive actions on the platform." />
      <div className="mb-4 flex flex-wrap gap-3"><SearchBox value={q} onChange={setQ} placeholder="Search actor, action or details" className="min-w-[14rem] flex-1" />
        <select className="input w-48" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Action type">{GROUPS.map((g) => <option key={g} value={g}>{g ? `${g}.*` : 'All actions'}</option>)}</select></div>
      <div className="card">{data.length === 0 ? <div className="p-6"><Empty title="No log entries" /></div> : (
        <Table head={['Time', 'Actor', 'Action', 'Target', 'Details']}>{data.map((l) => (
          <tr key={l.id}><td className="td whitespace-nowrap text-xs">{fmtDateTime(`${l.created_at.replace(' ', 'T')}Z`)}</td><td className="td">{l.actor_name || 'system'}</td>
            <td className="td"><Badge tone={tone(l.action)}>{l.action}</Badge></td><td className="td text-xs">{l.entity || '-'} {l.entity_id ? `#${l.entity_id}` : ''}</td><td className="td max-w-xs truncate text-xs text-slate-500" title={l.details}>{l.details || '-'}</td></tr>))}</Table>)}</div>
    </div>
  );
}
