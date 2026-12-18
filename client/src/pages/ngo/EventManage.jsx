import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, CheckCheck, Copy, Download, ExternalLink, Pencil, QrCode, RotateCcw, Sparkles, Trash2, UserPlus, Wand2 } from 'lucide-react';
import NgoGate from '../../components/NgoGate.jsx';
import { Avatar, Badge, Chips, Confirm, DUR, Empty, ErrorBox, Modal, PageHeader, PageLoader, Section, Spinner, Stat, StatusBadge, Table, Tabs, cx } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api, download, fmtDateTime, fmtTime } from '../../lib/api.js';
import { CalendarDays, Users, UserCheck, Hourglass } from 'lucide-react';

function Registrations({ event, onChange }) {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(`/events/${event.id}/registrations`);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(null);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const rows = data.filter((r) => filter === 'all' || r.status === filter);
  const set = async (r, status, role_id) => {
    setBusy(r.id);
    try { await api(`/events/registrations/${r.id}`, { method: 'PATCH', body: { status, role_id: role_id ?? r.role_id } }); toast.success(`Marked ${status}`); reload(); onChange(); } catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };
  const counts = (s) => data.filter((r) => r.status === s).length;
  return (
    <div className="space-y-4">
      <Tabs value={filter} onChange={setFilter} tabs={[{ value: 'all', label: 'All', count: data.length }, { value: 'pending', label: 'Pending', count: counts('pending') }, { value: 'confirmed', label: 'Confirmed', count: counts('confirmed') }, { value: 'waitlisted', label: 'Waitlisted', count: counts('waitlisted') }, { value: 'rejected', label: 'Rejected', count: counts('rejected') }]} />
      <div className="card">
        {rows.length === 0 ? <div className="p-6"><Empty title="No registrations" /></div> : (
          <Table head={['Volunteer', 'Role', 'Skills', 'Status', 'Actions']}>{rows.map((r) => (
            <tr key={r.id}>
              <td className="td"><div className="flex items-center gap-3"><Avatar name={r.name} className="h-9 w-9" /><div><p className="font-semibold">{r.name}</p><p className="text-xs text-slate-500">{r.unique_id} · {r.city || '-'} · {r.total_hours}h total</p>{r.note && <p className="text-xs italic text-slate-400">"{r.note}"</p>}</div></div></td>
              <td className="td"><select className="input !w-40 !py-1.5 text-xs" value={r.role_id} disabled={r.status === 'cancelled' || !!r.attended} onChange={(e) => set(r, r.status, Number(e.target.value))} aria-label="Role">{event.roles.map((ro) => <option key={ro.id} value={ro.id}>{ro.title}</option>)}</select></td>
              <td className="td max-w-[14rem]"><Chips items={r.skills.slice(0, 4).map((s) => s.skill)} tone="navy" /></td>
              <td className="td"><StatusBadge status={r.status} />{r.attended && <Badge tone="teal" className="ml-1">Present</Badge>}</td>
              <td className="td whitespace-nowrap">{busy === r.id ? <Spinner className="h-4 w-4" /> : r.status === 'cancelled' ? <span className="text-xs text-slate-400">Cancelled</span> : (<>
                {r.status !== 'confirmed' && <button className="btn-teal btn-sm mr-1" onClick={() => set(r, 'confirmed')}>Approve</button>}
                {r.status !== 'waitlisted' && r.status !== 'rejected' && <button className="btn-outline btn-sm mr-1" onClick={() => set(r, 'waitlisted')}>Waitlist</button>}
                {r.status !== 'rejected' && <button className="btn-ghost btn-sm text-rose-600" onClick={() => set(r, 'rejected')}>Reject</button>}</>)}</td>
            </tr>))}</Table>
        )}
      </div>
    </div>
  );
}

