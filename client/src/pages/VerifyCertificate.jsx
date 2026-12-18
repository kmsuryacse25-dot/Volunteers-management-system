import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, XCircle } from 'lucide-react';
import { Logo } from '../components/Layout.jsx';
import { PageLoader } from '../components/ui.jsx';
import { useFetch } from '../lib/ctx.jsx';
import { fmtDate } from '../lib/api.js';

export default function VerifyCertificate() {
  const { code } = useParams();
  const { data, error, loading } = useFetch(`/volunteers/certificates/verify/${encodeURIComponent(code)}`);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <Logo />
      {loading ? <PageLoader /> : error ? (
        <div className="card flex max-w-md flex-col items-center gap-2 p-8 text-center"><XCircle className="h-12 w-12 text-rose-500" /><h1 className="text-xl font-bold">Certificate not found</h1><p className="text-sm text-slate-500">No certificate matches code <b>{code}</b>.</p></div>
      ) : (
        <div className="card max-w-md animate-fadeUp p-8 text-center">
          <BadgeCheck className="mx-auto h-14 w-14 text-teal-500" /><h1 className="mt-2 text-xl font-bold">Valid certificate</h1>
          <p className="mt-4 text-lg font-extrabold">{data.volunteer}</p>
          <p className="text-sm text-slate-500">volunteered {data.hours}h at <b>{data.event}</b> with {data.ngo}</p>
          <p className="mt-3 text-xs text-slate-400">Issued {fmtDate(`${data.issued_at.replace(' ', 'T')}Z`)} · {data.code}</p>
        </div>
      )}
      <Link to="/" className="text-sm text-teal-600 hover:underline">Back to home</Link>
    </div>
  );
}
