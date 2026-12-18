import { Router } from 'express';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import db from '../lib/db.js';
import { validate, HttpError, parseJSON, cleanSkills, eventStatus, eventEnd, haversineKm, lookupCityCoords, CATEGORIES } from '../lib/util.js';
import { auth, requireRole, approvedNgo, volunteerOnly, wrap, uploadImages, JWT_SECRET } from '../middleware.js';
import { hydrateEvents, EVENT_SELECT, issueDueCertificates } from '../lib/queries.js';
import { planRole, ensureRole, peerSkills, saveAllocation, allocateEvent, rankCandidates, scoreVolunteerForRole, loadVolunteer, findConflict, polishReasons } from '../lib/ai.js';
import { notify, audit } from '../lib/services.js';

const r = Router();
r.use(auth);

const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';
const myVolId = (user) => db.prepare('SELECT id FROM volunteers WHERE user_id = ?').get(user.id)?.id ?? null;

function loadOwnedEvent(req) {
  const e = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!e) throw new HttpError(404, 'Event not found');
  if (req.user.role === 'ngo_admin') {
    const ngo = db.prepare('SELECT * FROM ngos WHERE user_id = ?').get(req.user.id);
    if (!ngo || ngo.id !== e.ngo_id) throw new HttpError(403, 'This event belongs to another NGO');
    if (ngo.status !== 'approved') throw new HttpError(403, 'Your NGO is not verified');
    req.ngo = ngo;
  } else if (req.user.role !== 'super_admin') throw new HttpError(403, 'Not allowed');
  e.roles = db.prepare('SELECT * FROM event_roles WHERE event_id = ?').all(e.id);
  return e;
}
const ngoUserOf = (ngoId) => db.prepare('SELECT user_id FROM ngos WHERE id = ?').get(ngoId)?.user_id;
const userOfVolunteer = (vid) => db.prepare('SELECT user_id FROM volunteers WHERE id = ?').get(vid)?.user_id;

