import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, FileText, Trash2 } from 'lucide-react';
import { Badge, Confirm, Empty, ErrorBox, Modal, PageHeader, PageLoader, SearchBox, Spinner, StatusBadge, Table, Tabs } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api, download, fmtDate, fmtDateTime, previewUrl } from '../../lib/api.js';

const ACTIONS = {
  pending: [['approve', 'Approve', 'btn-teal'], ['more_documents', 'Request documents', 'btn-outline'], ['reject', 'Reject', 'btn-danger']],
  more_documents: [['approve', 'Approve', 'btn-teal'], ['reject', 'Reject', 'btn-danger']],
  rejected: [['approve', 'Approve anyway', 'btn-teal']],
  approved: [['suspend', 'Suspend', 'btn-danger']],
  suspended: [['reactivate', 'Reactivate', 'btn-teal']],
};
const NEEDS = ['reject', 'more_documents', 'suspend'];
const sz = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

function Detail({ id, onClose, onDone }) {
  const toast = useToast();
  const { data: n, loading, reload } = useFetch(id ? `/admin/ngos/${id}` : null);
  const [remarks, setRemarks] = useState('');
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [removing, setRemoving] = useState(false);
  useEffect(() => () => viewer && URL.revokeObjectURL(viewer.url), [viewer]);

  const view = async (d) => { try { const r = await previewUrl(`/ngos/${n.id}/documents/${d.id}/file`); setViewer({ ...r, name: d.original_name }); } catch (e) { toast.error(e.message); } };
  const remove = async () => {
    setBusy(true);
    try { await api(`/admin/ngos/${n.id}`, { method: 'DELETE' }); toast.success(`${n.name} was removed`); setRemoving(false); onDone(); onClose(); } catch (e) { toast.error(e.message); setRemoving(false); } finally { setBusy(false); }
  };
  const decide = async (action) => {
    if (NEEDS.includes(action) && !remarks.trim()) { setPending(action); return toast.error('Add remarks explaining the decision'); }
    setBusy(true);
    try { const r = await api(`/admin/ngos/${n.id}/decision`, { method: 'POST', body: { action, remarks } }); toast.success(r.message); setRemarks(''); setPending(null); reload(); onDone(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={!!id} onClose={onClose} wide title={n ? n.name : 'NGO'}>
      {loading && !n ? <PageLoader /> : !n ? null : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={n.status} /><Badge tone="navy">{n.ngo_code}</Badge><Badge>{n.category}</Badge></div>
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div><p className="text-xs text-slate-500">Admin</p><p>{n.admin_name} · {n.admin_email}</p></div><div><p className="text-xs text-slate-500">Registration number</p><p>{n.registration_number}</p></div>
            <div><p className="text-xs text-slate-500">Contact</p><p>{n.contact_email} · {n.contact_phone}</p></div><div><p className="text-xs text-slate-500">Address</p><p>{n.address}, {n.city}</p></div>
            <div className="sm:col-span-2"><p className="text-xs text-slate-500">Description</p><p>{n.description}</p></div>
          </div>
          <div><h3 className="mb-2 font-bold">Verification documents</h3>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">{n.documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3"><span className="flex items-center gap-2 text-sm"><FileText className="h-4 w-4 text-teal-500" /><b>{d.doc_type}</b><span className="text-xs text-slate-400">{d.original_name} · {sz(d.size)} · {fmtDate(`${d.uploaded_at.replace(' ', 'T')}Z`)}</span></span>
                <span className="flex gap-1"><button className="btn-outline btn-sm" onClick={() => view(d)}><Eye className="h-4 w-4" />Preview</button>
                  <button className="btn-outline btn-sm" onClick={() => download(`/ngos/${n.id}/documents/${d.id}/file?download=1`, d.original_name).catch((e) => toast.error(e.message))}><Download className="h-4 w-4" />Download</button></span></li>))}
              {n.documents.length === 0 && <li className="p-3 text-sm text-slate-500">No documents</li>}</ul></div>
          {ACTIONS[n.status] && (<div><h3 className="mb-2 font-bold">Decision</h3>
            <textarea className={`input ${pending && !remarks ? 'input-error' : ''}`} rows={2} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks (required for reject / request documents / suspend)" />
            <div className="mt-3 flex flex-wrap gap-2">{ACTIONS[n.status].map(([a, label, cls]) => <button key={a} className={cls} disabled={busy} onClick={() => decide(a)}>{busy && <Spinner className="h-4 w-4" />}{label}</button>)}</div></div>)}
          <div className="rounded-xl border border-rose-200 p-4 dark:border-rose-500/30"><h3 className="mb-1 font-bold">Manage NGO</h3>
            <p className="mb-3 text-xs text-slate-500">Suspend hides the NGO and blocks publishing until reactivated. Remove permanently deletes the NGO, its login, events, registrations and documents.</p>
            <div className="flex flex-wrap gap-2">
              {n.status === 'approved' && <button className="btn-outline" disabled={busy} onClick={() => decide('suspend')}>Suspend</button>}
              {n.status === 'suspended' && <button className="btn-teal" disabled={busy} onClick={() => decide('reactivate')}>Reactivate</button>}
              <button className="btn-danger" disabled={busy} onClick={() => setRemoving(true)}><Trash2 className="h-4 w-4" />Remove</button></div></div>
          <Confirm open={removing} title="Remove this NGO?" message={`${n.name}, its admin login, all events, registrations and documents will be permanently deleted. Volunteers registered for its upcoming events will be notified. This cannot be undone.`} confirmLabel="Remove permanently" danger busy={busy} onConfirm={remove} onClose={() => setRemoving(false)} />
          <div><h3 className="mb-2 font-bold">History</h3><ol className="space-y-2 border-l-2 border-slate-200 pl-4 dark:border-white/10">{n.history.map((h) => (
            <li key={h.id} className="text-sm"><StatusBadge status={h.action} /> <span className="text-xs text-slate-400">{fmtDateTime(`${h.created_at.replace(' ', 'T')}Z`)}{h.actor && ` · ${h.actor}`}</span>{h.remarks && <p className="mt-0.5">{h.remarks}</p>}</li>))}</ol></div>
        </div>
      )}
      <Modal open={!!viewer} onClose={() => setViewer(null)} wide title={viewer?.name || 'Document'}>
        {viewer && (viewer.type.startsWith('image/') ? <img src={viewer.url} alt="Document" className="mx-auto max-h-[70vh]" /> : <iframe title="Document preview" src={viewer.url} className="h-[70vh] w-full rounded-lg border" />)}
      </Modal>
    </Modal>
  );
}

