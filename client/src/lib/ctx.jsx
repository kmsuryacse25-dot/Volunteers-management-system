import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { api, getToken, setToken } from './api.js';

const ThemeCtx = createContext({ dark: false, toggle() {} });
export const useTheme = () => useContext(ThemeCtx);
export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = useCallback(() => {
    setDark((d) => {
      const next = !d;
      document.documentElement.classList.toggle('dark', next);
      try { localStorage.setItem('vh_theme', next ? 'dark' : 'light'); } catch { }
      return next;
    });
  }, []);
  return <ThemeCtx.Provider value={{ dark, toggle }}>{children}</ThemeCtx.Provider>;
}

const ToastCtx = createContext({ push() {} });
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, kind = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setItems((x) => [...x, { id, message, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500);
  }, []);
  const api2 = useMemo(() => ({
    push, success: (m) => push(m, 'success'), error: (m) => push(m, 'error'), info: (m) => push(m, 'info'),
  }), [push]);
  const icon = { success: <CheckCircle2 className="h-5 w-5 text-teal-500" />, error: <XCircle className="h-5 w-5 text-rose-500" />, info: <Info className="h-5 w-5 text-sky-500" /> };
  return (
    <ToastCtx.Provider value={api2}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[min(92vw,22rem)] flex-col gap-2" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex animate-slideIn items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg dark:border-white/10 dark:bg-navy-800">
            {icon[t.kind]}
            <p className="flex-1 text-sm text-slate-700 dark:text-slate-100">{t.message}</p>
            <button onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))} aria-label="Dismiss" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ngo, setNgo] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  const apply = useCallback((s) => { setToken(s.token); setUser(s.user); setNgo(s.ngo || null); return s; }, []);
  const logout = useCallback(() => { setToken(null); setUser(null); setNgo(null); }, []);
  const refresh = useCallback(async () => {
    try { const s = await api('/auth/me'); setUser(s.user); setNgo(s.ngo || null); }
    catch { logout(); }
  }, [logout]);

  useEffect(() => { if (getToken()) refresh().finally(() => setLoading(false)); }, [refresh]);
  useEffect(() => {
    const h = () => logout();
    window.addEventListener('vh:unauthorized', h);
    return () => window.removeEventListener('vh:unauthorized', h);
  }, [logout]);

  const login = useCallback(async (identifier, password) => apply(await api('/auth/login', { method: 'POST', body: { identifier, password } })), [apply]);
  const value = useMemo(() => ({ user, ngo, loading, login, logout, refresh, apply }), [user, ngo, loading, login, logout, refresh, apply]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const homeFor = (role) => ({ super_admin: '/admin', ngo_admin: '/ngo', volunteer: '/volunteer' }[role] || '/');

export function useFetch(path, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (path === null) return undefined;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path).then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState({ data: null, error, loading: false }));
    return () => { alive = false; };
  }, [path, tick, ...deps]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
