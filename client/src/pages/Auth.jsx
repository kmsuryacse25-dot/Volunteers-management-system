import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Plus, X, Upload, Mail, Lock } from 'lucide-react';
import { Logo, ThemeToggle } from '../components/Layout.jsx';
import { Field, Spinner, CATEGORY_STYLE, cx } from '../components/ui.jsx';
import { useAuth, homeFor, useToast } from '../lib/ctx.jsx';
import { api } from '../lib/api.js';

export const CATEGORY_LIST = Object.keys(CATEGORY_STYLE);
const COMMON_SKILLS = ['Photography', 'First Aid', 'Event Management', 'Teaching', 'Cooking', 'Driving', 'Graphic Design', 'Fundraising', 'Counselling', 'Gardening', 'Social Media', 'Translation'];

function Shell({ title, subtitle, children, wide }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="gradient-hero hidden flex-col justify-between p-10 text-white lg:flex">
        <Logo light />
        <div>
          <h2 className="text-4xl font-extrabold leading-tight !text-white">Good work needs good people.</h2>
          <p className="mt-4 max-w-md text-navy-200">Verified NGOs, skilled volunteers and smart role matching in one place.</p>
        </div>
        <p className="text-xs text-navy-300">© VolunteerHub</p>
      </div>
      <div className="flex flex-col">
        <div className="flex items-center justify-between p-4 lg:justify-end"><div className="lg:hidden"><Logo /></div><ThemeToggle /></div>
        <div className="flex flex-1 items-center justify-center p-4 pb-10 sm:p-8">
          <div className={cx('w-full animate-fadeUp', wide ? 'max-w-2xl' : 'max-w-md')}>
            <h1 className="text-3xl font-extrabold">{title}</h1>
            <p className="mb-6 mt-1 text-sm text-slate-500">{subtitle}</p>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PasswordInput({ value, onChange, id = 'password', placeholder = 'Password', error, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} className={cx('input pr-10', error && 'input-error')} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function useSubmit(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const run = async (e) => {
    e?.preventDefault();
    setBusy(true); setError(''); setFields({});
    try { await fn(); } catch (err) { setError(err.message); setFields(err.fields || {}); } finally { setBusy(false); }
  };
  return { busy, error, fields, run };
}

const ErrorLine = ({ error }) => (error ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert">{error}</p> : null);

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const s = useSubmit(async () => {
    if (!id.trim() || !pw) throw new Error('Enter your email or ID and password');
    const r = await login(id.trim(), pw);
    nav(loc.state?.from || homeFor(r.user.role), { replace: true });
  });
  return (
    <Shell title="Welcome back" subtitle="Sign in with your email or unique ID.">
      <form onSubmit={s.run} className="space-y-4" noValidate>
        <ErrorLine error={s.error} />
        <Field label="Email or ID" htmlFor="identifier"><input id="identifier" className="input" value={id} onChange={(e) => setId(e.target.value)} placeholder="you@example.com or VOL-XXXXXX" autoComplete="username" /></Field>
        <Field label="Password" htmlFor="password"><PasswordInput value={pw} onChange={setPw} autoComplete="current-password" /></Field>
        <div className="text-right"><Link to="/forgot-password" className="text-sm font-medium text-teal-600 hover:underline">Forgot password?</Link></div>
        <button className="btn-primary w-full" disabled={s.busy}>{s.busy && <Spinner className="h-4 w-4" />}Sign in</button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">New here? <Link to="/register" className="font-semibold text-teal-600 hover:underline">Join as volunteer</Link> or <Link to="/register/ngo" className="font-semibold text-teal-600 hover:underline">register your NGO</Link></p>
    </Shell>
  );
}

function SkillEditor({ skills, setSkills }) {
  const [name, setName] = useState('');
  const [level, setLevel] = useState('Intermediate');
  const add = (skill = name) => {
    const s = skill.trim();
    if (!s || skills.some((x) => x.skill.toLowerCase() === s.toLowerCase())) return;
    setSkills([...skills, { skill: s, level, years: 1 }]); setName('');
  };
  return (
    <div>
      <div className="flex gap-2">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} placeholder="Add a skill, e.g. Photography" list="skill-suggestions" />
        <select className="input w-40" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level"><option>Beginner</option><option>Intermediate</option><option>Expert</option></select>
        <button type="button" className="btn-teal" onClick={() => add()} aria-label="Add skill"><Plus className="h-4 w-4" /></button>
      </div>
      <datalist id="skill-suggestions">{COMMON_SKILLS.map((s) => <option key={s} value={s} />)}</datalist>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {skills.map((s) => (
          <span key={s.skill} className="badge bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200">{s.skill} · {s.level}
            <button type="button" aria-label={`Remove ${s.skill}`} onClick={() => setSkills(skills.filter((x) => x.skill !== s.skill))}><X className="h-3 w-3" /></button></span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {COMMON_SKILLS.filter((c) => !skills.some((s) => s.skill === c)).slice(0, 6).map((c) => <button key={c} type="button" onClick={() => add(c)} className="badge bg-slate-100 text-slate-600 hover:bg-teal-100 dark:bg-white/10 dark:text-slate-300">+ {c}</button>)}
      </div>
    </div>
  );
}
export { SkillEditor };

export function InterestPicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {CATEGORY_LIST.map((c) => {
        const on = value.includes(c);
        return <button key={c} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== c) : [...value, c])}
          className={cx('badge border transition', on ? 'border-teal-500 bg-teal-500 text-white' : 'border-slate-300 text-slate-600 hover:border-teal-500 dark:border-white/15 dark:text-slate-300')}>{c}</button>;
      })}
    </div>
  );
}

