import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, QrCode, XCircle } from 'lucide-react';
import { PageHeader, Section, Spinner } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';

export default function CheckIn() {
  const [sp] = useSearchParams();
  const [token, setToken] = useState(sp.get('token') || '');
  const [state, setState] = useState({ status: 'idle' });
  const ran = useRef(false);

  const submit = async (t = token) => {
    const trimmed = String(t || '').trim();
    let raw = trimmed;
    if (trimmed.includes('token=')) {
      try { raw = new URL(trimmed, location.origin).searchParams.get('token') || trimmed; } catch { raw = trimmed.split('token=').pop()?.split('&')[0] || trimmed; }
    }
    if (!raw?.trim()) return setState({ status: 'error', message: 'Paste the code from the QR link' });
    setState({ status: 'loading' });
    try { const r = await api('/events/attendance/checkin', { method: 'POST', body: { token: raw.trim() } }); setState({ status: 'ok', message: r.message, hours: r.hours }); }
    catch (e) { setState({ status: 'error', message: e.message }); }
  };
  useEffect(() => { if (sp.get('token') && !ran.current) { ran.current = true; submit(sp.get('token')); } }, []);

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Event check-in" subtitle="Scan the QR code displayed at the venue with your phone camera, or paste its link here." />
      <Section>
        {state.status === 'loading' && <div className="flex flex-col items-center gap-3 py-8"><Spinner className="h-8 w-8 text-teal-500" /><p>Checking you in...</p></div>}
        {state.status === 'ok' && <div className="flex flex-col items-center gap-2 py-6 text-center"><CheckCircle2 className="h-14 w-14 text-teal-500" /><h2 className="text-xl font-bold">{state.message}</h2>{state.hours && <p className="text-sm text-slate-500">{state.hours}h added to your volunteering hours.</p>}<Link to="/volunteer/registrations" className="btn-primary mt-3">My registrations</Link></div>}
        {['idle', 'error'].includes(state.status) && (
          <div className="space-y-4">
            {state.status === 'error' && <p className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{state.message}</p>}
            <div className="flex justify-center"><QrCode className="h-16 w-16 text-slate-300" /></div>
            <textarea className="input" rows={3} placeholder="Paste the check-in link or code" value={token} onChange={(e) => setToken(e.target.value)} />
            <button className="btn-primary w-full" onClick={() => submit()}>Check in</button>
          </div>
        )}
      </Section>
    </div>
  );
}