function Allocation({ event, onChange }) {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(`/events/${event.id}/ai/allocations`);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState('');
  const [picker, setPicker] = useState(null);
  const [cands, setCands] = useState(null);
  const view = res || data;
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  const run = async (key, fn, ok) => {
    setBusy(key);
    try { const r = await fn(); setRes(r); if (ok) toast.success(typeof ok === 'function' ? ok(r) : ok); onChange(); } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };
  const generate = () => run('gen', () => api(`/events/${event.id}/ai/allocate`, { method: 'POST' }), (r) => `${r.summary.assigned} volunteers matched`);
  const approve = () => run('apply', () => api(`/events/${event.id}/ai/approve`, { method: 'POST', body: {} }), (r) => `${r.applied} volunteers confirmed and notified`);
  const move = (a, role_id) => run(`m${a.id}`, () => api(`/events/${event.id}/ai/allocations/${a.id}`, { method: 'PUT', body: { role_id } }), 'Allocation changed');
  const remove = (a) => run(`d${a.id}`, () => api(`/events/${event.id}/ai/allocations/${a.id}`, { method: 'DELETE' }), 'Removed');
  const openPicker = async (role) => {
    setPicker(role); setCands(null);
    try { setCands(await api(`/events/${event.id}/ai/candidates?role_id=${role.id}`)); } catch (e) { toast.error(e.message); setPicker(null); }
  };
  const assign = async (c) => { await run(`a${c.volunteer_id}`, () => api(`/events/${event.id}/ai/assign`, { method: 'POST', body: { volunteer_id: c.volunteer_id, role_id: picker.id } }), `${c.name} assigned`); setPicker(null); };
  const suggested = view.allocations.filter((a) => a.status === 'suggested').length;

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-navy-800 to-teal-700 p-5 text-white">
        <div><p className="flex items-center gap-2 font-bold"><Sparkles className="h-5 w-5 text-teal-200" />Smart volunteer allocation</p>
          <p className="text-sm text-navy-100">Matches registered volunteers to roles by skills, interests, experience, availability and distance. Overlapping events are avoided.</p></div>
        <div className="flex gap-2"><button className="btn bg-white text-navy-900 hover:bg-teal-50" onClick={generate} disabled={!!busy}>{busy === 'gen' ? <Spinner className="h-4 w-4" /> : <Wand2 className="h-4 w-4" />}Generate matches</button>
          {suggested > 0 && <button className="btn-teal" onClick={approve} disabled={!!busy}>{busy === 'apply' ? <Spinner className="h-4 w-4" /> : <CheckCheck className="h-4 w-4" />}Approve all ({suggested})</button>}</div>
      </div>
      {res?.summary?.unassignable?.length > 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">{res.summary.unassignable.length} volunteer(s) could not be placed: {res.summary.unassignable.map((u) => u.name).join(', ')}.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {view.roles.map((role) => {
          const al = view.allocations.filter((a) => a.role_id === role.id);
          return (
            <Section key={role.id} title={role.title} action={<Badge tone={role.allocated ? 'green' : 'amber'}>{role.allocated} assigned</Badge>}>
              {role.skills.length > 0 && <div className="mb-3"><Chips items={role.skills} tone="navy" /></div>}
              {al.length === 0 ? <p className="text-sm text-slate-500">No one assigned yet.</p> : (
                <ul className="space-y-3">{al.map((a) => (
                  <li key={a.id} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2"><Avatar name={a.name} className="h-8 w-8" /><div><p className="text-sm font-semibold">{a.name}</p><p className="text-xs text-slate-500">{a.unique_id}</p></div></div>
                      <div className="flex items-center gap-1.5"><Badge tone={a.score >= 75 ? 'green' : a.score >= 50 ? 'teal' : 'amber'}>{a.score}%</Badge><StatusBadge status={a.status} />{a.source === 'manual' && <Badge tone="sky">Manual</Badge>}</div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full bg-teal-500" style={{ width: `${a.score}%` }} /></div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300"><b>Why:</b> {a.reason}</p>
                    {a.status === 'suggested' && (
                      <div className="mt-2 flex items-center gap-2"><select className="input !w-44 !py-1 text-xs" value={a.role_id} onChange={(e) => move(a, Number(e.target.value))} aria-label="Move to role">{view.roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select>
                        <button className="btn-ghost btn-sm text-rose-600" onClick={() => remove(a)} aria-label="Remove allocation"><Trash2 className="h-4 w-4" /></button></div>)}
                  </li>))}</ul>)}
              <button className="btn-outline btn-sm mt-3" onClick={() => openPicker(role)}><UserPlus className="h-4 w-4" />Find candidates</button>
            </Section>);
        })}
      </div>
      {view.unassigned.length > 0 && <Section title={`Not yet allocated (${view.unassigned.length})`}><div className="flex flex-wrap gap-2">{view.unassigned.map((u) => <Badge key={u.volunteer_id} tone="slate">{u.name}</Badge>)}</div></Section>}

      <Modal open={!!picker} onClose={() => setPicker(null)} title={`Best candidates for ${picker?.title || ''}`} wide>
        {!cands ? <PageLoader /> : cands.length === 0 ? <Empty title="No eligible candidates" /> : (
          <ul className="space-y-3">{cands.map((c) => (
            <li key={c.volunteer_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-white/10">
              <div className="min-w-0 flex-1"><p className="font-semibold">{c.name} <Badge tone={c.score >= 75 ? 'green' : 'teal'}>{c.score}% match</Badge> {c.registered && <Badge tone="sky">Registered</Badge>}</p><p className="text-xs text-slate-600 dark:text-slate-300">{c.reason}</p></div>
              <button className="btn-teal btn-sm" onClick={() => assign(c)}>Assign</button></li>))}</ul>)}
      </Modal>
    </div>
  );
}

