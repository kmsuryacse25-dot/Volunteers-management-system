import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Star } from 'lucide-react';
import { Badge, Confirm, Empty, ErrorBox, Modal, PageHeader, PageLoader, Spinner, StatusBadge, Stars, Table, Tabs } from '../../components/ui.jsx';
import { useFetch, useToast } from '../../lib/ctx.jsx';
import { api, download, fmtDate, fmtTime } from '../../lib/api.js';

export default function VolRegistrations() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/volunteers/me/registrations');
  const [tab, setTab] = useState('upcoming');
  const [cancel, setCancel] = useState(null);
  const [rate, setRate] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <PageLoader />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const live = (r) => !['cancelled', 'rejected'].includes(r.registration_status);
  const groups = {
    upcoming: data.filter((r) => live(r) && r.event_status === 'Upcoming'),
    ongoing: data.filter((r) => live(r) && r.event_status === 'Ongoing'),
    completed: data.filter((r) => live(r) && r.event_status === 'Completed'),
    other: data.filter((r) => !live(r) || r.event_status === 'Cancelled'),
  };
  const rows = groups[tab];

  const doCancel = async () => {
    setBusy(true);
    try { await api(`/events/${cancel.event_id}/register`, { method: 'DELETE' }); toast.success('Registration cancelled'); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); setCancel(null); }
  };
  const submitRating = async () => {
    setBusy(true);
    try { await api(`/feedback/event/${rate.event_id}`, { method: 'POST', body: { rating, comment } }); toast.success('Thanks for your feedback!'); setRate(null); setComment(''); setRating(5); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="My registrations" subtitle="Track every event you have applied to."
        actions={<button className="btn-outline" onClick={() => download('/volunteers/me/report.csv', 'my-participation.csv')}><Download className="h-4 w-4" />Download report</button>} />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'upcoming', label: 'Upcoming', count: groups.upcoming.length }, { value: 'ongoing', label: 'Ongoing', count: groups.ongoing.length },
        { value: 'completed', label: 'Completed', count: groups.completed.length }, { value: 'other', label: 'Cancelled / declined', count: groups.other.length }]} /></div>
      <div className="card">
        {rows.length === 0 ? <div className="p-6"><Empty title="Nothing here" action={tab === 'upcoming' ? <Link to="/volunteer/events" className="btn-primary btn-sm">Find events</Link> : null} /></div> : (
          <Table head={['Event', 'Role', 'Date', 'Status', 'Hours', '']}>
            {rows.map((r) => (
              <tr key={r.registration_id}>
                <td className="td"><Link to={`/events/${r.event_id}`} className="font-semibold hover:text-teal-600">{r.title}</Link><p className="text-xs text-slate-500">{r.ngo_name}</p></td>
                <td className="td">{r.role_title}</td>
                <td className="td whitespace-nowrap">{fmtDate(r.start_at)}<p className="text-xs text-slate-500">{fmtTime(r.start_at)}</p></td>
                <td className="td"><StatusBadge status={r.registration_status} />{r.attended && <Badge tone="teal" className="ml-1">Attended</Badge>}</td>
                <td className="td">{r.hours ?? '-'}</td>
                <td className="td text-right whitespace-nowrap">
                  {r.event_status === 'Upcoming' && live(r) && <button className="btn-outline btn-sm" onClick={() => setCancel(r)}>Cancel</button>}
                  {r.attended && !r.reviewed && <button className="btn-teal btn-sm" onClick={() => setRate(r)}><Star className="h-3.5 w-3.5" />Rate</button>}
                  {r.reviewed && <span className="text-xs text-slate-400">Reviewed</span>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </div>
      <Confirm open={!!cancel} title="Cancel registration?" message={`You will leave "${cancel?.title}". Your spot may go to the waiting list.`} confirmLabel="Cancel registration" danger busy={busy} onConfirm={doCancel} onClose={() => setCancel(null)} />
      <Modal open={!!rate} onClose={() => setRate(null)} title={`Rate ${rate?.ngo_name || ''}`}
        footer={<><button className="btn-outline" onClick={() => setRate(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={submitRating}>{busy && <Spinner className="h-4 w-4" />}Submit</button></>}>
        <p className="mb-3 text-sm text-slate-500">How was "{rate?.title}"?</p><Stars value={rating} onChange={setRating} size="h-8 w-8" />
        <textarea className="input mt-4" rows={3} maxLength={600} placeholder="Share your experience (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      </Modal>
    </div>
  );
}
