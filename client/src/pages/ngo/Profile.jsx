import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus } from 'lucide-react';
import { Banner, Field, ErrorBox, PageHeader, PageLoader, Section, Spinner, StatusBadge } from '../../components/ui.jsx';
import { useAuth, useFetch, useToast } from '../../lib/ctx.jsx';
import { api, fmtDateTime, previewUrl } from '../../lib/api.js';

export default function NgoProfile() {
  const { refresh } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/ngos/me');
  const [f, setF] = useState(null);
  const [logo, setLogo] = useState(null);
  const [cover, setCover] = useState(null);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setF({ description: data.description, mission: data.mission || '', contact_email: data.contact_email, contact_phone: data.contact_phone, website: data.website || '', address: data.address, city: data.city }); }, [data]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!f) return <PageLoader />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErrs({});
    try {
      const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v));
      if (logo) fd.append('logo', logo); if (cover) fd.append('cover_image', cover);
      await api('/ngos/me', { method: 'PUT', body: fd }); toast.success('Profile updated'); setLogo(null); setCover(null); reload(); refresh();
    } catch (err) { setErrs(err.fields || {}); toast.error(err.message); } finally { setBusy(false); }
  };
  const open = async (d) => { try { const { url } = await previewUrl(`/ngos/${data.id}/documents/${d.id}/file`); window.open(url, '_blank', 'noopener'); } catch (err) { toast.error(err.message); } };
  return (
    <div className="space-y-6">
      <PageHeader title="NGO profile" subtitle={`${data.name} · ID ${data.ngo_code} · Reg. no ${data.registration_number}`} actions={<><StatusBadge status={data.status} />{data.status === 'approved' && <Link to={`/ngos/${data.id}`} className="btn-outline btn-sm">Public page</Link>}</>} />
      <div className="card overflow-hidden"><Banner src={data.cover_image} category={data.category} className="h-36" /></div>
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={save} className="card space-y-4 p-5 lg:col-span-2" noValidate>
          <Field label="Description" error={errs.description}><textarea className="input" rows={4} value={f.description} onChange={set('description')} /></Field>
          <Field label="Mission" error={errs.mission}><input className="input" value={f.mission} onChange={set('mission')} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact email" error={errs.contact_email}><input className="input" value={f.contact_email} onChange={set('contact_email')} /></Field>
            <Field label="Contact phone" error={errs.contact_phone}><input className="input" value={f.contact_phone} onChange={set('contact_phone')} /></Field>
            <Field label="Website" error={errs.website}><input className="input" value={f.website} onChange={set('website')} /></Field>
            <Field label="City" error={errs.city}><input className="input" value={f.city} onChange={set('city')} /></Field>
          </div>
          <Field label="Address" error={errs.address}><input className="input" value={f.address} onChange={set('address')} /></Field>
          <div className="flex flex-wrap gap-2">
            <label className="btn-outline cursor-pointer"><ImagePlus className="h-4 w-4" />{logo ? logo.name : 'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setLogo(e.target.files[0])} /></label>
            <label className="btn-outline cursor-pointer"><ImagePlus className="h-4 w-4" />{cover ? cover.name : 'Upload cover image'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setCover(e.target.files[0])} /></label>
          </div>
          <button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}Save profile</button>
        </form>
        <div className="space-y-6">
          <Section title="Verification documents (private)"><ul className="divide-y divide-slate-100 dark:divide-white/10">{data.documents.map((d) => <li key={d.id} className="flex items-center justify-between py-2 text-sm"><span>{d.doc_type}<br /><span className="text-xs text-slate-400">{d.original_name}</span></span><button className="btn-ghost btn-sm" onClick={() => open(d)}>View</button></li>)}</ul></Section>
          <Section title="Verification history"><ol className="space-y-3">{data.history.map((h) => <li key={h.id} className="text-sm"><StatusBadge status={h.action} /><p className="mt-1">{h.remarks || '-'}</p><p className="text-xs text-slate-400">{fmtDateTime(`${h.created_at.replace(' ', 'T')}Z`)}</p></li>)}</ol></Section>
        </div>
      </div>
    </div>
  );
}