export default function AdminVerification() {
  const [sp, setSp] = useSearchParams();
  const [tab, setTab] = useState('pending');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useFetch('/admin/ngos');
  const open = sp.get('open');
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const group = (s) => data.filter((n) => (s === 'pending' ? ['pending', 'more_documents'].includes(n.status) : n.status === s));
  const rows = (tab === 'all' ? data : group(tab)).filter((n) => `${n.name} ${n.ngo_code} ${n.city}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="NGO verification" subtitle="Review documents and decide who can publish events." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'pending', label: 'Pending', count: group('pending').length }, { value: 'approved', label: 'Approved', count: group('approved').length }, { value: 'rejected', label: 'Rejected', count: group('rejected').length }, { value: 'suspended', label: 'Suspended', count: group('suspended').length }, { value: 'all', label: 'All', count: data.length }]} />
        <SearchBox value={q} onChange={setQ} placeholder="Search NGOs" className="ml-auto w-full sm:w-64" />
      </div>
      <div className="card">{rows.length === 0 ? <div className="p-6"><Empty title="Nothing to show" /></div> : (
        <Table head={['NGO', 'Admin', 'Submitted', 'Docs', 'Status', '']}>{rows.map((n) => (
          <tr key={n.id} className="transition hover:bg-slate-50 dark:hover:bg-white/5"><td className="td"><p className="font-semibold">{n.name}</p><p className="text-xs text-slate-500">{n.ngo_code} · {n.category} · {n.city}</p></td>
            <td className="td text-xs">{n.admin_name}<br />{n.admin_email}</td><td className="td whitespace-nowrap text-xs">{fmtDate(`${n.created_at.replace(' ', 'T')}Z`)}</td><td className="td">{n.documents}</td><td className="td"><StatusBadge status={n.status} /></td>
            <td className="td text-right"><button className="btn-primary btn-sm" onClick={() => setSp({ open: n.id })}>Review</button></td></tr>))}</Table>)}</div>
      <Detail id={open} onClose={() => setSp({})} onDone={reload} />
    </div>
  );
}