r.get('/', wrap(async (req, res) => {
  const { q, ngo, category, city, from, to, skill, status, near, radius, mine, sort } = req.query;
  const where = [], args = [];
  if (mine && req.user.role === 'ngo_admin') {
    const n = db.prepare('SELECT id FROM ngos WHERE user_id = ?').get(req.user.id);
    where.push('e.ngo_id = ?'); args.push(n?.id ?? -1);
  } else if (req.user.role !== 'super_admin') where.push("n.status = 'approved'");
  if (q) { where.push('(e.title LIKE ? OR e.description LIKE ? OR n.name LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (ngo) { if (/^\d+$/.test(ngo)) { where.push('e.ngo_id = ?'); args.push(Number(ngo)); } else { where.push('n.name LIKE ?'); args.push(`%${ngo}%`); } }
  if (category) { where.push('e.category = ?'); args.push(category); }
  if (city) { where.push('e.city LIKE ?'); args.push(`%${city}%`); }
  if (from) { where.push('e.start_at >= ?'); args.push(new Date(from).toISOString()); }
  if (to) { const d = new Date(to); d.setHours(23, 59, 59, 999); where.push('e.start_at <= ?'); args.push(d.toISOString()); }
  if (skill) { where.push('(e.skills_needed LIKE ? OR EXISTS (SELECT 1 FROM event_roles ro WHERE ro.event_id = e.id AND ro.skills LIKE ?))'); args.push(`%${skill}%`, `%${skill}%`); }
  const rows = db.prepare(`${EVENT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.start_at ASC`).all(...args);
  let list = hydrateEvents(rows, req.user.role === 'volunteer' ? myVolId(req.user) : null);
  if (status) list = list.filter((e) => e.status.toLowerCase() === String(status).toLowerCase());
  if (near) {
    let lat, lng, nearCity = null;
    if (String(near).startsWith('city:')) {
      nearCity = String(near).slice(5).trim();
      const c = lookupCityCoords(nearCity);
      if (c) { lat = c.lat; lng = c.lng; }
    } else {
      [lat, lng] = String(near).split(',').map(Number);
    }
    const maxKm = Number(radius) || 50;
    const cityCache = new Map();
    const resolveCoords = (city, curLat, curLng) => {
      if (curLat != null && curLng != null) return { lat: curLat, lng: curLng };
      const key = String(city || '').trim().toLowerCase();
      if (!key) return null;
      if (cityCache.has(key)) return cityCache.get(key);
      const fromLookup = lookupCityCoords(key);
      const fromDb = fromLookup || db.prepare('SELECT lat, lng FROM events WHERE LOWER(city) = ? AND lat IS NOT NULL AND lng IS NOT NULL LIMIT 1').get(key)
        || db.prepare('SELECT lat, lng FROM ngos WHERE LOWER(city) = ? AND lat IS NOT NULL AND lng IS NOT NULL LIMIT 1').get(key);
      const found = fromDb ? { lat: fromDb.lat, lng: fromDb.lng } : null;
      cityCache.set(key, found);
      return found;
    };
    if (nearCity && (!Number.isFinite(lat) || !Number.isFinite(lng))) {
      const c = resolveCoords(nearCity, null, null);
      if (c) { lat = c.lat; lng = c.lng; }
    }
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      list = list.map((e) => {
        const coords = resolveCoords(e.city, e.lat, e.lng);
        return { ...e, distance_km: coords ? haversineKm(lat, lng, coords.lat, coords.lng) : null };
      }).filter((e) => e.distance_km != null && e.distance_km <= maxKm).sort((a, b) => a.distance_km - b.distance_km);
    } else if (nearCity) {
      list = list.filter((e) => String(e.city || '').trim().toLowerCase() === nearCity.toLowerCase())
        .map((e) => ({ ...e, distance_km: 0 }));
    }
  } else if (sort === 'newest') list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  else if (sort === 'date_desc') list.reverse();
  res.json(list.slice(0, 300));
}));

r.get('/meta', wrap(async (_req, res) => {
  res.json({
    categories: CATEGORIES,
    cities: db.prepare("SELECT DISTINCT e.city FROM events e JOIN ngos n ON n.id = e.ngo_id WHERE n.status = 'approved' ORDER BY e.city").all().map((x) => x.city),
    skills: cleanSkills([...db.prepare('SELECT skills_needed AS s FROM events').all(), ...db.prepare('SELECT skills AS s FROM event_roles').all()].flatMap((x) => parseJSON(x.s))).sort(),
    ngos: db.prepare("SELECT id, name FROM ngos WHERE status = 'approved' ORDER BY name").all(),
  });
}));

r.post('/attendance/checkin', requireRole('volunteer'), volunteerOnly, wrap(async (req, res) => {
  let payload;
  try { payload = jwt.verify(String(req.body.token || ''), JWT_SECRET); } catch { throw new HttpError(400, 'This QR code is invalid or expired'); }
  if (payload.k !== 'checkin') throw new HttpError(400, 'Not an attendance QR code');
  const e = db.prepare('SELECT * FROM events WHERE id = ?').get(payload.eid);
  if (!e || e.cancelled) throw new HttpError(404, 'Event not found or cancelled');
  const reg = db.prepare("SELECT * FROM event_registrations WHERE event_id = ? AND volunteer_id = ? AND status = 'confirmed'").get(e.id, req.vol.id);
  if (!reg) throw new HttpError(403, 'You are not a confirmed volunteer for this event');
  const now = Date.now(), start = new Date(e.start_at).getTime(), end = eventEnd(e).getTime();
  if (now < start - 3600_000) throw new HttpError(400, 'Check-in opens 1 hour before the event starts');
  if (now > end + 2 * 3600_000) throw new HttpError(400, 'Check-in for this event has closed');
  const done = db.prepare('SELECT 1 FROM attendance WHERE event_id = ? AND volunteer_id = ?').get(e.id, req.vol.id);
  if (done) return res.json({ message: 'You are already checked in', event: e.title });
  db.prepare('INSERT INTO attendance (event_id, volunteer_id, hours, method) VALUES (?,?,?,?)').run(e.id, req.vol.id, e.duration_hours, 'qr');
  notify(req.user.id, 'attendance', 'Attendance recorded', `You are checked in to ${e.title}. ${e.duration_hours}h added to your volunteering hours.`, '/volunteer/registrations');
  res.json({ message: `Checked in to ${e.title}`, event: e.title, hours: e.duration_hours });
}));

r.get('/:id', wrap(async (req, res) => {
  const row = db.prepare(`${EVENT_SELECT} WHERE e.id = ?`).get(req.params.id);
  if (!row) throw new HttpError(404, 'Event not found');
  if (row.ngo_status !== 'approved' && req.user.role !== 'super_admin') {
    const own = db.prepare('SELECT 1 FROM ngos WHERE id = ? AND user_id = ?').get(row.ngo_id, req.user.id);
    if (!own) throw new HttpError(404, 'Event not found');
  }
  const [e] = hydrateEvents([row], req.user.role === 'volunteer' ? myVolId(req.user) : null);
  e.ngo = db.prepare('SELECT id, name, city, logo, category, contact_email, contact_phone FROM ngos WHERE id = ?').get(row.ngo_id);
  e.reviews = db.prepare(`SELECT rating, comment, created_at FROM feedback WHERE event_id = ? AND kind = 'volunteer_to_ngo' ORDER BY id DESC LIMIT 5`).all(row.id);
  res.json(e);
}));

const eventRules = {
  title: { required: true, min: 3, max: 120 }, description: { required: true, min: 20, max: 3000 }, category: { required: true, oneOf: CATEGORIES },
  start_at: { required: true, type: 'date' }, duration_hours: { required: true, type: 'number', min: 0.5, max: 72 },
  venue: { required: true, min: 3, max: 150 }, city: { required: true, max: 60 }, registration_deadline: { required: true, type: 'date' },
  max_volunteers: { required: true, type: 'int', min: 1, max: 5000 }, min_age: { type: 'int', min: 10, max: 80, default: 16 },
  lat: { type: 'number', min: -90, max: 90 }, lng: { type: 'number', min: -180, max: 180 },
};
function parseSkills(raw) {
  let list = raw;
  if (typeof raw === 'string') { try { list = JSON.parse(raw); } catch { list = raw.split(','); } }
  return cleanSkills(list);
}
const activeCount = (eventId) => db.prepare("SELECT COUNT(*) c FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed')").get(eventId).c;
const capacityOf = (e) => e.max_volunteers ?? db.prepare('SELECT COALESCE(SUM(slots),0) s FROM event_roles WHERE event_id = ?').get(e.id).s;
function checkDates(b, { requireFuture }) {
  if (requireFuture && new Date(b.start_at) <= new Date()) throw new HttpError(422, 'Event must start in the future', { start_at: 'Choose a future date' });
  if (new Date(b.registration_deadline) > new Date(b.start_at)) throw new HttpError(422, 'Deadline must be before the event starts', { registration_deadline: 'Must be before the start' });
}

r.post('/', requireRole('ngo_admin'), approvedNgo, uploadImages.single('banner'), wrap(async (req, res) => {
  const b = validate(req.body, eventRules);
  checkDates(b, { requireFuture: true });
  const skills = parseSkills(req.body.skills_needed);
  const cityCoords = lookupCityCoords(b.city);
  const sameCity = String(b.city).trim().toLowerCase() === String(req.ngo.city || '').trim().toLowerCase();
  const lat = b.lat ?? (sameCity ? (req.ngo.lat ?? cityCoords?.lat ?? null) : (cityCoords?.lat ?? null));
  const lng = b.lng ?? (sameCity ? (req.ngo.lng ?? cityCoords?.lng ?? null) : (cityCoords?.lng ?? null));
  const id = Number(db.prepare(`INSERT INTO events (ngo_id, title, description, category, start_at, duration_hours, venue, city, lat, lng, banner, registration_deadline, min_age, max_volunteers, skills_needed)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(req.ngo.id, b.title, b.description, b.category, new Date(b.start_at).toISOString(), b.duration_hours, b.venue, b.city,
      lat, lng, req.file ? `/uploads/${req.file.filename}` : null,
      new Date(b.registration_deadline).toISOString(), b.min_age, b.max_volunteers, JSON.stringify(skills)).lastInsertRowid);
  audit(req.user, 'event.created', 'event', id, { title: b.title });
  res.status(201).json({ id });
}));

r.put('/:id', requireRole('ngo_admin'), uploadImages.single('banner'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  if (e.cancelled || e.completed) throw new HttpError(409, 'Cancelled or completed events cannot be edited');
  const b = validate(req.body, eventRules);
  checkDates(b, { requireFuture: false });
  const skills = parseSkills(req.body.skills_needed);
  if (b.max_volunteers < activeCount(e.id)) throw new HttpError(409, `${activeCount(e.id)} volunteers are already registered; the limit cannot go lower`, { max_volunteers: 'Lower than current registrations' });
  const cityChanged = String(b.city).trim().toLowerCase() !== String(e.city || '').trim().toLowerCase();
  const cityCoords = lookupCityCoords(b.city);
  const lat = b.lat ?? (cityChanged ? (cityCoords?.lat ?? null) : (e.lat ?? cityCoords?.lat ?? null));
  const lng = b.lng ?? (cityChanged ? (cityCoords?.lng ?? null) : (e.lng ?? cityCoords?.lng ?? null));
  const nextStart = new Date(b.start_at).toISOString();
  db.prepare(`UPDATE events SET title=?, description=?, category=?, start_at=?, duration_hours=?, venue=?, city=?, lat=?, lng=?, banner=?, registration_deadline=?, min_age=?, max_volunteers=?, skills_needed=? WHERE id=?`)
    .run(b.title, b.description, b.category, nextStart, b.duration_hours, b.venue, b.city, lat, lng,
      req.file ? `/uploads/${req.file.filename}` : e.banner, new Date(b.registration_deadline).toISOString(), b.min_age, b.max_volunteers, JSON.stringify(skills), e.id);
  if (nextStart !== e.start_at) db.prepare('UPDATE event_registrations SET reminder_sent = 0 WHERE event_id = ?').run(e.id);
  if (nextStart !== e.start_at || b.venue !== e.venue) {
    for (const g of db.prepare("SELECT volunteer_id FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed','waitlisted')").all(e.id))
      notify(userOfVolunteer(g.volunteer_id), 'event_update', `Event updated: ${b.title}`, `New schedule/venue: ${new Date(b.start_at).toLocaleString('en-IN')} at ${b.venue}.`, `/events/${e.id}`, { email: true });
  }
  audit(req.user, 'event.updated', 'event', e.id);
  res.json({ id: e.id });
}));

r.delete('/:id', requireRole('ngo_admin', 'super_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const regs = db.prepare("SELECT volunteer_id FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed','waitlisted')").all(e.id);
  if (e.completed || db.prepare('SELECT 1 FROM attendance WHERE event_id = ?').get(e.id)) throw new HttpError(409, 'Events with attendance records are kept for history. Cancel it instead.');
  for (const g of regs) notify(userOfVolunteer(g.volunteer_id), 'event_cancelled', `Event removed: ${e.title}`, 'The organiser deleted this event.', '/volunteer/registrations', { email: true });
  db.prepare('DELETE FROM events WHERE id = ?').run(e.id);
  audit(req.user, 'event.deleted', 'event', e.id, { title: e.title });
  res.json({ message: 'Event deleted' });
}));

r.patch('/:id/status', requireRole('ngo_admin', 'super_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const { action } = validate(req.body, { action: { required: true, oneOf: ['cancel', 'complete', 'reopen'] } });
  const regs = db.prepare("SELECT volunteer_id FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed','waitlisted')").all(e.id);
  if (action === 'cancel') {
    if (e.completed) throw new HttpError(409, 'Completed events cannot be cancelled');
    db.prepare('UPDATE events SET cancelled = 1 WHERE id = ?').run(e.id);
    for (const g of regs) notify(userOfVolunteer(g.volunteer_id), 'event_cancelled', `Event cancelled: ${e.title}`, 'We are sorry - this event has been cancelled.', '/volunteer/registrations', { email: true });
  } else if (action === 'complete') {
    if (e.cancelled) throw new HttpError(409, 'Cancelled events cannot be completed');
    if (new Date(e.start_at) > new Date()) throw new HttpError(409, 'The event has not started yet');
    db.prepare('UPDATE events SET completed = 1 WHERE id = ?').run(e.id);
    const issued = issueDueCertificates();
    for (const g of regs) notify(userOfVolunteer(g.volunteer_id), 'event_completed', `Thank you for volunteering: ${e.title}`,
      'Your certificate (if you attended) is ready, and you can now rate the event.', '/volunteer/registrations');
    audit(req.user, 'event.completed', 'event', e.id, { certificates: issued.length });
  } else {
    if (!e.cancelled) throw new HttpError(409, 'Only cancelled events can be reopened');
    db.prepare('UPDATE events SET cancelled = 0 WHERE id = ?').run(e.id);
  }
  audit(req.user, `event.${action}`, 'event', e.id);
  res.json({ message: `Event ${action}${action === 'cancel' ? 'led' : action === 'complete' ? 'd' : 'ed'}` });
}));

r.post('/:id/register', requireRole('volunteer'), volunteerOnly, wrap(async (req, res) => {
  const { note } = validate(req.body, { note: { max: 300 } });
  const result = db.transaction(() => {
    const e = db.prepare(`${EVENT_SELECT} WHERE e.id = ?`).get(req.params.id);
    if (!e || e.ngo_status !== 'approved') throw new HttpError(404, 'Event not found');
    if (e.cancelled) throw new HttpError(409, 'This event has been cancelled');
    if (e.completed || new Date(e.start_at) <= new Date()) throw new HttpError(409, 'This event has already started');
    if (new Date(e.registration_deadline) < new Date()) throw new HttpError(409, 'Registration for this event has closed');
    const vol = loadVolunteer(req.vol.id);
    if (vol.age < e.min_age) throw new HttpError(403, `You must be at least ${e.min_age} years old for this event`);
    const existing = db.prepare('SELECT * FROM event_registrations WHERE event_id = ? AND volunteer_id = ?').get(e.id, vol.id);
    if (existing && existing.status !== 'cancelled' && existing.status !== 'rejected') throw new HttpError(409, 'You are already registered for this event');
    const clash = findConflict(vol.id, e);
    if (clash) throw new HttpError(409, `This overlaps with "${clash.title}", which you are already registered for`);
    const plan = planRole(e, vol, peerSkills(e.id, vol.id));
    const role = ensureRole(e, plan);
    const status = activeCount(e.id) >= capacityOf(e) ? 'waitlisted' : 'pending';
    if (existing) db.prepare('UPDATE event_registrations SET role_id=?, status=?, note=?, created_at=datetime(\'now\'), reminder_sent=0 WHERE id=?').run(role.id, status, note ?? null, existing.id);
    else db.prepare('INSERT INTO event_registrations (event_id, volunteer_id, role_id, status, note) VALUES (?,?,?,?,?)').run(e.id, vol.id, role.id, status, note ?? null);
    if (status === 'pending') saveAllocation(e, vol, role, plan);
    return { e, role, status, vol };
  })();
  const { e, role, status, vol } = result;
  notify(req.user.id, 'registration', status === 'waitlisted' ? 'You are on the waiting list' : 'Registration received',
    status === 'waitlisted' ? `${e.title} is full. We will notify you if a spot opens.` : `${e.title}. The organiser will confirm shortly and your role will be matched to your skills.`, `/events/${e.id}`, { email: true });
  notify(ngoUserOf(e.ngo_id), 'registration', `New registration: ${e.title}`, `${vol.name} registered${status === 'waitlisted' ? ' (waitlisted)' : ''}; best-fit role: ${role.title}.`, `/ngo/events/${e.id}`);
  res.status(201).json({ status, message: status === 'waitlisted' ? 'The event is full - you were added to the waiting list' : 'Registered! Waiting for the organiser to confirm.' });
}));

r.delete('/:id/register', requireRole('volunteer'), volunteerOnly, wrap(async (req, res) => {
  const e = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  const reg = e && db.prepare("SELECT * FROM event_registrations WHERE event_id = ? AND volunteer_id = ? AND status IN ('pending','confirmed','waitlisted')").get(e.id, req.vol.id);
  if (!reg) throw new HttpError(404, 'Registration not found');
  if (new Date(e.start_at) <= new Date()) throw new HttpError(409, 'You cannot cancel after the event has started');
  if (db.prepare('SELECT 1 FROM attendance WHERE event_id = ? AND volunteer_id = ?').get(e.id, req.vol.id)) throw new HttpError(409, 'Attendance is already recorded');
  let promoted = null;
  db.transaction(() => {
    db.prepare("UPDATE event_registrations SET status = 'cancelled' WHERE id = ?").run(reg.id);
    db.prepare('DELETE FROM volunteer_allocations WHERE event_id = ? AND volunteer_id = ?').run(e.id, req.vol.id);
    if (reg.status !== 'waitlisted') {
      const next = db.prepare("SELECT * FROM event_registrations WHERE event_id = ? AND status = 'waitlisted' ORDER BY created_at, id LIMIT 1").get(e.id);
      if (next && !findConflict(next.volunteer_id, e)) {
        db.prepare("UPDATE event_registrations SET status = 'confirmed' WHERE id = ?").run(next.id);
        promoted = next;
      }
    }
  })();
  if (promoted) notify(userOfVolunteer(promoted.volunteer_id), 'waitlist', `A spot opened up: ${e.title}`, 'You moved off the waiting list and are confirmed.', `/events/${e.id}`, { email: true });
  notify(ngoUserOf(e.ngo_id), 'registration', `Registration cancelled: ${e.title}`, `${req.user.name} cancelled.${promoted ? ' A waitlisted volunteer was promoted.' : ''}`, `/ngo/events/${e.id}`);
  res.json({ message: 'Registration cancelled' });
}));

r.get('/:id/registrations', requireRole('ngo_admin', 'super_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const rows = db.prepare(`
    SELECT r.id, r.status, r.note, r.created_at, r.role_id, ro.title AS role_title, v.id AS volunteer_id, u.name, u.email, u.unique_id, v.phone, v.city, v.age,
      (SELECT 1 FROM attendance a WHERE a.event_id = r.event_id AND a.volunteer_id = r.volunteer_id) AS attended,
      (SELECT COALESCE(SUM(hours),0) FROM attendance a WHERE a.volunteer_id = v.id) AS total_hours
    FROM event_registrations r JOIN volunteers v ON v.id = r.volunteer_id JOIN users u ON u.id = v.user_id JOIN event_roles ro ON ro.id = r.role_id
    WHERE r.event_id = ? ORDER BY r.created_at DESC`).all(e.id);
  const skills = db.prepare('SELECT skill, level FROM volunteer_skills WHERE volunteer_id = ?');
  res.json(rows.map((x) => ({ ...x, attended: !!x.attended, skills: skills.all(x.volunteer_id) })));
}));

r.patch('/registrations/:regId', requireRole('ngo_admin'), wrap(async (req, res) => {
  const reg = db.prepare('SELECT * FROM event_registrations WHERE id = ?').get(req.params.regId);
  if (!reg) throw new HttpError(404, 'Registration not found');
  req.params.id = reg.event_id;
  const e = loadOwnedEvent(req);
  const b = validate(req.body, { status: { required: true, oneOf: ['confirmed', 'rejected', 'waitlisted', 'pending'] }, role_id: { type: 'int' } });
  const roleId = b.role_id ?? reg.role_id;
  const role = e.roles.find((x) => x.id === roleId);
  if (!role) throw new HttpError(422, 'Role does not belong to this event');
  if (b.status === 'confirmed') {
    const confirmed = db.prepare("SELECT COUNT(*) c FROM event_registrations WHERE event_id = ? AND status = 'confirmed' AND id != ?").get(e.id, reg.id).c;
    if (confirmed >= capacityOf(e)) throw new HttpError(409, 'The event is full. Move this volunteer to the waiting list or raise the volunteer limit.');
    const clash = findConflict(reg.volunteer_id, e);
    if (clash) throw new HttpError(409, `Volunteer has an overlapping event: "${clash.title}"`);
  }
  db.prepare('UPDATE event_registrations SET status = ?, role_id = ? WHERE id = ?').run(b.status, roleId, reg.id);
  const msg = { confirmed: ['Registration confirmed', `You are confirmed as ${role.title} for ${e.title}.`], rejected: ['Registration declined', `Your application for ${e.title} was not accepted.`],
    waitlisted: ['Moved to waiting list', `You are on the waiting list for ${e.title}.`], pending: ['Registration under review', `Your registration for ${e.title} is being reviewed.`] }[b.status];
  notify(userOfVolunteer(reg.volunteer_id), 'registration', msg[0], msg[1], `/events/${e.id}`, { email: true });
  audit(req.user, `registration.${b.status}`, 'registration', reg.id);
  res.json({ message: 'Updated' });
}));

r.get('/:id/qr', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const exp = Math.floor((eventEnd(e).getTime() + 12 * 3600_000) / 1000);
  const token = jwt.sign({ eid: e.id, k: 'checkin', exp }, JWT_SECRET);
  const url = `${clientUrl()}/checkin?token=${token}`;
  res.json({ url, token, qr: await QRCode.toDataURL(url, { width: 360, margin: 2, color: { dark: '#0B1F3A', light: '#FFFFFF' } }) });
}));

r.get('/:id/attendance', requireRole('ngo_admin', 'super_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  res.json(db.prepare(`SELECT v.id AS volunteer_id, u.name, u.unique_id, ro.title AS role_title, a.checked_in_at, a.hours, a.method, (a.id IS NOT NULL) AS present
    FROM event_registrations r JOIN volunteers v ON v.id = r.volunteer_id JOIN users u ON u.id = v.user_id JOIN event_roles ro ON ro.id = r.role_id
    LEFT JOIN attendance a ON a.event_id = r.event_id AND a.volunteer_id = r.volunteer_id
    WHERE r.event_id = ? AND r.status = 'confirmed' ORDER BY u.name`).all(e.id).map((x) => ({ ...x, present: !!x.present })));
}));

r.post('/:id/attendance/manual', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const b = validate(req.body, { volunteer_id: { required: true, type: 'int' } });
  const present = req.body.present !== false && req.body.present !== 'false';
  const reg = db.prepare("SELECT 1 FROM event_registrations WHERE event_id = ? AND volunteer_id = ? AND status = 'confirmed'").get(e.id, b.volunteer_id);
  if (!reg) throw new HttpError(404, 'Volunteer is not confirmed for this event');
  if (new Date(e.start_at) > new Date(Date.now() + 3600_000)) throw new HttpError(409, 'Attendance can be marked once the event is about to start');
  if (present) {
    db.prepare('INSERT OR IGNORE INTO attendance (event_id, volunteer_id, hours, method) VALUES (?,?,?,?)').run(e.id, b.volunteer_id, e.duration_hours, 'manual');
    notify(userOfVolunteer(b.volunteer_id), 'attendance', 'Attendance recorded', `${e.duration_hours}h added for ${e.title}.`, '/volunteer/registrations');
  } else {
    db.prepare('DELETE FROM attendance WHERE event_id = ? AND volunteer_id = ?').run(e.id, b.volunteer_id);
    db.prepare('DELETE FROM certificates WHERE event_id = ? AND volunteer_id = ?').run(e.id, b.volunteer_id);
  }
  res.json({ message: present ? 'Marked present' : 'Marked absent' });
}));

r.get('/:id/report.csv', requireRole('ngo_admin', 'super_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const rows = db.prepare(`SELECT u.name, u.unique_id, u.email, v.phone, ro.title AS role, r.status, (a.id IS NOT NULL) AS present, COALESCE(a.hours,0) AS hours
    FROM event_registrations r JOIN volunteers v ON v.id = r.volunteer_id JOIN users u ON u.id = v.user_id JOIN event_roles ro ON ro.id = r.role_id
    LEFT JOIN attendance a ON a.event_id = r.event_id AND a.volunteer_id = r.volunteer_id WHERE r.event_id = ? ORDER BY u.name`).all(e.id);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Name,Volunteer ID,Email,Phone,Role,Registration status,Present,Hours', ...rows.map((x) => [x.name, x.unique_id, x.email, x.phone, x.role, x.status, x.present ? 'Yes' : 'No', x.hours].map(esc).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="event-${e.id}-participation.csv"`);
  res.send(csv);
}));

function allocationView(e) {
  const inUse = new Set(db.prepare("SELECT DISTINCT role_id FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed','waitlisted')").all(e.id).map((x) => x.role_id));
  const roles = db.prepare('SELECT * FROM event_roles WHERE event_id = ?').all(e.id).map((x) => ({ ...x, skills: parseJSON(x.skills) }));
  const allocs = db.prepare(`SELECT a.*, u.name, u.unique_id FROM volunteer_allocations a JOIN volunteers v ON v.id = a.volunteer_id JOIN users u ON u.id = v.user_id
    WHERE a.event_id = ? ORDER BY a.role_id, a.score DESC`).all(e.id);
  const skills = db.prepare('SELECT skill, level FROM volunteer_skills WHERE volunteer_id = ?');
  const allocated = new Set(allocs.map((a) => a.volunteer_id));
  const unassigned = db.prepare(`SELECT v.id AS volunteer_id, u.name FROM event_registrations r JOIN volunteers v ON v.id = r.volunteer_id JOIN users u ON u.id = v.user_id
    WHERE r.event_id = ? AND r.status IN ('pending','confirmed','waitlisted')`).all(e.id).filter((x) => !allocated.has(x.volunteer_id));
  return {
    roles: roles.map((ro) => ({ ...ro, allocated: allocs.filter((a) => a.role_id === ro.id).length })).filter((ro) => ro.allocated || inUse.has(ro.id)),
    allocations: allocs.map((a) => ({ ...a, skills: skills.all(a.volunteer_id) })), unassigned,
  };
}

r.post('/:id/ai/allocate', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  if (e.cancelled || e.completed) throw new HttpError(409, 'This event is closed');
  const summary = allocateEvent(e.id);
  const fresh = db.prepare("SELECT id, reason FROM volunteer_allocations WHERE event_id = ? AND source = 'ai' AND status = 'suggested'").all(e.id);
  await polishReasons(fresh);
  const upd = db.prepare('UPDATE volunteer_allocations SET reason = ? WHERE id = ?');
  for (const f of fresh) upd.run(f.reason, f.id);
  audit(req.user, 'ai.allocate', 'event', e.id, summary);
  res.json({ summary, ...allocationView(e) });
}));