function Attendance({ event }) {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(`/events/${event.id}/attendance`);
  const [qr, setQr] = useState(null);
  const [showQr, setShowQr] = useState(false);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const present = data.filter((x) => x.present).length;
  const mark = async (v, p) => { try { await api(`/events/${event.id}/attendance/manual`, { method: 'POST', body: { volunteer_id: v.volunteer_id, present: p } }); reload(); } catch (e) { toast.error(e.message); } };
  const openQr = async () => { setShowQr(true); if (!qr) try { setQr(await api(`/events/${event.id}/qr`)); } catch (e) { toast.error(e.message); setShowQr(false); } };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600 dark:text-slate-300">{present} of {data.length} confirmed volunteers present</p>
        <div className="flex gap-2"><button className="btn-primary" onClick={openQr}><QrCode className="h-4 w-4" />Show check-in QR</button><button className="btn-outline" onClick={() => download(`/events/${event.id}/report.csv`, `event-${event.id}-participation.csv`)}><Download className="h-4 w-4" />Report (CSV)</button></div></div>
      <div className="card">{data.length === 0 ? <div className="p-6"><Empty title="No confirmed volunteers" hint="Approve registrations first." /></div> : (
        <Table head={['Volunteer', 'Role', 'Checked in', 'Hours', '']}>{data.map((v) => (
          <tr key={v.volunteer_id}><td className="td"><p className="font-semibold">{v.name}</p><p className="text-xs text-slate-500">{v.unique_id}</p></td><td className="td">{v.role_title}</td>
            <td className="td">{v.present ? <span className="text-teal-600">{fmtTime(`${v.checked_in_at.replace(' ', 'T')}Z`)} · {v.method}</span> : <span className="text-slate-400">Not yet</span>}</td><td className="td">{v.present ? v.hours : '-'}</td>
            <td className="td text-right">{v.present ? <button className="btn-ghost btn-sm" onClick={() => mark(v, false)}>Undo</button> : <button className="btn-teal btn-sm" onClick={() => mark(v, true)}>Mark present</button>}</td></tr>))}</Table>)}</div>
      <Modal open={showQr} onClose={() => setShowQr(false)} title="Attendance QR code">
        {!qr ? <PageLoader /> : <div className="flex flex-col items-center gap-3 text-center"><img src={qr.qr} alt="Check-in QR code" className="h-64 w-64 rounded-xl border" /><p className="text-sm text-slate-500">Volunteers scan this with their phone. Check-in opens 1 hour before the start.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(qr.url).then(() => toast.success('Check-in link copied')).catch(() => toast.error('Could not copy link')); }}><Copy className="h-4 w-4" />Copy link</button>
            <a href={qr.url} className="btn-outline btn-sm" target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />Open link</a>
          </div></div>}
      </Modal>
    </div>
  );
}

