import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink } from 'lucide-react';
import { CardsSkeleton, Empty, ErrorBox, PageHeader } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { download, fmtDate } from '../../lib/api.js';

export default function VolCertificates() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/volunteers/me/certificates');
  const get = (c) => download(`/volunteers/me/certificates/${c.code}/pdf`, `certificate-${c.code}.pdf`).catch((e) => toast.error(e.message));
  return (
    <div>
      <PageHeader title="Certificates" subtitle="Issued automatically once an event you attended has ended." />
      {loading ? <CardsSkeleton n={3} className="h-48" /> : error ? <ErrorBox error={error} onRetry={reload} /> : !data.length ? (
        <Empty icon={Award} title="No certificates yet" hint="Check in at an event and your certificate appears after it ends." action={<Link to="/volunteer/events" className="btn-primary btn-sm">Find events</Link>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{data.map((c) => (
          <div key={c.code} className="card animate-fadeUp overflow-hidden">
            <div className="gradient-hero flex items-center gap-3 p-5 text-white"><Award className="h-9 w-9 text-teal-300" /><div><p className="text-xs uppercase tracking-widest text-navy-200">Certificate of Appreciation</p><p className="font-bold">{c.hours} hour{c.hours === 1 ? '' : 's'} volunteered</p></div></div>
            <div className="p-5"><h3 className="font-bold">{c.event_title}</h3><p className="text-sm text-slate-500">{c.ngo_name} · {fmtDate(c.start_at)}</p><p className="mt-2 font-mono text-xs text-slate-400">{c.code}</p>
              <div className="mt-4 flex gap-2"><button className="btn-primary btn-sm flex-1" onClick={() => get(c)}><Download className="h-4 w-4" />Download PDF</button>
                <Link to={`/verify/${c.code}`} className="btn-outline btn-sm" target="_blank" aria-label="Public verification page"><ExternalLink className="h-4 w-4" /></Link></div></div>
          </div>))}</div>
      )}
    </div>
  );
}
