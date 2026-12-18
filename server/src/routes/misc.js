import { Router } from 'express';
import db from '../lib/db.js';
import { validate, HttpError } from '../lib/util.js';
import { auth, requireRole, wrap } from '../middleware.js';
import { sseAdd, notify } from '../lib/services.js';

export const notifications = Router();
notifications.use(auth);

notifications.get('/stream', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders?.();
  res.write(': connected\n\n');
  sseAdd(req.user.id, res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  res.on('close', () => clearInterval(ping));
});

notifications.get('/', wrap(async (req, res) => {
  const items = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id);
  res.json({ items, unread: db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).c });
}));
notifications.post('/read-all', wrap(async (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
}));
notifications.patch('/:id/read', wrap(async (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ ok: true });
}));

export const feedback = Router();
feedback.use(auth);

feedback.post('/event/:eventId', requireRole('volunteer'), wrap(async (req, res) => {
  const b = validate(req.body, { rating: { required: true, type: 'int', min: 1, max: 5 }, comment: { max: 600 } });
  const vol = db.prepare('SELECT id FROM volunteers WHERE user_id = ?').get(req.user.id);
  const e = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.eventId);
  if (!e) throw new HttpError(404, 'Event not found');
  const attended = db.prepare('SELECT 1 FROM attendance WHERE event_id = ? AND volunteer_id = ?').get(e.id, vol.id);
  if (!attended) throw new HttpError(403, 'Only volunteers who attended can leave feedback');
  try {
    db.prepare("INSERT INTO feedback (event_id, from_user_id, kind, ngo_id, volunteer_id, rating, comment) VALUES (?,?,'volunteer_to_ngo',?,NULL,?,?)")
      .run(e.id, req.user.id, e.ngo_id, b.rating, b.comment ?? null);
  } catch (err) { if (/UNIQUE/.test(err.message)) throw new HttpError(409, 'You have already reviewed this event'); throw err; }
  const owner = db.prepare('SELECT user_id FROM ngos WHERE id = ?').get(e.ngo_id).user_id;
  notify(owner, 'feedback', `New ${b.rating}-star review`, `${req.user.name} reviewed ${e.title}.`, '/ngo/feedback');
  res.status(201).json({ message: 'Thanks for your feedback!' });
}));

feedback.post('/volunteer', requireRole('ngo_admin'), wrap(async (req, res) => {
  const b = validate(req.body, { event_id: { required: true, type: 'int' }, volunteer_id: { required: true, type: 'int' }, rating: { required: true, type: 'int', min: 1, max: 5 }, comment: { max: 600 } });
  const ngo = db.prepare("SELECT id FROM ngos WHERE user_id = ? AND status = 'approved'").get(req.user.id);
  const e = db.prepare('SELECT * FROM events WHERE id = ? AND ngo_id = ?').get(b.event_id, ngo?.id ?? -1);
  if (!e) throw new HttpError(404, 'Event not found');
  if (!db.prepare('SELECT 1 FROM attendance WHERE event_id = ? AND volunteer_id = ?').get(e.id, b.volunteer_id)) throw new HttpError(403, 'This volunteer did not attend');
  try {
    db.prepare("INSERT INTO feedback (event_id, from_user_id, kind, ngo_id, volunteer_id, rating, comment) VALUES (?,?,'ngo_to_volunteer',NULL,?,?,?)")
      .run(e.id, req.user.id, b.volunteer_id, b.rating, b.comment ?? null);
  } catch (err) { if (/UNIQUE/.test(err.message)) throw new HttpError(409, 'You already rated this volunteer for this event'); throw err; }
  const vu = db.prepare('SELECT user_id FROM volunteers WHERE id = ?').get(b.volunteer_id).user_id;
  notify(vu, 'feedback', 'You received feedback', `${b.rating} stars for ${e.title}.`, '/volunteer/registrations');
  res.status(201).json({ message: 'Feedback saved' });
}));

feedback.get('/ngo', requireRole('ngo_admin'), wrap(async (req, res) => {
  const ngo = db.prepare('SELECT id FROM ngos WHERE user_id = ?').get(req.user.id);
  const id = ngo?.id ?? -1;
  res.json({
    summary: db.prepare("SELECT ROUND(AVG(rating),1) avg, COUNT(*) count FROM feedback WHERE ngo_id = ? AND kind = 'volunteer_to_ngo'").get(id),
    distribution: db.prepare("SELECT rating, COUNT(*) count FROM feedback WHERE ngo_id = ? AND kind = 'volunteer_to_ngo' GROUP BY rating ORDER BY rating").all(id),
    reviews: db.prepare(`SELECT f.rating, f.comment, f.created_at, e.title AS event, u.name AS reviewer FROM feedback f JOIN events e ON e.id = f.event_id JOIN users u ON u.id = f.from_user_id
      WHERE f.ngo_id = ? AND f.kind = 'volunteer_to_ngo' ORDER BY f.id DESC LIMIT 50`).all(id),
    to_rate: db.prepare(`SELECT a.event_id, a.volunteer_id, e.title AS event, u.name AS volunteer, a.hours FROM attendance a
      JOIN events e ON e.id = a.event_id JOIN volunteers v ON v.id = a.volunteer_id JOIN users u ON u.id = v.user_id
      WHERE e.ngo_id = ? AND NOT EXISTS (SELECT 1 FROM feedback f WHERE f.event_id = a.event_id AND f.volunteer_id = a.volunteer_id AND f.kind = 'ngo_to_volunteer')
      ORDER BY e.start_at DESC LIMIT 30`).all(id),
  });
}));
