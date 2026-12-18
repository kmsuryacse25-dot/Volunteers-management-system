import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, CalendarDays, Building2, UserRound, Award, ClipboardList, PlusCircle, ShieldCheck, Users, ScrollText, LogOut, Menu, X,
  Moon, Sun, Bell, HeartHandshake, Star, ListChecks, ScanLine, Search, CheckCheck,
} from 'lucide-react';
import { useAuth, useTheme, useToast } from '../lib/ctx.jsx';
import { api, getToken, timeAgo } from '../lib/api.js';
import { Avatar, StatusBadge, cx } from './ui.jsx';

export function Logo({ light }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="VolunteerHub home">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-teal-600 shadow-lg shadow-teal-500/30"><HeartHandshake className="h-5 w-5 text-white" /></span>
      <span className={cx('font-display text-lg font-extrabold tracking-tight', light ? 'text-white' : 'text-navy-900 dark:text-white')}>Volunteer<span className="text-teal-400">Hub</span></span>
    </Link>
  );
}

export function ThemeToggle({ className }) {
  const { dark, toggle } = useTheme();
  return (
    <button onClick={toggle} className={cx('rounded-xl p-2 transition hover:bg-slate-100 dark:hover:bg-white/10', className)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const toast = useToast();
  const nav = useNavigate();
  const box = useRef(null);

  const load = () => api('/notifications').then((d) => { setItems(d.items); setUnread(d.unread); }).catch(() => {});
  useEffect(() => {
    load();
    const token = getToken();
    if (!token || typeof EventSource === 'undefined') return undefined;
    const es = new EventSource(`/api/notifications/stream?token=${encodeURIComponent(token)}`);
    es.onmessage = (m) => {
      try {
        const n = JSON.parse(m.data);
        setItems((x) => [n, ...x].slice(0, 50)); setUnread((u) => u + 1);
        toast.info(n.title);
      } catch { }
    };
    return () => es.close();
  }, []);
  useEffect(() => {
    const h = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const readAll = async () => { await api('/notifications/read-all', { method: 'POST' }); setItems((x) => x.map((i) => ({ ...i, is_read: 1 }))); setUnread(0); };
  const openItem = async (n) => {
    setOpen(false);
    if (!n.is_read && n.id) { api(`/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {}); setItems((x) => x.map((i) => (i.id === n.id ? { ...i, is_read: 1 } : i))); setUnread((u) => Math.max(0, u - 1)); }
    if (n.link) nav(n.link);
  };

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-xl p-2 transition hover:bg-slate-100 dark:hover:bg-white/10" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open}>
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(92vw,22rem)] animate-fadeUp overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-navy-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-white/10">
            <p className="font-bold">Notifications</p>
            {unread > 0 && <button onClick={readAll} className="flex items-center gap-1 text-xs font-medium text-teal-600 hover:underline"><CheckCheck className="h-3.5 w-3.5" />Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="p-6 text-center text-sm text-slate-500">You're all caught up.</p>}
            {items.map((n) => (
              <button key={n.id} onClick={() => openItem(n)} className={cx('flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50 dark:border-white/5 dark:hover:bg-white/5', !n.is_read && 'bg-teal-50/60 dark:bg-teal-500/10')}>
                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.is_read ? 'bg-transparent' : 'bg-teal-500')} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{n.title}</span>{n.body && <span className="line-clamp-2 block text-xs text-slate-500">{n.body}</span>}<span className="mt-0.5 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const NAV = {
  volunteer: [
    { to: '/volunteer', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/volunteer/events', label: 'Explore Events', icon: Search },
    { to: '/volunteer/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/volunteer/ngos', label: 'NGO Directory', icon: Building2 },
    { to: '/volunteer/registrations', label: 'My Registrations', icon: ClipboardList },
    { to: '/volunteer/scan', label: 'Check in', icon: ScanLine },
    { to: '/volunteer/certificates', label: 'Certificates', icon: Award },
    { to: '/volunteer/profile', label: 'Profile & Skills', icon: UserRound },
  ],
  ngo_admin: [
    { to: '/ngo', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/ngo/events', label: 'My Events', icon: CalendarDays },
    { to: '/ngo/events/new', label: 'Create Event', icon: PlusCircle },
    { to: '/ngo/feedback', label: 'Reviews & Feedback', icon: Star },
    { to: '/ngo/profile', label: 'NGO Profile', icon: Building2 },
  ],
  super_admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/verification', label: 'NGO Verification', icon: ShieldCheck },
    { to: '/admin/volunteers', label: 'Volunteers', icon: Users },
    { to: '/admin/events', label: 'All Events', icon: ListChecks },
    { to: '/admin/logs', label: 'Audit Log', icon: ScrollText },
  ],
};
const ROLE_LABEL = { volunteer: 'Volunteer', ngo_admin: 'NGO Admin', super_admin: 'Super Admin' };

export default function Layout() {
  const { user, ngo, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const links = NAV[user.role] || [];

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-navy-900 to-navy-950 p-4">
      <div className="mb-6 flex items-center justify-between px-1"><Logo light /><button className="text-white lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button></div>
      <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Main">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} onClick={() => setOpen(false)} className={({ isActive }) => cx('nav-link', isActive && 'nav-link-active')}>
            <l.icon className="h-[18px] w-[18px]" />{l.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-4 rounded-xl bg-white/5 p-3">
        <div className="flex items-center gap-3"><Avatar name={user.name} className="h-9 w-9" />
          <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{user.name}</p><p className="truncate text-xs text-navy-200">{ROLE_LABEL[user.role]} · {user.unique_id}</p></div></div>
        {ngo && <div className="mt-2 flex items-center justify-between text-xs text-navy-200"><span className="truncate">{ngo.name}</span><StatusBadge status={ngo.status} /></div>}
        <button onClick={() => { logout(); nav('/'); }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 py-2 text-sm font-medium text-white transition hover:bg-white/20"><LogOut className="h-4 w-4" />Sign out</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} /><aside className="relative h-full w-72 max-w-[85vw] animate-slideIn">{sidebar}</aside></div>}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-navy-950/80 sm:px-6">
          <button className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-white/10 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <p className="hidden text-sm text-slate-500 lg:block">Welcome back, <span className="font-semibold text-navy-900 dark:text-white">{user.name.split(' ')[0]}</span></p>
          <div className="flex items-center gap-1"><ThemeToggle /><NotificationBell /></div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8"><div className="mx-auto max-w-7xl"><Outlet /></div></main>
      </div>
    </div>
  );
}