r.get('/:id/ai/allocations', requireRole('ngo_admin', 'super_admin'), wrap(async (req, res) => res.json(allocationView(loadOwnedEvent(req)))));

r.get('/:id/ai/candidates', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const { role_id } = validate(req.query, { role_id: { required: true, type: 'int' } });
  if (!e.roles.find((x) => x.id === role_id)) throw new HttpError(404, 'Role not found');
  res.json(rankCandidates(e.id, role_id, 15));
}));

r.put('/:id/ai/allocations/:aid', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const { role_id } = validate(req.body, { role_id: { required: true, type: 'int' } });
  const a = db.prepare('SELECT * FROM volunteer_allocations WHERE id = ? AND event_id = ?').get(req.params.aid, e.id);
  const role = e.roles.find((x) => x.id === role_id);
  if (!a || !role) throw new HttpError(404, 'Allocation or role not found');
  const used = db.prepare('SELECT COUNT(*) c FROM volunteer_allocations WHERE role_id = ? AND id != ?').get(role_id, a.id).c;
  if (used >= role.slots) throw new HttpError(409, `"${role.title}" is already full`);
  const s = scoreVolunteerForRole(loadVolunteer(a.volunteer_id), role, e);
  db.prepare("UPDATE volunteer_allocations SET role_id = ?, score = ?, reason = ?, source = 'manual', status = 'suggested' WHERE id = ?").run(role_id, s.score, `Manually assigned. ${s.reason}`, a.id);
  res.json(allocationView(e));
}));

