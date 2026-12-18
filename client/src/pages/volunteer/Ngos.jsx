import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, MapPin, Star } from 'lucide-react';
import { Badge, Banner, CardsSkeleton, Empty, ErrorBox, PageHeader, SearchBox } from '../../components/ui.jsx';
import { useFetch } from '../../lib/ctx.jsx';

export default function VolNgos() {
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  const meta = useFetch('/ngos/meta/filters').data;
  const p = new URLSearchParams(); if (dq) p.set('q', dq); if (city) p.set('city', city); if (category) p.set('category', category);
  const { data, loading, error, reload } = useFetch(`/ngos?${p}`);
  return (
    <div>
      <PageHeader title="NGO directory" subtitle="Every organisation here has been verified by our team." />
      <div className="card mb-6 flex flex-wrap gap-3 p-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search by name or mission" className="min-w-[14rem] flex-1" />
        <select className="input w-48" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Location"><option value="">All locations</option>{meta?.cities.map((c) => <option key={c}>{c}</option>)}</select>
        <select className="input w-52" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category"><option value="">All categories</option>{meta?.categories.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      {loading ? <CardsSkeleton n={6} className="h-64" /> : error ? <ErrorBox error={error} onRetry={reload} /> : !data.length ? <Empty title="No NGOs found" hint="Try a different search." /> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((n) => (
            <Link key={n.id} to={`/ngos/${n.id}`} className="card group overflow-hidden transition hover:-translate-y-1 hover:shadow-xl animate-fadeUp">
              <Banner src={n.cover_image} category={n.category} className="h-28" />
              <div className="p-4">
                <div className="flex items-center justify-between gap-2"><Badge tone="teal">{n.category}</Badge><Badge tone="green"><BadgeCheck className="h-3 w-3" />Verified</Badge></div>
                <h3 className="mt-2 text-lg font-bold">{n.name}</h3>
                <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" />{n.city}</p>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{n.mission || n.description}</p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-white/10">
                  <span>{n.events_conducted} events</span><span>{n.upcoming_events} upcoming</span><span className="flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{n.rating?.avg ?? '-'}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
