import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, CheckCircle2, Trash2 } from 'lucide-react';
import { Avatar, Badge, Chips, Confirm, Empty, ErrorBox, Modal, PageHeader, PageLoader, SearchBox, StatusBadge, Table } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api, fmtDate } from '../../lib/api.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const Row = ({ label, children }) => (
  <div><p className="text-xs text-slate-500">{label}</p><p className="text-sm font-medium">{children || '-'}</p></div>
);

function VolunteerDetail({ id, onClose, onChanged }) {
  const toast = useToast();
  const { data: v, loading, reload } = useFetch(id ? `/admin/volunteers/${id}` : null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      if (confirm === 'remove') {
        await api(`/admin/volunteers/${v.id}`, { method: 'DELETE' });
        toast.success(`${v.name} was removed`); setConfirm(null); onChanged(); onClose(); return;
      }
      const status = v.status === 'active' ? 'suspended' : 'active';
      await api(`/admin/users/${v.user_id}/status`, { method: 'PATCH', body: { status } });
      toast.success(`Volunteer ${status}`); setConfirm(null); reload(); onChanged();
    } catch (e) { toast.error(e.message); setConfirm(null); } finally { setBusy(false); }
  };

  return (
    <Modal open={!!id} onClose={onClose} wide title="Volunteer details">
      {loading && !v ? <PageLoader /> : !v ? null : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={v.name} className="h-14 w-14 text-lg" />
            <div className="min-w-0 flex-1"><h3 className="text-xl font-extrabold">{v.name}</h3><p className="text-sm text-slate-500">{v.unique_id} · joined {fmtDate(`${v.created_at.replace(' ', 'T')}Z`)}</p></div>
            <StatusBadge status={v.status} />
          </div>

          <div className="flex flex-wrap gap-2">
            <button className={v.status === 'active' ? 'btn-outline' : 'btn-teal'} onClick={() => setConfirm('status')}>
              {v.status === 'active' ? <><Ban className="h-4 w-4" />Suspend</> : <><CheckCircle2 className="h-4 w-4" />Reactivate</>}
            </button>
            <button className="btn-danger" onClick={() => setConfirm('remove')}><Trash2 className="h-4 w-4" />Remove</button>
          </div>

          <div className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-white/10">
            <Row label="Email">{v.email}</Row><Row label="Mobile">{v.phone}</Row>
            <Row label="Age">{v.age}</Row><Row label="Gender">{v.gender}</Row>
            <Row label="City">{v.city}</Row><Row label="Address">{v.address}</Row>
            <div className="sm:col-span-2"><Row label="About">{v.bio}</Row></div>
            <div><p className="mb-1 text-xs text-slate-500">Interests</p>{v.interests.length ? <Chips items={v.interests} tone="navy" /> : <p className="text-sm">-</p>}</div>
            <div><p className="mb-1 text-xs text-slate-500">Available days</p><p className="text-sm font-medium">{v.availability.length ? v.availability.map((d) => DAYS[d]).join(', ') : 'Any day'}</p></div>
          </div>

          <div>
            <h4 className="mb-2 font-bold">Skills</h4>
            {v.skills.length ? <div className="flex flex-wrap gap-2">{v.skills.map((s) => <Badge key={s.id} tone={s.level === 'Expert' ? 'green' : s.level === 'Beginner' ? 'slate' : 'teal'}>{s.skill} · {s.level}{s.years > 0 ? ` · ${s.years}y` : ''}</Badge>)}</div> : <p className="text-sm text-slate-500">No skills added</p>}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
            {[['Profile', `${v.completion}%`], ['Events attended', v.stats.events_attended], ['Hours', v.stats.hours], ['Certificates', v.stats.certificates]].map(([l, n]) => (
              <div key={l} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><p className="text-xl font-extrabold">{n}</p><p className="text-xs text-slate-500">{l}</p></div>))}
          </div>

          <div>
            <h4 className="mb-2 font-bold">Registrations</h4>
            {v.registrations.length === 0 ? <p className="text-sm text-slate-500">No registrations yet</p> : (
              <Table head={['Event', 'Role', 'Date', 'Status', 'Hours']}>{v.registrations.map((r, i) => (
                <tr key={i}><td className="td"><Link to={`/events/${r.event_id}`} className="font-medium hover:text-teal-600">{r.title}</Link><p className="text-xs text-slate-500">{r.ngo_name}</p></td>
                  <td className="td">{r.role}</td><td className="td whitespace-nowrap text-xs">{fmtDate(r.start_at)}</td><td className="td"><StatusBadge status={r.status} /></td><td className="td">{r.hours ?? '-'}</td></tr>))}</Table>)}
          </div>
        </div>
      )}
      <Confirm open={!!confirm}
        title={confirm === 'remove' ? 'Remove this volunteer?' : v?.status === 'active' ? 'Suspend volunteer?' : 'Reactivate volunteer?'}
        message={confirm === 'remove' ? `${v?.name} and all their registrations, attendance and certificates will be permanently deleted. This cannot be undone.` : v?.status === 'active' ? `${v?.name} will no longer be able to sign in.` : `${v?.name} will be able to sign in again.`}
        confirmLabel={confirm === 'remove' ? 'Remove permanently' : v?.status === 'active' ? 'Suspend' : 'Reactivate'}
        danger={confirm === 'remove' || v?.status === 'active'} busy={busy} onConfirm={run} onClose={() => setConfirm(null)} />
    </Modal>
  );
}

export default function AdminVolunteers() {
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [open, setOpen] = useState(null);
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, loading, error, reload } = useFetch(`/admin/volunteers${dq ? `?q=${encodeURIComponent(dq)}` : ''}`);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="Volunteers" subtitle={`${data.length} registered volunteers. Click a name to see their details.`} actions={<SearchBox value={q} onChange={setQ} placeholder="Search name, email or ID" className="w-64" />} />
      <div className="card">{data.length === 0 ? <div className="p-6"><Empty title="No volunteers found" /></div> : (
        <Table head={['Volunteer', 'City', 'Skills', 'Events', 'Hours', 'Joined', 'Status']}>{data.map((v) => (
          <tr key={v.id} className="transition hover:bg-slate-50 dark:hover:bg-white/5">
            <td className="td"><button className="flex items-center gap-3 text-left" onClick={() => setOpen(v.id)}><Avatar name={v.name} className="h-9 w-9" /><div><p className="font-semibold text-teal-700 hover:underline dark:text-teal-300">{v.name}</p><p className="text-xs text-slate-500">{v.unique_id} · {v.email}</p></div></button></td>
            <td className="td">{v.city}</td><td className="td">{v.skills}</td><td className="td">{v.events_attended}</td><td className="td">{v.hours}</td>
            <td className="td whitespace-nowrap text-xs">{fmtDate(`${v.created_at.replace(' ', 'T')}Z`)}</td><td className="td"><StatusBadge status={v.status} /></td></tr>))}</Table>)}</div>
      <VolunteerDetail id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </div>
  );
}