function Body() {
  const { id } = useParams();
  const toast = useToast();
  const { data: e, loading, error, reload } = useFetch(`/events/${id}`);
  const [tab, setTab] = useState('regs');
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !e) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  const doAction = async () => {
    setBusy(true);
    try { const r = await api(`/events/${e.id}/status`, { method: 'PATCH', body: { action } }); toast.success(r.message); reload(); } catch (err) { toast.error(err.message); } finally { setBusy(false); setAction(null); }
  };
  const closed = e.status === 'Completed' || e.status === 'Cancelled';
  const CONFIRM = { cancel: ['Cancel this event?', 'All registered volunteers will be notified.'], complete: ['Mark event as completed?', 'Certificates are issued to everyone marked present.'], reopen: ['Reopen event?', 'The event becomes visible for registration again.'] };

  return (
    <div className="space-y-6">
      <Link to="/ngo/events" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-teal-600"><ArrowLeft className="h-4 w-4" />All events</Link>
      <PageHeader title={e.title} subtitle={`${fmtDateTime(e.start_at)} · ${DUR(e.duration_hours)} · ${e.venue}, ${e.city}`}
        actions={<>
          <StatusBadge status={e.status} />
          <Link to={`/events/${e.id}`} className="btn-outline btn-sm"><ExternalLink className="h-4 w-4" />Public view</Link>
          {!closed && <Link to={`/ngo/events/${e.id}/edit`} className="btn-outline btn-sm"><Pencil className="h-4 w-4" />Edit</Link>}
          {e.status === 'Cancelled' && <button className="btn-outline btn-sm" onClick={() => setAction('reopen')}><RotateCcw className="h-4 w-4" />Reopen</button>}
          {['Ongoing'].includes(e.status) || (e.status === 'Upcoming' && new Date(e.start_at) <= new Date()) ? <button className="btn-teal btn-sm" onClick={() => setAction('complete')}><CheckCheck className="h-4 w-4" />Complete</button> : null}
          {!closed && <button className="btn-danger btn-sm" onClick={() => setAction('cancel')}><Ban className="h-4 w-4" />Cancel event</button>}
        </>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={CalendarDays} label="Roles" value={e.roles.length} tone="navy" />
        <Stat icon={Users} label="Spots filled" value={`${e.filled_slots}/${e.total_slots}`} />
        <Stat icon={UserCheck} label="Confirmed" value={e.roles.reduce((a, r) => a + r.confirmed, 0)} tone="green" />
        <Stat icon={Hourglass} label="Waitlisted" value={e.roles.reduce((a, r) => a + r.waitlisted, 0)} tone="amber" />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'regs', label: 'Registrations' }, { value: 'ai', label: 'AI allocation' }, { value: 'att', label: 'Attendance & QR' }]} />
      <div className={cx('animate-fadeUp')} key={tab}>
        {tab === 'regs' && <Registrations event={e} onChange={reload} />}
        {tab === 'ai' && <Allocation event={e} onChange={reload} />}
        {tab === 'att' && <Attendance event={e} />}
      </div>
      <Confirm open={!!action} title={CONFIRM[action]?.[0]} message={CONFIRM[action]?.[1]} danger={action === 'cancel'} busy={busy} onConfirm={doAction} onClose={() => setAction(null)} confirmLabel="Yes, continue" />
    </div>
  );
}
export default function NgoEventManage() { return <NgoGate><Body /></NgoGate>; }
