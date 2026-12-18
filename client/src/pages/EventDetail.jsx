import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, MapPin, Clock, Users, ShieldCheck, ArrowLeft, Settings } from 'lucide-react';
import { Banner, Badge, Chips, Confirm, DUR, ErrorBox, PageLoader, Section, Spinner, StatusBadge, Stars, cx } from '../components/ui.jsx';
import { useAuth, useFetch, useToast } from '../lib/ctx.jsx';
import { api, fmtDate, fmtDateTime, fmtTime } from '../lib/api.js';

export default function EventDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { data: e, error, loading, reload } = useFetch(`/events/${id}`);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (loading) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const mine = e.my_registration;
  const isVol = user.role === 'volunteer';

  const act = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); toast.success(ok || r?.message || 'Done'); reload(); } catch (err) { toast.error(err.message); } finally { setBusy(false); setConfirmCancel(false); }
  };
  const register = () => act(() => api(`/events/${e.id}/register`, { method: 'POST', body: { note } }));
  const cancel = () => act(() => api(`/events/${e.id}/register`, { method: 'DELETE' }));

  return (
    <div className="animate-fadeUp">
      <button onClick={() => history.back()} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-teal-600"><ArrowLeft className="h-4 w-4" />Back</button>
      <div className="card overflow-hidden">
        <Banner src={e.banner} category={e.category} className="h-48 sm:h-64" />
        <div className="p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2"><Badge tone="teal">{e.category}</Badge><StatusBadge status={e.status} /></div>
          <h1 className="mt-3 text-2xl font-extrabold sm:text-4xl">{e.title}</h1>
          <Link to={`/ngos/${e.ngo.id}`} className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-teal-600 hover:underline"><ShieldCheck className="h-4 w-4" />{e.ngo.name}</Link>
          <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-teal-500" />{fmtDate(e.start_at, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <p className="flex items-center gap-2"><Clock className="h-4 w-4 text-teal-500" />{fmtTime(e.start_at)} · {DUR(e.duration_hours)}</p>
            <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-teal-500" />{e.venue}, {e.city}</p>
            <p className="flex items-center gap-2"><Users className="h-4 w-4 text-teal-500" />{e.filled_slots}/{e.total_slots} spots filled</p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="About this event"><p className="whitespace-pre-line text-sm leading-relaxed">{e.description}</p>
            <p className="mt-4 text-sm"><b>Minimum age:</b> {e.min_age}</p>
            {e.skills_needed?.length > 0 && <div className="mt-3"><p className="mb-1 text-sm font-semibold">Skills needed</p><Chips items={e.skills_needed} tone="navy" /></div>}
            <p className="mt-3 text-xs text-slate-500">Registration closes {fmtDateTime(e.registration_deadline)}</p></Section>
          <Section title="Your role">
            {(() => {
              const role = mine ? e.roles.find((r) => r.id === mine.role_id) : null;
              return role ? (
                <div className="rounded-xl border border-teal-500 bg-teal-50/50 p-4 dark:bg-teal-500/10">
                  <p className="font-semibold">{role.title}</p>
                  {role.responsibilities && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{role.responsibilities}</p>}
                  {role.skills.length > 0 && <div className="mt-2"><Chips items={role.skills} tone="navy" /></div>}
                </div>
              ) : <p className="text-sm text-slate-600 dark:text-slate-300">Roles are not fixed in advance. When you register, AI reads the skills on your profile and gives you the role that fits you best for this event.</p>;
            })()}
          </Section>
          {e.reviews?.length > 0 && <Section title="Volunteer reviews"><div className="space-y-3">{e.reviews.map((r, i) => <div key={i}><Stars value={r.rating} size="h-4 w-4" />{r.comment && <p className="text-sm">{r.comment}</p>}</div>)}</div></Section>}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {isVol && (
            <Section title="Registration">
              {mine ? (
                <div className="space-y-3"><div className="flex items-center justify-between"><span className="text-sm">Your status</span><StatusBadge status={mine.status} /></div>
                  {mine.status === 'waitlisted' && <p className="text-xs text-slate-500">You will be confirmed automatically if a spot opens.</p>}
                  {e.status === 'Upcoming' && <button className="btn-outline w-full" onClick={() => setConfirmCancel(true)} disabled={busy}>Cancel registration</button>}</div>
              ) : e.registration_open ? (
                <div className="space-y-3">
                  <textarea className="input" rows={2} placeholder="Note to organiser (optional)" value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={300} />
                  <button className="btn-primary w-full" disabled={busy} onClick={register}>{busy && <Spinner className="h-4 w-4" />}{e.is_full ? 'Join waiting list' : 'Register for this event'}</button></div>
              ) : <p className="text-sm text-slate-500">Registration is closed for this event.</p>}
            </Section>
          )}
          {user.role === 'ngo_admin' && <Link to={`/ngo/events/${e.id}`} className="btn-primary w-full"><Settings className="h-4 w-4" />Manage event</Link>}
          <Section title="Organiser"><p className="font-semibold">{e.ngo.name}</p><p className="text-sm text-slate-500">{e.ngo.city}</p>
            <p className="mt-2 text-sm">{e.ngo.contact_email}</p><p className="text-sm">{e.ngo.contact_phone}</p>
            <Link to={`/ngos/${e.ngo.id}`} className="mt-3 inline-block text-sm font-medium text-teal-600 hover:underline">View NGO profile</Link></Section>
        </aside>
      </div>
      <Confirm open={confirmCancel} title="Cancel registration?" message="Your spot will be released to the next person on the waiting list." confirmLabel="Cancel registration" danger busy={busy} onConfirm={cancel} onClose={() => setConfirmCancel(false)} />
    </div>
  );
}
