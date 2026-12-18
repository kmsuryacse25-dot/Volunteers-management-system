import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import { Badge, ErrorBox, Field, PageHeader, PageLoader, ProgressRing, Section, Spinner } from '../../components/ui.jsx';
import { InterestPicker, PasswordInput } from '../Auth.jsx';
import { useAuth, useFetch, useToast } from '../../lib/ctx.jsx';
import { api } from '../../lib/api.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COMMON = ['Photography', 'First Aid', 'Event Management', 'Teaching', 'Cooking', 'Driving', 'Graphic Design', 'Fundraising', 'Counselling', 'Social Media'];

export default function VolProfile() {
  const { refresh } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/volunteers/me');
  const [p, setP] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errs, setErrs] = useState({});
  const [skill, setSkill] = useState({ skill: '', level: 'Intermediate', years: 1 });
  const [edit, setEdit] = useState(null);
  const [pw, setPw] = useState({ current_password: '', new_password: '' });

  useEffect(() => { if (data) setP(data); }, [data]);
  if (loading || !p) return error ? <ErrorBox error={error} onRetry={reload} /> : <PageLoader />;

  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault(); setSaving(true); setErrs({});
    try {
      const r = await api('/volunteers/me', { method: 'PUT', body: { ...p, age: Number(p.age) } });
      setP(r); toast.success('Profile saved'); refresh();
    } catch (err) { setErrs(err.fields || {}); toast.error(err.message); } finally { setSaving(false); }
  };
  const skillCall = async (fn, ok) => {
    try { const r = await fn(); setP((x) => ({ ...x, skills: r.skills, completion: r.completion })); if (ok) toast.success(ok); return true; } catch (err) { toast.error(err.message); return false; }
  };
  const addSkill = async (s = skill) => {
    if (!s.skill.trim()) return;
    if (await skillCall(() => api('/volunteers/me/skills', { method: 'POST', body: { ...s, skill: s.skill.trim() } }), 'Skill added')) setSkill({ skill: '', level: 'Intermediate', years: 1 });
  };
  const saveEdit = async () => { if (await skillCall(() => api(`/volunteers/me/skills/${edit.id}`, { method: 'PUT', body: { level: edit.level, years: Number(edit.years) } }), 'Skill updated')) setEdit(null); };
  const changePw = async (e) => {
    e.preventDefault();
    try { await api('/auth/change-password', { method: 'POST', body: pw }); toast.success('Password changed'); setPw({ current_password: '', new_password: '' }); } catch (err) { toast.error(err.message); }
  };
  const toggleDay = (d) => setP({ ...p, availability: p.availability.includes(d) ? p.availability.filter((x) => x !== d) : [...p.availability, d] });

  return (
    <div className="space-y-6">
      <PageHeader title="Profile & skills" subtitle={`Volunteer ID ${p.unique_id} · ${p.email}`} actions={<ProgressRing value={p.completion} size={64} />} />
      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={save} className="card space-y-4 p-5 lg:col-span-3" noValidate>
          <h2 className="font-bold">Personal details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" error={errs.name}><input className="input" value={p.name} onChange={set('name')} /></Field>
            <Field label="Age" error={errs.age}><input type="number" className="input" value={p.age} onChange={set('age')} /></Field>
            <Field label="Gender"><select className="input" value={p.gender || ''} onChange={set('gender')}><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option></select></Field>
            <Field label="Mobile" error={errs.phone}><input className="input" value={p.phone} onChange={set('phone')} /></Field>
            <Field label="City" error={errs.city}><input className="input" value={p.city || ''} onChange={set('city')} /></Field>
            <Field label="Address" error={errs.address}><input className="input" value={p.address || ''} onChange={set('address')} /></Field>
          </div>
          <Field label="Bio" error={errs.bio}><textarea className="input" rows={3} maxLength={500} value={p.bio || ''} onChange={set('bio')} /></Field>
          <Field label="Interests"><InterestPicker value={p.interests} onChange={(v) => setP({ ...p, interests: v })} /></Field>
          <Field label="Days you are usually available" hint="Used by the AI matcher. Leave empty if you are flexible."><div className="flex flex-wrap gap-1.5">
            {DAYS.map((d, i) => <button key={d} type="button" aria-pressed={p.availability.includes(i)} onClick={() => toggleDay(i)} className={`badge border ${p.availability.includes(i) ? 'border-teal-500 bg-teal-500 text-white' : 'border-slate-300 text-slate-600 dark:border-white/15 dark:text-slate-300'}`}>{d}</button>)}</div></Field>
          <button className="btn-primary" disabled={saving}>{saving && <Spinner className="h-4 w-4" />}Save changes</button>
        </form>

        <div className="space-y-6 lg:col-span-2">
          <Section title="Skills">
            <div className="mb-3 grid grid-cols-[1fr_auto] gap-2">
              <input className="input" value={skill.skill} placeholder="Add a skill" onChange={(e) => setSkill({ ...skill, skill: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addSkill()} />
              <button className="btn-teal" onClick={() => addSkill()} aria-label="Add skill"><Plus className="h-4 w-4" /></button>
              <select className="input" value={skill.level} onChange={(e) => setSkill({ ...skill, level: e.target.value })} aria-label="Level"><option>Beginner</option><option>Intermediate</option><option>Expert</option></select>
              <input type="number" min="0" max="50" className="input w-24" value={skill.years} onChange={(e) => setSkill({ ...skill, years: e.target.value })} aria-label="Years of experience" title="Years of experience" />
            </div>
            <div className="mb-3 flex flex-wrap gap-1.5">{COMMON.filter((c) => !p.skills.some((s) => s.skill === c)).slice(0, 5).map((c) => <button key={c} className="badge bg-slate-100 hover:bg-teal-100 dark:bg-white/10" onClick={() => addSkill({ ...skill, skill: c })}>+ {c}</button>)}</div>
            {p.skills.length === 0 ? <p className="text-sm text-slate-500">Add skills to get better matches.</p> : (
              <ul className="divide-y divide-slate-100 dark:divide-white/10">{p.skills.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                  {edit?.id === s.id ? (<>
                    <span className="font-medium">{s.skill}</span>
                    <span className="flex items-center gap-1"><select className="input !w-32 !py-1" value={edit.level} onChange={(e) => setEdit({ ...edit, level: e.target.value })}><option>Beginner</option><option>Intermediate</option><option>Expert</option></select>
                      <input type="number" className="input !w-16 !py-1" value={edit.years} onChange={(e) => setEdit({ ...edit, years: e.target.value })} />
                      <button className="btn-teal btn-sm" onClick={saveEdit} aria-label="Save"><Check className="h-4 w-4" /></button><button className="btn-ghost btn-sm" onClick={() => setEdit(null)} aria-label="Cancel"><X className="h-4 w-4" /></button></span></>) : (<>
                    <span><span className="font-medium">{s.skill}</span> <Badge tone={s.level === 'Expert' ? 'green' : s.level === 'Beginner' ? 'slate' : 'teal'}>{s.level}</Badge>{s.years > 0 && <span className="ml-1 text-xs text-slate-500">{s.years}y</span>}</span>
                    <span className="flex"><button className="btn-ghost btn-sm" onClick={() => setEdit({ ...s })} aria-label={`Edit ${s.skill}`}><Pencil className="h-4 w-4" /></button>
                      <button className="btn-ghost btn-sm text-rose-600" onClick={() => skillCall(() => api(`/volunteers/me/skills/${s.id}`, { method: 'DELETE' }), 'Skill removed')} aria-label={`Remove ${s.skill}`}><Trash2 className="h-4 w-4" /></button></span></>)}
                </li>))}</ul>
            )}
          </Section>
          <form onSubmit={changePw} className="card space-y-3 p-5"><h2 className="font-bold">Change password</h2>
            <PasswordInput id="cur" placeholder="Current password" value={pw.current_password} onChange={(v) => setPw({ ...pw, current_password: v })} autoComplete="current-password" />
            <PasswordInput id="new" placeholder="New password" value={pw.new_password} onChange={(v) => setPw({ ...pw, new_password: v })} autoComplete="new-password" />
            <button className="btn-outline">Update password</button></form>
        </div>
      </div>
    </div>
  );
}
