import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import db from '../lib/db.js';
import { validate, HttpError, eventStatus, parseJSON } from '../lib/util.js';
import { auth, requireRole, wrap, PRIVATE_UPLOADS, PUBLIC_UPLOADS } from '../middleware.js';
import { notify, audit } from '../lib/services.js';
import { findConflict } from '../lib/ai.js';
import { profileCompletion, volunteerStats } from '../lib/queries.js';

const unlinkUpload = (dir, ref) => { if (!ref) return; try { fs.unlinkSync(path.join(dir, path.basename(ref))); } catch { } };

const r = Router();
r.use(auth, requireRole('super_admin'));

r.get('/dashboard', wrap(async (_req, res) => {
  const count = (sql, ...a) => db.prepare(sql).get(...a).c;
  const ngoBy = Object.fromEntries(db.prepare('SELECT status, COUNT(*) c FROM ngos GROUP BY status').all().map((x) => [x.status, x.c]));
  const events = db.prepare('SELECT * FROM events').all().map((e) => eventStatus(e));
  const monthly = (table, col) => db.prepare(`SELECT strftime('%Y-%m', ${col}) AS month, COUNT(*) AS n FROM ${table} GROUP BY month ORDER BY month DESC LIMIT 6`).all().reverse();
  const months = [...new Set([...monthly('users', 'created_at'), ...monthly('events', 'created_at'), ...monthly('event_registrations', 'created_at')].map((x) => x.month))].sort().slice(-6);
  const pick = (rows, m) => rows.find((x) => x.month === m)?.n ?? 0;
  const u = monthly('users', 'created_at'), ev = monthly('events', 'created_at'), rg = monthly('event_registrations', 'created_at');
  res.json({
    cards: {
      total_ngos: count('SELECT COUNT(*) c FROM ngos'), pending: (ngoBy.pending || 0) + (ngoBy.more_documents || 0), approved: ngoBy.approved || 0,
      rejected: ngoBy.rejected || 0, suspended: ngoBy.suspended || 0,
      volunteers: count('SELECT COUNT(*) c FROM volunteers'), events: events.length,
      upcoming_events: events.filter((s) => s === 'Upcoming' || s === 'Ongoing').length,
      registrations: count('SELECT COUNT(*) c FROM event_registrations'), volunteer_hours: db.prepare('SELECT COALESCE(SUM(hours),0) h FROM attendance').get().h,
    },
    ngo_status: Object.entries(ngoBy).map(([status, count]) => ({ status, count })),
    activity: months.map((m) => ({ month: m, users: pick(u, m), events: pick(ev, m), registrations: pick(rg, m) })),
    events_by_category: db.prepare('SELECT category, COUNT(*) AS count FROM events GROUP BY category ORDER BY count DESC').all(),
    recent_registrations: db.prepare(`SELECT u.name, u.role, u.unique_id, u.created_at FROM users u WHERE u.role != 'super_admin' ORDER BY u.id DESC LIMIT 6`).all(),
    recent_requests: db.prepare(`SELECT id, name, city, status, created_at FROM ngos WHERE status IN ('pending','more_documents') ORDER BY id DESC LIMIT 6`).all(),
  });
}));