r.post('/:id/ai/assign', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const b = validate(req.body, { volunteer_id: { required: true, type: 'int' }, role_id: { required: true, type: 'int' } });
  const role = e.roles.find((x) => x.id === b.role_id);
  const vol = loadVolunteer(b.volunteer_id);
  if (!role || !vol) throw new HttpError(404, 'Role or volunteer not found');
  if (db.prepare('SELECT COUNT(*) c FROM volunteer_allocations WHERE role_id = ? AND volunteer_id != ?').get(role.id, vol.id).c >= role.slots) throw new HttpError(409, `"${role.title}" is already full`);
  const clash = findConflict(vol.id, e);
  if (clash) throw new HttpError(409, `${vol.name} is already booked for "${clash.title}" at the same time`);
  const s = scoreVolunteerForRole(vol, role, e);
  db.transaction(() => {
    if (!db.prepare('SELECT 1 FROM event_registrations WHERE event_id = ? AND volunteer_id = ?').get(e.id, vol.id))
      db.prepare("INSERT INTO event_registrations (event_id, volunteer_id, role_id, status, note) VALUES (?,?,?,'pending','Invited by organiser')").run(e.id, vol.id, role.id);
    db.prepare(`INSERT INTO volunteer_allocations (event_id, role_id, volunteer_id, score, reason, source, status) VALUES (?,?,?,?,?,'manual','suggested')
      ON CONFLICT(event_id, volunteer_id) DO UPDATE SET role_id = excluded.role_id, score = excluded.score, reason = excluded.reason, source = 'manual', status = 'suggested'`)
      .run(e.id, role.id, vol.id, s.score, `Manually assigned. ${s.reason}`);
  })();
  res.json(allocationView(e));
}));

