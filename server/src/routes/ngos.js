import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import db from '../lib/db.js';
import { validate, HttpError, eventStatus, lookupCityCoords, CATEGORIES } from '../lib/util.js';
import { auth, requireRole, ngoOwner, wrap, uploadDocs, uploadImages, PRIVATE_UPLOADS } from '../middleware.js';
import { hydrateEvents, EVENT_SELECT, ngoRating } from '../lib/queries.js';
import { notifyRole, audit } from '../lib/services.js';

const r = Router();
r.use(auth);

const publicNgo = (n) => ({
  id: n.id, ngo_code: n.ngo_code, name: n.name, description: n.description, mission: n.mission, category: n.category,
  contact_email: n.contact_email, contact_phone: n.contact_phone, website: n.website, address: n.address, city: n.city,
  lat: n.lat, lng: n.lng, logo: n.logo, cover_image: n.cover_image, status: n.status, created_at: n.created_at,
});

function ngoStats(id) {
  const events = db.prepare('SELECT COUNT(*) c FROM events WHERE ngo_id = ? AND cancelled = 0').get(id).c;
  const volunteers = db.prepare(`SELECT COUNT(DISTINCT r.volunteer_id) c FROM event_registrations r JOIN events e ON e.id = r.event_id
    WHERE e.ngo_id = ? AND r.status = 'confirmed'`).get(id).c;
  const hours = db.prepare(`SELECT COALESCE(SUM(a.hours),0) h FROM attendance a JOIN events e ON e.id = a.event_id WHERE e.ngo_id = ?`).get(id).h;
  return { events_conducted: events, volunteers_engaged: volunteers, volunteer_hours: hours, rating: ngoRating(id) };
}

