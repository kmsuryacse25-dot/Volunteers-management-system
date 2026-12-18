import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, Sparkles, X } from 'lucide-react';
import NgoGate from '../../components/NgoGate.jsx';
import { ErrorBox, Field, PageHeader, PageLoader, Section, Spinner } from '../../components/ui.jsx';
import { CATEGORY_LIST } from '../Auth.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api } from '../../lib/api.js';

const toLocal = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function Body() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const existing = useFetch(id ? `/events/${id}` : null);
  const [f, setF] = useState({ title: '', description: '', category: CATEGORY_LIST[0], start_at: '', duration_hours: 3, venue: '', city: '', registration_deadline: '', min_age: 16, max_volunteers: 20 });
  const [skills, setSkills] = useState([]);
  const [skillInput, setSkillInput] = useState('');
  const [banner, setBanner] = useState(null);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const e = existing.data;
    if (!e) return;
    setF({ title: e.title, description: e.description, category: e.category, start_at: toLocal(e.start_at), duration_hours: e.duration_hours, venue: e.venue, city: e.city, registration_deadline: toLocal(e.registration_deadline), min_age: e.min_age, max_volunteers: e.max_volunteers ?? e.total_slots });
    setSkills((e.skills_needed || []).filter((x) => !PLACEHOLDER.test(x)));
  }, [existing.data]);

  if (id && existing.loading) return <PageLoader />;
  if (id && existing.error) return <ErrorBox error={existing.error} />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const addSkills = (raw) => {
    const incoming = raw.split(',').map((x) => x.trim()).filter((x) => x && !PLACEHOLDER.test(x));
    if (!incoming.length) return;
    setSkills((cur) => [...cur, ...incoming.filter((x, i) => !cur.some((c) => c.toLowerCase() === x.toLowerCase()) && incoming.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i)].slice(0, 15));
    setSkillInput('');
  };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrs({});
    try {
      const pending = skillInput.split(',').map((x) => x.trim()).filter((x) => x && !PLACEHOLDER.test(x));
      const allSkills = [...skills, ...pending.filter((x) => !skills.some((c) => c.toLowerCase() === x.toLowerCase()))];
      const fd = new FormData();
      Object.entries({ ...f, start_at: f.start_at && new Date(f.start_at).toISOString(), registration_deadline: f.registration_deadline && new Date(f.registration_deadline).toISOString() }).forEach(([k, v]) => fd.append(k, v));
      fd.append('skills_needed', JSON.stringify(allSkills));
      if (banner) fd.append('banner', banner);
      const r = await api(id ? `/events/${id}` : '/events', { method: id ? 'PUT' : 'POST', body: fd });
      toast.success(id ? 'Event updated' : 'Event published'); nav(`/ngo/events/${r.id}`);
    } catch (err) { setErrs(err.fields || {}); toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <PageHeader title={id ? 'Edit event' : 'Create event'} subtitle="Describe the event and the skills you need. AI creates the roles and matches volunteers to them." />
      <Section title="Event details">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Title" error={errs.title}><input className="input" value={f.title} onChange={set('title')} maxLength={120} /></Field></div>
          <div className="sm:col-span-2"><Field label="Description" error={errs.description} hint="At least 20 characters"><textarea className="input" rows={4} value={f.description} onChange={set('description')} /></Field></div>
          <Field label="Category" error={errs.category}><select className="input" value={f.category} onChange={set('category')}>{CATEGORY_LIST.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Duration (hours)" error={errs.duration_hours}><input type="number" step="0.5" min="0.5" className="input" value={f.duration_hours} onChange={set('duration_hours')} /></Field>
          <Field label="Start date & time" error={errs.start_at}><input type="datetime-local" className="input" value={f.start_at} onChange={set('start_at')} /></Field>
          <Field label="Registration deadline" error={errs.registration_deadline}><input type="datetime-local" className="input" value={f.registration_deadline} onChange={set('registration_deadline')} /></Field>
          <Field label="Venue" error={errs.venue}><input className="input" value={f.venue} onChange={set('venue')} /></Field>
          <Field label="City" error={errs.city}><input className="input" value={f.city} onChange={set('city')} /></Field>
          <Field label="Minimum age" error={errs.min_age}><input type="number" className="input" value={f.min_age} onChange={set('min_age')} /></Field>
          <Field label="Maximum volunteers" error={errs.max_volunteers} hint="Registrations beyond this go to a waiting list"><input type="number" min="1" className="input" value={f.max_volunteers} onChange={set('max_volunteers')} /></Field>
          <div className="sm:col-span-2"><label className="label">Banner image (optional)</label>
            <label className="btn-outline cursor-pointer"><ImagePlus className="h-4 w-4" />{banner ? banner.name : 'Choose image'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setBanner(e.target.files[0])} /></label></div>
        </div>
      </Section>
      <Section title="Skills needed (optional)">
        <p className="mb-3 flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-500" />List the skills you would like volunteers to have. You do not create roles: when a volunteer registers, AI looks at their skills and gives them a role for this event. Leave it empty and AI picks the role from each volunteer's own strongest skill.</p>
        <div className="flex flex-wrap gap-2">{skills.map((sk) => (
          <span key={sk} className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-sm font-medium text-teal-700 dark:bg-teal-500/15 dark:text-teal-200">{sk}
            <button type="button" aria-label={`Remove ${sk}`} onClick={() => setSkills(skills.filter((x) => x !== sk))}><X className="h-3.5 w-3.5" /></button></span>))}</div>
        <input className="input mt-3" value={skillInput} onChange={(e) => setSkillInput(e.target.value)} placeholder="Type a skill and press Enter (e.g. Teaching, MS Office, Communication)" aria-label="Add a skill"
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addSkills(skillInput); } }} />
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTED_SKILLS.filter((c) => !skills.some((s) => s.toLowerCase() === c.toLowerCase())).map((c) => (
            <button key={c} type="button" onClick={() => addSkills(c)} className="badge bg-slate-100 text-slate-600 hover:bg-teal-100 dark:bg-white/10 dark:text-slate-300">+ {c}</button>))}
        </div>
        {errs.skills_needed && <p className="mt-2 text-sm font-medium text-rose-600">{errs.skills_needed}</p>}
      </Section>
      <div className="flex justify-end gap-2"><button type="button" className="btn-outline" onClick={() => history.back()}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />}{id ? 'Save changes' : 'Publish event'}</button></div>
    </form>
  );
}
const PLACEHOLDER = /^(none|n\/?a|na|nil|null|no|nothing|any|-+|\.+)$/i;
const SUGGESTED_SKILLS = ['Teaching', 'MS Office', 'Communication', 'Photography', 'First Aid', 'Event Management', 'Cooking', 'Driving', 'Graphic Design', 'Social Media', 'Public Speaking', 'Logistics'];

export default function EventForm() { return <NgoGate><Body /></NgoGate>; }
