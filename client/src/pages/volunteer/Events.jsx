import { useEffect, useMemo, useState } from 'react';
import { LocateFixed, SlidersHorizontal, X } from 'lucide-react';
import { CardsSkeleton, Empty, ErrorBox, EventCard, PageHeader, SearchBox, Spinner, Tabs } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api } from '../../lib/api.js';

const blank = { q: '', ngo: '', category: '', city: '', from: '', to: '', skill: '', status: '', sort: '' };

export default function VolEvents() {
  const toast = useToast();
  const [f, setF] = useState(blank);
  const [q, setQ] = useState('');
  const [near, setNear] = useState(null);
  const [radius, setRadius] = useState('60');
  const [locating, setLocating] = useState(false);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('all');
  const meta = useFetch('/events/meta').data;
  const me = useFetch('/volunteers/me').data;

  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, q })), 300); return () => clearTimeout(t); }, [q]);

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    if (near) {
      p.set('near', near.city && near.lat == null ? `city:${near.city}` : `${near.lat},${near.lng}`);
      p.set('radius', radius);
    }
    return p.toString();
  }, [f, near, radius]);
  const { data, loading, error, reload } = useFetch(`/events?${qs}`);
  const activeEvents = useMemo(() => (data || []).filter((e) => (f.status ? true : !['Completed', 'Cancelled'].includes(e.status))), [data, f.status]);
  const openEvents = useMemo(() => (data || []).filter((e) => e.registration_open), [data]);
  const myEvents = useMemo(() => (data || []).filter((e) => !!e.my_registration), [data]);
  const list = tab === 'open' ? openEvents : tab === 'mine' ? myEvents : activeEvents;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const useProfileLocation = async (silent = false) => {
    const profile = me || await api('/volunteers/me').catch(() => null);
    if (profile?.lat != null && profile?.lng != null) {
      setNear({ lat: profile.lat, lng: profile.lng, label: profile.city || 'your profile location', source: 'profile' });
      if (!silent) toast.info(`Using your profile location (${profile.city || 'saved coordinates'})`);
      return true;
    }
    if (profile?.city) {
      setNear({ city: profile.city, label: profile.city, source: 'profile' });
      if (!silent) toast.info(`Using your profile city (${profile.city})`);
      return true;
    }
    return false;
  };

  const locate = () => {
    if (near) { setNear(null); return; }
    if (!navigator.geolocation) {
      setLocating(true);
      useProfileLocation().then((ok) => { if (!ok) toast.error('Location is not available in this browser'); }).finally(() => setLocating(false));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setNear({ lat: p.coords.latitude, lng: p.coords.longitude, label: 'your current location', source: 'gps' });
        toast.success(`Showing events within ${radius} km`);
      },
      async () => {
        const ok = await useProfileLocation();
        setLocating(false);
        if (!ok) toast.error('Could not get your location');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };
  const active = Object.entries(f).some(([k, v]) => v && k !== 'q') || near;

  return (
    <div>
      <PageHeader title="Explore events" subtitle="Find a cause, pick a role, make a difference."
        actions={<button className={near ? 'btn-teal' : 'btn-outline'} disabled={locating} onClick={locate} aria-pressed={!!near}>{locating ? <Spinner className="h-4 w-4" /> : <LocateFixed className="h-4 w-4" />}{near ? 'Near me: on' : 'Near me'}</button>} />
      <div className="card mb-6 space-y-4 p-4">
        <div className="flex flex-wrap gap-3">
          <SearchBox value={q} onChange={setQ} placeholder="Search events or NGOs" className="min-w-[14rem] flex-1" />
          <button className="btn-outline" onClick={() => setOpen((o) => !o)} aria-expanded={open}><SlidersHorizontal className="h-4 w-4" />Filters</button>
          {active && <button className="btn-ghost" onClick={() => { setF({ ...blank, q }); setNear(null); }}><X className="h-4 w-4" />Clear</button>}
        </div>
        {near && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-900 dark:bg-teal-500/10 dark:text-teal-200">
            <span>Showing events within <b>{radius} km</b> of <b>{near.label}</b></span>
            <div className="flex flex-wrap items-center gap-2">
              <select className="input !w-auto !py-1 text-xs" value={radius} onChange={(e) => setRadius(e.target.value)} aria-label="Search radius">
                <option value="25">25 km</option>
                <option value="60">60 km</option>
                <option value="100">100 km</option>
                <option value="250">250 km</option>
              </select>
              {near.source === 'gps' && me?.city && <button type="button" className="btn-ghost btn-sm" onClick={() => useProfileLocation(true)}>Use {me.city}</button>}
              <button type="button" className="btn-ghost btn-sm" onClick={() => setNear(null)}>Turn off</button>
            </div>
          </div>
        )}
        {open && (
          <div className="grid animate-fadeUp gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select className="input" value={f.category} onChange={set('category')} aria-label="Category"><option value="">All categories</option>{meta?.categories.map((c) => <option key={c}>{c}</option>)}</select>
            <select className="input" value={f.ngo} onChange={set('ngo')} aria-label="NGO"><option value="">All NGOs</option>{meta?.ngos.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select>
            <select className="input" value={f.city} onChange={set('city')} aria-label="Location"><option value="">All locations</option>{meta?.cities.map((c) => <option key={c}>{c}</option>)}</select>
            <select className="input" value={f.skill} onChange={set('skill')} aria-label="Skill"><option value="">Any skill</option>{meta?.skills.map((c) => <option key={c}>{c}</option>)}</select>
            <label className="text-xs text-slate-500">From<input type="date" className="input mt-1" value={f.from} onChange={set('from')} /></label>
            <label className="text-xs text-slate-500">To<input type="date" className="input mt-1" value={f.to} onChange={set('to')} /></label>
            <select className="input self-end" value={f.status} onChange={set('status')} aria-label="Status"><option value="">Any status</option><option>Upcoming</option><option>Ongoing</option><option>Completed</option><option>Cancelled</option></select>
            <select className="input self-end" value={f.sort} onChange={set('sort')} aria-label="Sort"><option value="">Soonest first</option><option value="date_desc">Latest first</option><option value="newest">Recently added</option></select>
          </div>
        )}
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All', count: activeEvents.length }, { value: 'open', label: 'Open for registration', count: openEvents.length }, { value: 'mine', label: 'My events', count: myEvents.length }]} />
      </div>
      {loading ? <CardsSkeleton n={8} className="h-72" /> : error ? <ErrorBox error={error} onRetry={reload} /> : list.length === 0 ? (
        <Empty title="No events match" hint={near ? `No events found within ${radius} km of ${near.label}. Try widening the radius or clearing filters.` : 'Try clearing some filters.'}
          action={near && <div className="flex flex-wrap justify-center gap-2">{radius !== '250' && <button className="btn-outline btn-sm" onClick={() => setRadius('250')}>Expand to 250 km</button>}<button className="btn-ghost btn-sm" onClick={() => setNear(null)}>Turn off Near me</button></div>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((e) => <EventCard key={e.id} event={e} />)}</div>
      )}
    </div>
  );
}