r.get('/', wrap(async (req, res) => {
  const { q, city, category } = req.query;
  const where = ["status = 'approved'"], args = [];
  if (q) { where.push('(name LIKE ? OR description LIKE ? OR mission LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (city) { where.push('city LIKE ?'); args.push(`%${city}%`); }
  if (category) { where.push('category = ?'); args.push(category); }
  const rows = db.prepare(`SELECT * FROM ngos WHERE ${where.join(' AND ')} ORDER BY name`).all(...args);
  res.json(rows.map((n) => ({
    ...publicNgo(n), ...ngoStats(n.id),
    upcoming_events: db.prepare(`SELECT COUNT(*) c FROM events WHERE ngo_id = ? AND cancelled = 0 AND completed = 0 AND start_at > ?`).get(n.id, new Date().toISOString()).c,
  })));
}));

r.get('/meta/filters', wrap(async (_req, res) => {
  res.json({
    cities: db.prepare("SELECT DISTINCT city FROM ngos WHERE status = 'approved' ORDER BY city").all().map((x) => x.city),
    categories: CATEGORIES,
  });
}));

r.get('/me', requireRole('ngo_admin'), ngoOwner, wrap(async (req, res) => {
  const docs = db.prepare('SELECT id, doc_type, original_name, mime, size, uploaded_at FROM ngo_documents WHERE ngo_id = ? ORDER BY id').all(req.ngo.id);
  const history = db.prepare(`SELECT h.*, u.name AS actor FROM ngo_verification_history h LEFT JOIN users u ON u.id = h.acted_by WHERE h.ngo_id = ? ORDER BY h.id DESC`).all(req.ngo.id);
  res.json({ ...publicNgo(req.ngo), registration_number: req.ngo.registration_number, remarks: req.ngo.remarks, documents: docs, history, ...ngoStats(req.ngo.id) });
}));

r.put('/me', requireRole('ngo_admin'), ngoOwner, uploadImages.fields([{ name: 'logo', maxCount: 1 }, { name: 'cover_image', maxCount: 1 }]), wrap(async (req, res) => {
  const b = validate(req.body, {
    description: { required: true, min: 20, max: 1500 }, mission: { max: 300 }, contact_email: { required: true, type: 'email' },
    contact_phone: { required: true, type: 'phone' }, website: { max: 120 }, address: { required: true, min: 5, max: 250 }, city: { required: true, max: 60 },
    lat: { type: 'number', min: -90, max: 90 }, lng: { type: 'number', min: -180, max: 180 },
  });
  const logo = req.files?.logo?.[0] ? `/uploads/${req.files.logo[0].filename}` : req.ngo.logo;
  const cover = req.files?.cover_image?.[0] ? `/uploads/${req.files.cover_image[0].filename}` : req.ngo.cover_image;
  const cityChanged = b.city.toLowerCase() !== String(req.ngo.city || '').toLowerCase();
  const cityCoords = lookupCityCoords(b.city);
  const lat = b.lat ?? (cityChanged ? (cityCoords?.lat ?? null) : (req.ngo.lat ?? cityCoords?.lat ?? null));
  const lng = b.lng ?? (cityChanged ? (cityCoords?.lng ?? null) : (req.ngo.lng ?? cityCoords?.lng ?? null));
  db.prepare(`UPDATE ngos SET description=?, mission=?, contact_email=?, contact_phone=?, website=?, address=?, city=?, lat=?, lng=?, logo=?, cover_image=? WHERE id=?`)
    .run(b.description, b.mission ?? null, b.contact_email, b.contact_phone, b.website ?? null, b.address, b.city, lat, lng, logo, cover, req.ngo.id);
  res.json(publicNgo(db.prepare('SELECT * FROM ngos WHERE id = ?').get(req.ngo.id)));
}));

r.post('/me/documents', requireRole('ngo_admin'), ngoOwner, uploadDocs.array('documents', 6), wrap(async (req, res) => {
  if (!req.files?.length) throw new HttpError(422, 'Choose at least one file');
  if (req.ngo.status === 'suspended') throw new HttpError(403, 'Your NGO is suspended');
  const types = [].concat(req.body.doc_types || []);
  const ins = db.prepare('INSERT INTO ngo_documents (ngo_id, doc_type, original_name, stored_name, mime, size) VALUES (?,?,?,?,?,?)');
  req.files.forEach((f, i) => ins.run(req.ngo.id, String(types[i] || 'Supporting Document').slice(0, 60), f.originalname.slice(0, 120), f.filename, f.mimetype, f.size));
  if (['more_documents', 'rejected'].includes(req.ngo.status)) {
    db.prepare("UPDATE ngos SET status = 'pending', remarks = NULL WHERE id = ?").run(req.ngo.id);
    db.prepare('INSERT INTO ngo_verification_history (ngo_id, action, remarks, acted_by) VALUES (?,?,?,?)').run(req.ngo.id, 'resubmitted', 'Additional documents uploaded', req.user.id);
    notifyRole('super_admin', 'verification', 'NGO resubmitted documents', `${req.ngo.name} uploaded additional documents.`, '/admin/verification');
  }
  res.status(201).json({ message: 'Documents uploaded' });
}));

r.get('/:id/documents/:docId/file', wrap(async (req, res) => {
  const doc = db.prepare('SELECT d.*, n.user_id FROM ngo_documents d JOIN ngos n ON n.id = d.ngo_id WHERE d.id = ? AND d.ngo_id = ?').get(req.params.docId, req.params.id);
  if (!doc) throw new HttpError(404, 'Document not found');
  const allowed = req.user.role === 'super_admin' || (req.user.role === 'ngo_admin' && doc.user_id === req.user.id);
  if (!allowed) throw new HttpError(403, 'You do not have access to this document');
  const file = path.join(PRIVATE_UPLOADS, path.basename(doc.stored_name));
  if (!fs.existsSync(file)) throw new HttpError(404, 'File missing on server');
  if (req.user.role === 'super_admin') audit(req.user, req.query.download ? 'document.downloaded' : 'document.viewed', 'ngo', doc.ngo_id, { doc: doc.doc_type });
  res.setHeader('Content-Type', doc.mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${doc.original_name.replace(/[^\w.\- ]/g, '_')}"`);
  fs.createReadStream(file).pipe(res);
}));

r.get('/me/dashboard', requireRole('ngo_admin'), ngoOwner, wrap(async (req, res) => {
  const id = req.ngo.id;
  const events = db.prepare('SELECT * FROM events WHERE ngo_id = ?').all(id);
  const withStatus = events.map((e) => ({ ...e, status: eventStatus(e) }));
  const count = (s) => withStatus.filter((e) => e.status === s).length;
  const eventStats = db.prepare(`
    SELECT e.id, e.title, e.start_at,
      (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.id AND r.status IN ('pending','confirmed','waitlisted')) AS registered,
      (SELECT COUNT(*) FROM event_registrations r WHERE r.event_id = e.id AND r.status = 'confirmed') AS confirmed,
      (SELECT COUNT(*) FROM attendance a WHERE a.event_id = e.id) AS attended,
      COALESCE(e.max_volunteers, (SELECT COALESCE(SUM(slots),0) FROM event_roles ro WHERE ro.event_id = e.id)) AS capacity
    FROM events e WHERE e.ngo_id = ? AND e.cancelled = 0 ORDER BY e.start_at DESC LIMIT 8`).all(id).reverse();
  const roleRows = db.prepare(`
    SELECT ro.title AS role,
      (SELECT COUNT(*) FROM event_registrations r WHERE r.role_id = ro.id AND r.status IN ('pending','confirmed')) AS registered,
      (SELECT COUNT(*) FROM event_registrations r WHERE r.role_id = ro.id AND r.status = 'confirmed') AS confirmed
    FROM event_roles ro JOIN events e ON e.id = ro.event_id
    WHERE e.ngo_id = ? AND e.cancelled = 0 AND e.completed = 0`).all(id);
  const roleAgg = {};
  for (const x of roleRows) {
    roleAgg[x.role] ||= { role: x.role, confirmed: 0, registered: 0 };
    roleAgg[x.role].confirmed += x.confirmed; roleAgg[x.role].registered += x.registered;
  }
  const roleStats = Object.values(roleAgg).sort((a, b) => b.confirmed - a.confirmed).slice(0, 8);
  const monthly = db.prepare(`SELECT strftime('%Y-%m', r.created_at) AS month, COUNT(*) AS registrations
    FROM event_registrations r JOIN events e ON e.id = r.event_id WHERE e.ngo_id = ? GROUP BY month ORDER BY month DESC LIMIT 6`).all(id).reverse();
  const recent = db.prepare(`SELECT r.id, r.status, r.created_at, u.name AS volunteer, e.title AS event, ro.title AS role FROM event_registrations r
    JOIN events e ON e.id = r.event_id JOIN volunteers v ON v.id = r.volunteer_id JOIN users u ON u.id = v.user_id JOIN event_roles ro ON ro.id = r.role_id
    WHERE e.ngo_id = ? ORDER BY r.id DESC LIMIT 8`).all(id);
  const totals = db.prepare(`SELECT COUNT(DISTINCT r.volunteer_id) AS volunteers, COUNT(*) AS registrations,
      SUM(CASE WHEN r.status = 'pending' THEN 1 ELSE 0 END) AS pending FROM event_registrations r JOIN events e ON e.id = r.event_id
      WHERE e.ngo_id = ? AND r.status IN ('pending','confirmed','waitlisted')`).get(id);
  const attendance = db.prepare(`SELECT COUNT(*) c, COALESCE(SUM(a.hours),0) h FROM attendance a JOIN events e ON e.id = a.event_id WHERE e.ngo_id = ?`).get(id);
  res.json({
    ngo: { id, name: req.ngo.name, status: req.ngo.status, ngo_code: req.ngo.ngo_code },
    cards: { total_events: events.length, upcoming: count('Upcoming') + count('Ongoing'), completed: count('Completed'), cancelled: count('Cancelled'),
      volunteers: totals.volunteers, registrations: totals.registrations, pending_approvals: totals.pending || 0, attendance_records: attendance.c, volunteer_hours: attendance.h },
    event_stats: eventStats, role_stats: roleStats, monthly_registrations: monthly, recent_registrations: recent, rating: ngoRating(id),
  });
}));

r.get('/:id', wrap(async (req, res) => {
  const n = db.prepare('SELECT * FROM ngos WHERE id = ?').get(req.params.id);
  const isOwner = n && req.user.role === 'ngo_admin' && n.user_id === req.user.id;
  if (!n || (n.status !== 'approved' && req.user.role !== 'super_admin' && !isOwner)) throw new HttpError(404, 'NGO not found');
  const rows = db.prepare(`${EVENT_SELECT} WHERE e.ngo_id = ? ORDER BY e.start_at DESC`).all(n.id);
  const all = hydrateEvents(rows, req.user.role === 'volunteer' ? db.prepare('SELECT id FROM volunteers WHERE user_id = ?').get(req.user.id)?.id : null);
  const reviews = db.prepare(`SELECT f.rating, f.comment, f.created_at, e.title AS event, SUBSTR(u.name, 1, INSTR(u.name || ' ', ' ') - 1) AS reviewer
    FROM feedback f JOIN events e ON e.id = f.event_id JOIN users u ON u.id = f.from_user_id
    WHERE f.ngo_id = ? AND f.kind = 'volunteer_to_ngo' ORDER BY f.id DESC LIMIT 10`).all(n.id);
  res.json({
    ...publicNgo(n), ...ngoStats(n.id), verified: n.status === 'approved',
    upcoming_events: all.filter((e) => ['Upcoming', 'Ongoing'].includes(e.status)).reverse(),
    past_events: all.filter((e) => e.status === 'Completed'),
    reviews,
  });
}));

export default r;
