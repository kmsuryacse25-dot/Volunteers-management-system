import { useState } from 'react';
import { Clock, FileUp, ShieldAlert, ShieldX, Upload } from 'lucide-react';
import { useAuth, useFetch, useToast } from '../lib/ctx.jsx';
import { api, fmtDateTime, previewUrl } from '../lib/api.js';
import { Badge, Section, Spinner, StatusBadge } from './ui.jsx';

const COPY = {
  pending: { icon: Clock, tone: 'text-amber-500', title: 'Verification in progress', text: 'A Super Admin is reviewing your documents. You will be notified as soon as a decision is made. Until then you cannot publish events.' },
  more_documents: { icon: FileUp, tone: 'text-amber-500', title: 'More documents needed', text: 'The reviewer asked for additional documents. Upload them below to resume review.' },
  rejected: { icon: ShieldX, tone: 'text-rose-500', title: 'Application rejected', text: 'You can upload corrected documents to be reviewed again.' },
  suspended: { icon: ShieldAlert, tone: 'text-rose-500', title: 'NGO suspended', text: 'Your events are hidden and publishing is disabled. Contact the platform admin.' },
};

export default function NgoGate({ children }) {
  const { ngo, refresh } = useAuth();
  if (!ngo) return <p className="text-sm text-slate-500">NGO record not found.</p>;
  if (ngo.status === 'approved') return children;
  return <VerificationPanel status={ngo.status} refresh={refresh} />;
}

export function VerificationPanel({ status, refresh }) {
  const toast = useToast();
  const { data, reload } = useFetch('/ngos/me');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const c = COPY[status] || COPY.pending;
  const Icon = c.icon;

  const upload = async () => {
    if (!files.length) return;
    const fd = new FormData();
    files.forEach((f) => { fd.append('documents', f); fd.append('doc_types', 'Additional Document'); });
    setBusy(true);
    try { await api('/ngos/me/documents', { method: 'POST', body: fd }); toast.success('Documents uploaded'); setFiles([]); reload(); refresh(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const open = async (d) => { try { const { url } = await previewUrl(`/ngos/${data.id}/documents/${d.id}/file`); window.open(url, '_blank', 'noopener'); } catch (e) { toast.error(e.message); } };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="card flex flex-col items-center gap-3 p-8 text-center animate-fadeUp"><Icon className={`h-12 w-12 ${c.tone}`} />
        <h1 className="text-2xl font-extrabold">{c.title}</h1><p className="text-sm text-slate-600 dark:text-slate-300">{c.text}</p>
        {data?.remarks && <p className="w-full rounded-xl bg-amber-50 p-3 text-left text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"><b>Reviewer remarks:</b> {data.remarks}</p>}
        {data && <p className="text-xs text-slate-500">NGO ID: <b>{data.ngo_code}</b></p>}</div>
      {status !== 'suspended' && status !== 'pending' && (
        <Section title="Upload documents">
          <label className="btn-outline cursor-pointer"><Upload className="h-4 w-4" />{files.length ? `${files.length} file(s) selected` : 'Choose files'}<input type="file" multiple className="sr-only" accept=".pdf,image/png,image/jpeg" onChange={(e) => setFiles([...e.target.files].slice(0, 6))} /></label>
          <button className="btn-primary ml-2" disabled={!files.length || busy} onClick={upload}>{busy && <Spinner className="h-4 w-4" />}Submit for review</button>
        </Section>
      )}
      {data && (<>
        <Section title="Your documents"><ul className="divide-y divide-slate-100 dark:divide-white/10">{data.documents.map((d) => (
          <li key={d.id} className="flex items-center justify-between py-2 text-sm"><span>{d.doc_type} <span className="text-xs text-slate-400">· {d.original_name}</span></span><button className="btn-ghost btn-sm" onClick={() => open(d)}>View</button></li>))}</ul></Section>
        <Section title="Verification history"><ol className="space-y-3">{data.history.map((h) => (
          <li key={h.id} className="flex gap-3 text-sm"><StatusBadge status={h.action} /><div><p>{h.remarks || '-'}</p><p className="text-xs text-slate-400">{fmtDateTime(`${h.created_at.replace(' ', 'T')}Z`)}{h.actor && ` · ${h.actor}`}</p></div></li>))}</ol></Section>
      </>)}
      <Badge tone="slate" className="mx-auto">Documents are private and visible only to you and the platform admin</Badge>
    </div>
  );
}
