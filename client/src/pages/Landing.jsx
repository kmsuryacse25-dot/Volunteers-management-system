import { Link } from 'react-router-dom';
import { ShieldCheck, Sparkles, QrCode, Award, CalendarCheck, Bell, BarChart3, Users, ArrowRight } from 'lucide-react';
import { Logo, ThemeToggle } from '../components/Layout.jsx';
import { useAuth, homeFor, useFetch } from '../lib/ctx.jsx';
import { EventCard, Skeleton } from '../components/ui.jsx';

const FEATURES = [
  { icon: ShieldCheck, t: 'Verified NGOs only', d: 'Every organisation is reviewed by a Super Admin before it can publish events.' },
  { icon: Sparkles, t: 'AI role matching', d: 'Ranks volunteers by skills, interests, experience and availability, with a clear reason for each match.' },
  { icon: QrCode, t: 'QR attendance', d: 'Volunteers scan the event QR to check in. Hours are tracked automatically.' },
  { icon: Award, t: 'Instant certificates', d: 'Verifiable PDF certificates are issued after every completed event.' },
  { icon: CalendarCheck, t: 'Waitlists & capacity', d: 'Role slots, waiting lists and clash detection keep events organised.' },
  { icon: Bell, t: 'Live notifications', d: 'Registration updates and reminders in the app and by email.' },
];

function Preview() {
  const { user } = useAuth();
  const { data, loading } = useFetch(user ? '/events?sort=newest' : null);
  if (!user) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-16">
      <h2 className="mb-6 text-2xl font-extrabold">Happening soon</h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-64" />) : (data || []).filter((e) => e.registration_open).slice(0, 4).map((e) => <EventCard key={e.id} event={e} />)}
      </div>
    </section>
  );
}

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="absolute inset-x-0 top-0 z-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between p-4">
          <Logo light />
          <div className="flex items-center gap-2 text-white">
            <ThemeToggle className="text-white hover:!bg-white/10" />
            {user ? <Link to={homeFor(user.role)} className="btn-teal">Open dashboard</Link> : (<><Link to="/login" className="btn-ghost !text-white hover:!bg-white/10">Sign in</Link><Link to="/register" className="btn-teal">Get started</Link></>)}
          </div>
        </div>
      </header>

      <section className="gradient-hero relative overflow-hidden px-4 pb-24 pt-32 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
          <div className="animate-fadeUp">
            <span className="badge bg-white/10 text-teal-200"><Sparkles className="h-3 w-3" />Smart volunteer management for NGOs</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] !text-white sm:text-6xl">Connect <span className="text-teal-300">verified NGOs</span> with the right volunteers.</h1>
            <p className="mt-5 max-w-xl text-lg text-navy-100">Publish events, recruit by skill, track attendance and reward every hour given. All in one platform.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-teal px-6 py-3">Volunteer with us <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/register/ngo" className="btn border border-white/30 px-6 py-3 text-white hover:bg-white/10">Register your NGO</Link>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 text-center">
              {[['100%', 'NGOs verified'], ['AI', 'role matching'], ['QR', 'attendance']].map(([a, b]) => <div key={b} className="rounded-2xl bg-white/5 p-3"><dt className="text-2xl font-extrabold text-teal-300">{a}</dt><dd className="text-xs text-navy-200">{b}</dd></div>)}
            </dl>
          </div>
          <div className="relative hidden animate-fadeUp lg:block" aria-hidden="true">
            <div className="rounded-3xl border border-white/10 bg-white/5 p-5 shadow-2xl backdrop-blur">
              <p className="mb-3 text-sm font-semibold text-navy-100">AI recommendation</p>
              {[['Photography', 'Anjali R.', 94], ['First Aid', 'Dr. Imran K.', 91], ['Teaching', 'Priya S.', 88]].map(([r, n, s]) => (
                <div key={r} className="mb-2 flex items-center justify-between rounded-xl bg-navy-900/70 p-3"><div><p className="text-sm font-semibold">{n}</p><p className="text-xs text-navy-200">{r}</p></div><span className="badge bg-teal-500 text-white">{s}% match</span></div>
              ))}
              <div className="mt-3 flex gap-3 text-xs text-navy-200"><span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />48 volunteers</span><span className="flex items-center gap-1"><BarChart3 className="h-3.5 w-3.5" />Live analytics</span></div>
            </div>
          </div>
        </div>
      </section>

      <Preview />

      <section className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-center text-3xl font-extrabold">Everything an NGO and its volunteers need</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.t} className="card p-6 transition hover:-translate-y-1 hover:shadow-xl">
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300"><f.icon className="h-5 w-5" /></span>
              <h3 className="text-lg font-bold">{f.t}</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-white/10">© VolunteerHub · Built for NGOs and the people who power them.</footer>
    </div>
  );
}