r.delete('/:id/ai/allocations/:aid', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  db.prepare('DELETE FROM volunteer_allocations WHERE id = ? AND event_id = ?').run(req.params.aid, e.id);
  res.json(allocationView(e));
}));

r.post('/:id/ai/approve', requireRole('ngo_admin'), wrap(async (req, res) => {
  const e = loadOwnedEvent(req);
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number) : null;
  let allocs = db.prepare("SELECT * FROM volunteer_allocations WHERE event_id = ? AND status = 'suggested'").all(e.id);
  if (ids) allocs = allocs.filter((a) => ids.includes(a.id));
  let applied = 0;
  db.transaction(() => {
    for (const a of allocs) {
      db.prepare("UPDATE event_registrations SET role_id = ?, status = 'confirmed' WHERE event_id = ? AND volunteer_id = ?").run(a.role_id, e.id, a.volunteer_id);
      db.prepare("UPDATE volunteer_allocations SET status = 'approved' WHERE id = ?").run(a.id);
      applied++;
    }
  })();
  for (const a of allocs) {
    const role = e.roles.find((x) => x.id === a.role_id);
    notify(userOfVolunteer(a.volunteer_id), 'allocation', `You're confirmed: ${e.title}`, `You have been assigned the "${role.title}" role.`, `/events/${e.id}`, { email: true });
  }
  audit(req.user, 'ai.approve', 'event', e.id, { applied });
  res.json({ applied, ...allocationView(e) });
}));

export default r;
