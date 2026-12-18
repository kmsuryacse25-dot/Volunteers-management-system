import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Globe, Mail, MapPin, Phone, CalendarDays, Users, Clock, Star } from 'lucide-react';
import { Banner, Badge, Empty, ErrorBox, EventCard, PageLoader, Section, Stars, StatusBadge } from '../components/ui.jsx';
import { useFetch } from '../lib/ctx.jsx';
import { fmtDate } from '../lib/api.js';

export default function NgoProfilePage() {
  const { id } = useParams();
  const { data: n, error, loading, reload } = useFetch(`/ngos/${id}`);
  if (loading) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const stats = [
    [CalendarDays, n.events_conducted, 'Events'], [Users, n.volunteers_engaged, 'Volunteers'], [Clock, n.volunteer_hours, 'Volunteer hours'], [Star, n.rating?.avg ?? '-', `Rating (${n.rating?.count || 0})`],
  ];
  return (
    <div className="animate-fadeUp space-y-6">
      <div className="card overflow-hidden">
        <Banner src={n.cover_image} category={n.category} className="h-40 sm:h-52" />
        <div className="p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2"><Badge tone="teal">{n.category}</Badge>
            {n.verified ? <Badge tone="green"><BadgeCheck className="h-3 w-3" />Verified</Badge> : <StatusBadge status={n.status} />}</div>
          <h1 className="mt-3 text-3xl font-extrabold">{n.name}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><MapPin className="h-4 w-4" />{n.address || n.city}</p>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed">{n.description}</p>
          {n.mission && <p className="mt-3 max-w-3xl rounded-xl bg-teal-50 p-3 text-sm italic text-teal-900 dark:bg-teal-500/10 dark:text-teal-100">Mission: {n.mission}</p>}
          <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5"><Mail className="h-4 w-4" />{n.contact_email}</span><span className="flex items-center gap-1.5"><Phone className="h-4 w-4" />{n.contact_phone}</span>
            {n.website && <span className="flex items-center gap-1.5"><Globe className="h-4 w-4" />{n.website}</span>}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(([Icon, v, l]) => <div key={l} className="card p-5"><Icon className="mb-2 h-5 w-5 text-teal-500" /><p className="text-2xl font-extrabold">{v}</p><p className="text-sm text-slate-500">{l}</p></div>)}
      </div>
      <Section title="Upcoming events">
        {n.upcoming_events.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{n.upcoming_events.map((e) => <EventCard key={e.id} event={e} />)}</div> : <Empty title="No upcoming events" hint="Check back soon." />}
      </Section>
      <Section title="Previous events">
        {n.past_events.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{n.past_events.slice(0, 6).map((e) => <EventCard key={e.id} event={e} />)}</div> : <Empty title="No completed events yet" />}
      </Section>
      {n.reviews.length > 0 && <Section title="Volunteer reviews"><div className="grid gap-3 md:grid-cols-2">{n.reviews.map((r, i) => (
        <div key={i} className="rounded-xl border border-slate-200 p-4 dark:border-white/10"><Stars value={r.rating} size="h-4 w-4" />{r.comment && <p className="mt-1 text-sm">{r.comment}</p>}<p className="mt-1 text-xs text-slate-400">{r.reviewer} · {r.event} · {fmtDate(`${r.created_at.replace(' ', 'T')}Z`)}</p></div>))}</div></Section>}
      <Link to="/" className="sr-only">Home</Link>
    </div>
  );
}