export function RegisterVolunteer() {
  const { apply } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', password: '', age: '', gender: 'Prefer not to say', phone: '', city: '', address: '', bio: '' });
  const [skills, setSkills] = useState([]);
  const [interests, setInterests] = useState([]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const s = useSubmit(async () => {
    const r = await api('/auth/register/volunteer', { method: 'POST', body: { ...f, age: Number(f.age), skills, interests } });
    apply(r); toast.success(`Welcome! Your Volunteer ID is ${r.user.unique_id}`); nav('/volunteer');
  });
  const E = s.fields;
  return (
    <Shell title="Join as a volunteer" subtitle="Create your profile and get matched with causes you care about." wide>
      <form onSubmit={s.run} className="space-y-4" noValidate>
        <ErrorLine error={s.error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" error={E.name}><input className="input" value={f.name} onChange={set('name')} autoComplete="name" /></Field>
          <Field label="Email" error={E.email}><input type="email" className="input" value={f.email} onChange={set('email')} autoComplete="email" /></Field>
          <Field label="Password" error={E.password} hint="8+ characters with upper, lower case and a number"><PasswordInput value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" error={E.password} /></Field>
          <Field label="Mobile number" error={E.phone}><input className="input" value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" /></Field>
          <Field label="Age" error={E.age}><input type="number" className="input" value={f.age} onChange={set('age')} min="14" max="100" /></Field>
          <Field label="Gender"><select className="input" value={f.gender} onChange={set('gender')}><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option></select></Field>
          <Field label="City" error={E.city}><input className="input" value={f.city} onChange={set('city')} /></Field>
          <Field label="Address" error={E.address}><input className="input" value={f.address} onChange={set('address')} /></Field>
        </div>
        <Field label="About you (optional)" error={E.bio}><textarea className="input" rows={2} value={f.bio} onChange={set('bio')} maxLength={500} /></Field>
        <Field label="Skills & experience level"><SkillEditor skills={skills} setSkills={setSkills} /></Field>
        <Field label="Causes you care about"><InterestPicker value={interests} onChange={setInterests} /></Field>
        <button className="btn-primary w-full" disabled={s.busy}>{s.busy && <Spinner className="h-4 w-4" />}Create account</button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">Already registered? <Link to="/login" className="font-semibold text-teal-600 hover:underline">Sign in</Link></p>
    </Shell>
  );
}

const DOC_TYPES = ['Registration Certificate', '12A / 80G Certificate', 'PAN Card', 'Address Proof', 'Supporting Document'];
const MAX_DOCS = 6;

function guessDocType(fileName, existing) {
  const n = fileName.toLowerCase();
  if (/12a|80g|tax/.test(n)) return '12A / 80G Certificate';
  if (/\bpan\b|pancard/.test(n)) return 'PAN Card';
  if (/address|utility|bill|rent|lease/.test(n)) return 'Address Proof';
  if (/reg|cert|trust|society|incorporat/.test(n)) return 'Registration Certificate';
  const used = new Set(existing.map((d) => d.type));
  return DOC_TYPES.find((t) => !used.has(t)) || DOC_TYPES[4];
}

const fmtSize = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function RegisterNgo() {
  const { apply } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ admin_name: '', email: '', password: '', name: '', category: CATEGORY_LIST[0], registration_number: '', description: '', mission: '', contact_email: '', contact_phone: '', website: '', address: '', city: '' });
  const [docs, setDocs] = useState([]);
  const [dragging, setDragging] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter(Boolean);
    if (!incoming.length) return;
    const valid = incoming.filter((file) => ['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) || /\.(pdf|png|jpe?g)$/i.test(file.name));
    if (valid.length < incoming.length) toast.error('Only PDF, PNG or JPG files are allowed');
    if (!valid.length) return;
    setDocs((cur) => {
      const next = [...cur];
      for (const file of valid) {
        if (next.length >= MAX_DOCS) { toast.error(`You can upload up to ${MAX_DOCS} documents`); break; }
        if (next.some((d) => d.file.name === file.name && d.file.size === file.size)) continue;
        next.push({ id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`, type: guessDocType(file.name, next), file });
      }
      return next;
    });
  };
  const s = useSubmit(async () => {
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, v));
    docs.filter((d) => d.file).forEach((d) => { fd.append('documents', d.file); fd.append('doc_types', d.type); });
    const r = await api('/auth/register/ngo', { method: 'POST', body: fd });
    apply(r); toast.success('Application submitted for verification'); nav('/ngo');
  });
  const E = s.fields;
  return (
    <Shell title="Register your NGO" subtitle="Submit your details and documents. A Super Admin verifies every NGO before it can publish events." wide>
      <form onSubmit={s.run} className="space-y-4" noValidate>
        <ErrorLine error={s.error} />
        <p className="text-xs font-bold uppercase tracking-wide text-teal-600">Admin account</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your name" error={E.admin_name}><input className="input" value={f.admin_name} onChange={set('admin_name')} /></Field>
          <Field label="Login email" error={E.email}><input type="email" className="input" value={f.email} onChange={set('email')} /></Field>
          <Field label="Password" error={E.password} hint="8+ characters with upper, lower case and a number"><PasswordInput value={f.password} onChange={(v) => setF({ ...f, password: v })} error={E.password} autoComplete="new-password" /></Field>
        </div>
        <p className="pt-2 text-xs font-bold uppercase tracking-wide text-teal-600">Organisation</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="NGO name" error={E.name}><input className="input" value={f.name} onChange={set('name')} /></Field>
          <Field label="Category" error={E.category}><select className="input" value={f.category} onChange={set('category')}>{CATEGORY_LIST.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Registration number" error={E.registration_number}><input className="input" value={f.registration_number} onChange={set('registration_number')} /></Field>
          <Field label="Website (optional)" error={E.website}><input className="input" value={f.website} onChange={set('website')} /></Field>
          <Field label="Contact email" error={E.contact_email}><input type="email" className="input" value={f.contact_email} onChange={set('contact_email')} /></Field>
          <Field label="Contact phone" error={E.contact_phone}><input className="input" value={f.contact_phone} onChange={set('contact_phone')} /></Field>
          <Field label="City" error={E.city}><input className="input" value={f.city} onChange={set('city')} /></Field>
          <Field label="Address" error={E.address}><input className="input" value={f.address} onChange={set('address')} /></Field>
        </div>
        <Field label="Description" error={E.description} hint="At least 20 characters"><textarea className="input" rows={3} value={f.description} onChange={set('description')} maxLength={1500} /></Field>
        <Field label="Mission (optional)" error={E.mission}><input className="input" value={f.mission} onChange={set('mission')} maxLength={300} /></Field>
        <p className="pt-2 text-xs font-bold uppercase tracking-wide text-teal-600">Verification documents (PDF or image)</p>
        <p className="text-xs text-slate-500">Select one or multiple files at once (up to {MAX_DOCS}). Include your Registration Certificate and any supporting documents (12A/80G, PAN Card, Address Proof).</p>
        {E.documents && <p className="text-xs font-medium text-rose-600">{E.documents}</p>}
        {docs.length < MAX_DOCS && (
          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
            className={cx('flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition',
              dragging ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-500/10' : 'border-slate-300 hover:border-teal-500 dark:border-white/15')}>
            <Upload className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            <span className="text-sm font-medium">{docs.length ? `Add more documents (${docs.length}/${MAX_DOCS} selected)` : 'Choose files or drag & drop here'}</span>
            <span className="text-xs text-slate-400">PDF, PNG or JPG · Max 5 MB each · Hold Ctrl/Shift to select multiple</span>
            <input type="file" multiple className="sr-only" accept=".pdf,image/png,image/jpeg" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </label>
        )}
        {docs.length > 0 && (
          <div className="space-y-2">
            {docs.map((d, i) => (
              <div key={d.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2.5 dark:border-white/10">
                <select className="input w-52" value={d.type} aria-label={`Document type for ${d.file.name}`} onChange={(e) => setDocs(docs.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>{DOC_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{d.file.name}</p>
                  <p className="text-xs text-slate-400">{fmtSize(d.file.size)}</p>
                </div>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setDocs(docs.filter((_, j) => j !== i))} aria-label={`Remove ${d.file.name}`}><X className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
        <button className="btn-primary w-full" disabled={s.busy}>{s.busy && <Spinner className="h-4 w-4" />}Submit for verification</button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">Already registered? <Link to="/login" className="font-semibold text-teal-600 hover:underline">Sign in</Link></p>
    </Shell>
  );
}

export function Forgot() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(null);
  const s = useSubmit(async () => setDone(await api('/auth/forgot', { method: 'POST', body: { email } })));
  return (
    <Shell title="Forgot password" subtitle="We will email you a reset link.">
      {done ? (
        <div className="space-y-3 text-sm"><p className="rounded-xl bg-teal-50 p-4 text-teal-800 dark:bg-teal-500/10 dark:text-teal-200">{done.message}</p>
          {done.dev_reset_link && <p className="break-all rounded-xl border border-dashed p-3 text-xs">Dev mode link: <a className="text-teal-600 underline" href={done.dev_reset_link}>{done.dev_reset_link}</a></p>}
          <Link to="/login" className="btn-outline w-full">Back to sign in</Link></div>
      ) : (
        <form onSubmit={s.run} className="space-y-4" noValidate><ErrorLine error={s.error} />
          <Field label="Email" error={s.fields.email}><div className="relative"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="email" className="input pl-9" value={email} onChange={(e) => setEmail(e.target.value)} /></div></Field>
          <button className="btn-primary w-full" disabled={s.busy}>{s.busy && <Spinner className="h-4 w-4" />}Send reset link</button>
          <p className="text-center text-sm"><Link to="/login" className="text-teal-600 hover:underline">Back to sign in</Link></p></form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const s = useSubmit(async () => {
    if (pw !== pw2) throw new Error('Passwords do not match');
    await api('/auth/reset', { method: 'POST', body: { token: sp.get('token') || '', password: pw } });
    toast.success('Password updated. Please sign in.'); nav('/login');
  });
  return (
    <Shell title="Set a new password" subtitle="Choose a strong password you have not used before.">
      <form onSubmit={s.run} className="space-y-4" noValidate><ErrorLine error={s.error} />
        <Field label="New password" error={s.fields.password} hint="8+ characters with upper, lower case and a number"><PasswordInput value={pw} onChange={setPw} autoComplete="new-password" /></Field>
        <Field label="Confirm password"><PasswordInput id="confirm" value={pw2} onChange={setPw2} placeholder="Repeat password" autoComplete="new-password" /></Field>
        <button className="btn-primary w-full" disabled={s.busy}>{s.busy && <Spinner className="h-4 w-4" />}<Lock className="h-4 w-4" />Update password</button></form>
    </Shell>
  );
}