r.get('/ngos', wrap(async (req, res) => {
  const { status, q } = req.query;
  const where = [], args = [];
  if (status) { where.push('n.status = ?'); args.push(status); }
  if (q) { where.push('(n.name LIKE ? OR n.ngo_code LIKE ? OR n.city LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  res.json(db.prepare(`SELECT n.id, n.ngo_code, n.name, n.category, n.city, n.status, n.created_at, u.name AS admin_name, u.email AS admin_email,
      (SELECT COUNT(*) FROM ngo_documents d WHERE d.ngo_id = n.id) AS documents,
      (SELECT COUNT(*) FROM events e WHERE e.ngo_id = n.id) AS events
    FROM ngos n JOIN users u ON u.id = n.user_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY n.id DESC`).all(...args));
}));

r.get('/ngos/:id', wrap(async (req, res) => {
  const n = db.prepare(`SELECT n.*, u.name AS admin_name, u.email AS admin_email, u.unique_id AS admin_unique_id, u.status AS user_status FROM ngos n JOIN users u ON u.id = n.user_id WHERE n.id = ?`).get(req.params.id);
  if (!n) throw new HttpError(404, 'NGO not found');
  res.json({
    ...n,
    documents: db.prepare('SELECT id, doc_type, original_name, mime, size, uploaded_at FROM ngo_documents WHERE ngo_id = ? ORDER BY id').all(n.id),
    history: db.prepare(`SELECT h.*, u.name AS actor FROM ngo_verification_history h LEFT JOIN users u ON u.id = h.acted_by WHERE h.ngo_id = ? ORDER BY h.id DESC`).all(n.id),
  });
}));

const TRANSITIONS = {
  approve: { from: ['pending', 'more_documents', 'rejected'], to: 'approved', needRemarks: false },
  reject: { from: ['pending', 'more_documents'], to: 'rejected', needRemarks: true },
  more_documents: { from: ['pending'], to: 'more_documents', needRemarks: true },
  suspend: { from: ['approved'], to: 'suspended', needRemarks: true },
  reactivate: { from: ['suspended'], to: 'approved', needRemarks: false },
};
r.post('/ngos/:id/decision', wrap(async (req, res) => {
  const { action, remarks } = validate(req.body, { action: { required: true, oneOf: Object.keys(TRANSITIONS) }, remarks: { max: 500 } });
  const t = TRANSITIONS[action];
  if (t.needRemarks && !remarks) throw new HttpError(422, 'Please add remarks explaining the decision', { remarks: 'Required' });
  const n = db.prepare('SELECT * FROM ngos WHERE id = ?').get(req.params.id);
  if (!n) throw new HttpError(404, 'NGO not found');
  if (!t.from.includes(n.status)) throw new HttpError(409, `Cannot ${action.replace('_', ' ')} an NGO that is ${n.status.replace('_', ' ')}`);
  db.transaction(() => {
    db.prepare('UPDATE ngos SET status = ?, remarks = ? WHERE id = ?').run(t.to, remarks || null, n.id);
    db.prepare('INSERT INTO ngo_verification_history (ngo_id, action, remarks, acted_by) VALUES (?,?,?,?)').run(n.id, action === 'approve' ? 'approved' : action === 'reactivate' ? 'reactivated' : action === 'suspend' ? 'suspended' : action === 'reject' ? 'rejected' : 'more_documents', remarks || null, req.user.id);
  })();
  const msgs = {
    approve: ['Your NGO is verified', 'Congratulations! You can now publish events and recruit volunteers.'],
    reject: ['NGO verification rejected', `Reason: ${remarks}`],
    more_documents: ['More documents needed', `Please upload: ${remarks}`],
    suspend: ['Your NGO has been suspended', `Reason: ${remarks}`],
    reactivate: ['Your NGO has been reactivated', 'You can publish events again.'],
  }[action];
  notify(n.user_id, 'verification', msgs[0], msgs[1], '/ngo', { email: true });
  audit(req.user, `ngo.${action}`, 'ngo', n.id, { remarks });
  res.json({ message: `NGO ${t.to.replace('_', ' ')}`, status: t.to });
}));

r.delete('/ngos/:id', wrap(async (req, res) => {
  const n = db.prepare('SELECT * FROM ngos WHERE id = ?').get(req.params.id);
  if (!n) throw new HttpError(404, 'NGO not found');
  const docs = db.prepare('SELECT stored_name FROM ngo_documents WHERE ngo_id = ?').all(n.id);
  const banners = db.prepare('SELECT banner FROM events WHERE ngo_id = ?').all(n.id);
  const affected = db.prepare(`SELECT DISTINCT u.id AS user_id, e.title, e.start_at, e.cancelled, e.completed, e.duration_hours FROM event_registrations r
      JOIN events e ON e.id = r.event_id JOIN volunteers v ON v.id = r.volunteer_id JOIN users u ON u.id = v.user_id
      WHERE e.ngo_id = ? AND r.status IN ('pending','confirmed','waitlisted') AND e.cancelled = 0`).all(n.id).filter((x) => eventStatus(x) === 'Upcoming');
  db.transaction(() => { db.prepare('DELETE FROM users WHERE id = ?').run(n.user_id); })();
  docs.forEach((d) => unlinkUpload(PRIVATE_UPLOADS, d.stored_name));
  [n.logo, n.cover_image, ...banners.map((b) => b.banner)].forEach((f) => unlinkUpload(PUBLIC_UPLOADS, f));
  affected.forEach((a) => notify(a.user_id, 'event', `Event cancelled: ${a.title}`, `${n.name} is no longer on the platform, so this event was removed.`, '/volunteer/events'));
  audit(req.user, 'ngo.removed', 'ngo', n.id, { name: n.name, ngo_code: n.ngo_code });
  res.json({ message: `${n.name} was removed` });
}));

r.get('/volunteers', wrap(async (req, res) => {
  const { q } = req.query;
  res.json(db.prepare(`SELECT v.id, u.id AS user_id, u.unique_id, u.name, u.email, u.status, u.created_at, v.city, v.age, v.phone,
      (SELECT COUNT(*) FROM volunteer_skills s WHERE s.volunteer_id = v.id) AS skills,
      (SELECT COUNT(*) FROM attendance a WHERE a.volunteer_id = v.id) AS events_attended,
      (SELECT COALESCE(SUM(hours),0) FROM attendance a WHERE a.volunteer_id = v.id) AS hours
    FROM volunteers v JOIN users u ON u.id = v.user_id ${q ? 'WHERE u.name LIKE ? OR u.email LIKE ? OR u.unique_id LIKE ?' : ''} ORDER BY u.id DESC`)
    .all(...(q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [])));
}));

r.get('/volunteers/:id', wrap(async (req, res) => {
  const v = db.prepare(`SELECT v.*, u.name, u.email, u.unique_id, u.status, u.created_at, u.id AS user_id FROM volunteers v JOIN users u ON u.id = v.user_id WHERE v.id = ?`).get(req.params.id);
  if (!v) throw new HttpError(404, 'Volunteer not found');
  const skills = db.prepare('SELECT id, skill, level, years FROM volunteer_skills WHERE volunteer_id = ? ORDER BY skill').all(v.id);
  const registrations = db.prepare(`SELECT r.status, ro.title AS role, e.id AS event_id, e.title, e.start_at, n.name AS ngo_name,
      (SELECT hours FROM attendance a WHERE a.event_id = e.id AND a.volunteer_id = r.volunteer_id) AS hours
    FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN event_roles ro ON ro.id = r.role_id JOIN ngos n ON n.id = e.ngo_id
    WHERE r.volunteer_id = ? ORDER BY e.start_at DESC LIMIT 20`).all(v.id);
  res.json({ ...v, interests: parseJSON(v.interests), availability: parseJSON(v.availability), skills, registrations,
    completion: profileCompletion(v, skills.length), stats: volunteerStats(v.id) });
}));

r.delete('/volunteers/:id', wrap(async (req, res) => {
  const v = db.prepare('SELECT v.id, v.user_id, u.name, u.unique_id FROM volunteers v JOIN users u ON u.id = v.user_id WHERE v.id = ?').get(req.params.id);
  if (!v) throw new HttpError(404, 'Volunteer not found');
  const freed = db.prepare(`SELECT r.role_id, e.* FROM event_registrations r JOIN events e ON e.id = r.event_id
      WHERE r.volunteer_id = ? AND r.status IN ('pending','confirmed') AND e.cancelled = 0`).all(v.id).filter((x) => eventStatus(x) === 'Upcoming');
  const promoted = [];
  db.transaction(() => {
    db.prepare('DELETE FROM users WHERE id = ?').run(v.user_id);
    for (const f of freed) {
      const next = db.prepare("SELECT * FROM event_registrations WHERE event_id = ? AND status = 'waitlisted' ORDER BY created_at, id LIMIT 1").get(f.id);
      if (next && !findConflict(next.volunteer_id, f)) {
        db.prepare("UPDATE event_registrations SET status = 'confirmed' WHERE id = ?").run(next.id);
        promoted.push({ next, title: f.title, event_id: f.id });
      }
    }
  })();
  for (const p of promoted) {
    const uid = db.prepare('SELECT user_id FROM volunteers WHERE id = ?').get(p.next.volunteer_id)?.user_id;
    if (uid) notify(uid, 'waitlist', `A spot opened up: ${p.title}`, 'You moved off the waiting list and are confirmed.', `/events/${p.event_id}`, { email: true });
  }
  audit(req.user, 'volunteer.removed', 'volunteer', v.id, { name: v.name, unique_id: v.unique_id });
  res.json({ message: `${v.name} was removed` });
}));

r.patch('/users/:id/status', wrap(async (req, res) => {
  const { status } = validate(req.body, { status: { required: true, oneOf: ['active', 'suspended'] } });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u || u.role === 'super_admin') throw new HttpError(404, 'User not found');
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, u.id);
  audit(req.user, `user.${status}`, 'user', u.id, { name: u.name });
  res.json({ message: `User ${status}` });
}));

r.get('/events', wrap(async (_req, res) => {
  res.json(db.prepare(`SELECT e.*, n.name AS ngo_name,
      (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.id AND r.status != 'cancelled') AS registrations FROM events e JOIN ngos n ON n.id = e.ngo_id ORDER BY e.start_at DESC`).all()
    .map((e) => ({ ...e, status: eventStatus(e) })));
}));

r.get('/logs', wrap(async (req, res) => {
  const { q, action } = req.query;
  const where = [], args = [];
  if (q) { where.push('(actor_name LIKE ? OR action LIKE ? OR details LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (action) { where.push('action LIKE ?'); args.push(`${action}%`); }
  res.json(db.prepare(`SELECT * FROM admin_activity_logs ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 300`).all(...args));
}));

r.get('/reports/platform.csv', wrap(async (_req, res) => {
  const rows = db.prepare(`SELECT n.name, n.ngo_code, n.city, n.status,
      (SELECT COUNT(*) FROM events e WHERE e.ngo_id = n.id) AS events,
      (SELECT COUNT(*) FROM event_registrations r JOIN events e ON e.id = r.event_id WHERE e.ngo_id = n.id AND r.status = 'confirmed') AS confirmed_volunteers,
      (SELECT COALESCE(SUM(a.hours),0) FROM attendance a JOIN events e ON e.id = a.event_id WHERE e.ngo_id = n.id) AS volunteer_hours
    FROM ngos n ORDER BY n.name`).all();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['NGO,NGO ID,City,Status,Events,Confirmed volunteers,Volunteer hours', ...rows.map((x) => Object.values(x).map(esc).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="platform-report.csv"');
  res.send(csv);
}));

export default r;
