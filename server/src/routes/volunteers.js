import { Router } from 'express';
import PDFDocument from 'pdfkit';
import db from '../lib/db.js';
import { validate, HttpError, parseJSON, eventStatus, lookupCityCoords, CATEGORIES } from '../lib/util.js';
import { auth, requireRole, volunteerOnly, wrap } from '../middleware.js';
import { hydrateEvents, EVENT_SELECT, profileCompletion, volunteerStats, issueDueCertificates } from '../lib/queries.js';
import { recommendEvents } from '../lib/ai.js';
import { notify } from '../lib/services.js';

const r = Router();

r.get('/certificates/verify/:code', wrap(async (req, res) => {
  const c = db.prepare(`SELECT c.code, c.hours, c.issued_at, u.name volunteer, e.title event, n.name ngo FROM certificates c
    JOIN volunteers v ON v.id = c.volunteer_id JOIN users u ON u.id = v.user_id
    JOIN events e ON e.id = c.event_id JOIN ngos n ON n.id = e.ngo_id WHERE c.code = ?`).get(req.params.code);
  if (!c) throw new HttpError(404, 'Certificate not found');
  res.json({ valid: true, ...c });
}));

r.use(auth, requireRole('volunteer'), volunteerOnly);

function profile(vol, userId) {
  const user = db.prepare('SELECT name, email, unique_id FROM users WHERE id = ?').get(userId);
  const skills = db.prepare('SELECT id, skill, level, years FROM volunteer_skills WHERE volunteer_id = ? ORDER BY skill').all(vol.id);
  return { ...vol, ...user, interests: parseJSON(vol.interests), availability: parseJSON(vol.availability), skills,
    completion: profileCompletion(vol, skills.length), stats: volunteerStats(vol.id) };
}

r.get('/me', wrap(async (req, res) => res.json(profile(req.vol, req.user.id))));

r.put('/me', wrap(async (req, res) => {
  const b = validate(req.body, {
    name: { required: true, min: 2, max: 80 }, age: { required: true, type: 'int', min: 14, max: 100 },
    gender: { oneOf: ['Female', 'Male', 'Non-binary', 'Prefer not to say'] }, phone: { required: true, type: 'phone' },
    address: { max: 200 }, city: { required: true, max: 60 }, bio: { max: 500 },
    lat: { type: 'number', min: -90, max: 90 }, lng: { type: 'number', min: -180, max: 180 },
  });
  const interests = (Array.isArray(req.body.interests) ? req.body.interests : []).filter((i) => CATEGORIES.includes(i));
  const availability = (Array.isArray(req.body.availability) ? req.body.availability : []).map(Number).filter((d) => d >= 0 && d <= 6);
  const cityChanged = b.city.toLowerCase() !== String(req.vol.city || '').toLowerCase();
  const cityCoords = lookupCityCoords(b.city);
  const lat = b.lat ?? (cityChanged ? (cityCoords?.lat ?? null) : (req.vol.lat ?? cityCoords?.lat ?? null));
  const lng = b.lng ?? (cityChanged ? (cityCoords?.lng ?? null) : (req.vol.lng ?? cityCoords?.lng ?? null));
  db.transaction(() => {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(b.name, req.user.id);
    db.prepare(`UPDATE volunteers SET age=?, gender=?, phone=?, address=?, city=?, bio=?, lat=?, lng=?, interests=?, availability=? WHERE id=?`)
      .run(b.age, b.gender ?? req.vol.gender, b.phone, b.address ?? null, b.city, b.bio ?? null, lat, lng,
        JSON.stringify(interests), JSON.stringify(availability), req.vol.id);
  })();
  res.json(profile(db.prepare('SELECT * FROM volunteers WHERE id = ?').get(req.vol.id), req.user.id));
}));

const skillRules = { skill: { required: true, min: 2, max: 40 }, level: { oneOf: ['Beginner', 'Intermediate', 'Expert'], default: 'Intermediate' }, years: { type: 'number', min: 0, max: 50, default: 0 } };
r.post('/me/skills', wrap(async (req, res) => {
  const b = validate(req.body, skillRules);
  try {
    db.prepare('INSERT INTO volunteer_skills (volunteer_id, skill, level, years) VALUES (?,?,?,?)').run(req.vol.id, b.skill, b.level, b.years);
  } catch (e) { if (/UNIQUE/.test(e.message)) throw new HttpError(409, 'You already added this skill', { skill: 'Already added' }); throw e; }
  res.status(201).json(profile(req.vol, req.user.id));
}));
r.put('/me/skills/:id', wrap(async (req, res) => {
  const b = validate(req.body, { level: skillRules.level, years: skillRules.years });
  const info = db.prepare('UPDATE volunteer_skills SET level = ?, years = ? WHERE id = ? AND volunteer_id = ?').run(b.level, b.years, req.params.id, req.vol.id);
  if (!info.changes) throw new HttpError(404, 'Skill not found');
  res.json(profile(req.vol, req.user.id));
}));
r.delete('/me/skills/:id', wrap(async (req, res) => {
  db.prepare('DELETE FROM volunteer_skills WHERE id = ? AND volunteer_id = ?').run(req.params.id, req.vol.id);
  res.json(profile(req.vol, req.user.id));
}));

function myRegistrations(volId, userId) {
  const rows = db.prepare(`
    SELECT r.id AS registration_id, r.status AS registration_status, r.created_at AS registered_at, ro.title AS role_title, ro.id AS role_id,
           (SELECT 1 FROM attendance a WHERE a.event_id = r.event_id AND a.volunteer_id = r.volunteer_id) AS attended,
           (SELECT hours FROM attendance a WHERE a.event_id = r.event_id AND a.volunteer_id = r.volunteer_id) AS hours,
           (SELECT 1 FROM feedback f WHERE f.event_id = r.event_id AND f.from_user_id = ? AND f.kind = 'volunteer_to_ngo') AS reviewed,
           (SELECT code FROM certificates c WHERE c.event_id = r.event_id AND c.volunteer_id = r.volunteer_id) AS certificate_code,
           e.*, n.name AS ngo_name
    FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN ngos n ON n.id = e.ngo_id
    JOIN event_roles ro ON ro.id = r.role_id
    WHERE r.volunteer_id = ? ORDER BY e.start_at DESC`).all(userId, volId);
  return rows.map((x) => ({ ...x, event_id: x.id, id: x.registration_id, event_status: eventStatus(x), attended: !!x.attended, reviewed: !!x.reviewed }));
}
r.get('/me/registrations', wrap(async (req, res) => res.json(myRegistrations(req.vol.id, req.user.id))));

r.get('/me/recommendations', wrap(async (req, res) => res.json(recommendEvents(req.vol.id, Number(req.query.limit) || 6))));

r.get('/me/dashboard', wrap(async (req, res) => {
  issueDueCertificates(req.vol.id);
  const regs = myRegistrations(req.vol.id, req.user.id);
  const active = regs.filter((x) => x.registration_status !== 'cancelled' && x.registration_status !== 'rejected');
  const monthly = db.prepare(`SELECT strftime('%Y-%m', e.start_at) AS month, ROUND(SUM(a.hours),1) AS hours
    FROM attendance a JOIN events e ON e.id = a.event_id WHERE a.volunteer_id = ? GROUP BY month ORDER BY month DESC LIMIT 6`).all(req.vol.id).reverse();
  const byCategory = db.prepare(`SELECT e.category, COUNT(*) AS count FROM attendance a JOIN events e ON e.id = a.event_id
    WHERE a.volunteer_id = ? GROUP BY e.category`).all(req.vol.id);
  res.json({
    profile: profile(req.vol, req.user.id),
    upcoming: active.filter((x) => ['Upcoming', 'Ongoing'].includes(x.event_status)).sort((a, b) => a.start_at.localeCompare(b.start_at)),
    completed: active.filter((x) => x.event_status === 'Completed' && x.attended),
    status_counts: regs.reduce((acc, x) => ((acc[x.registration_status] = (acc[x.registration_status] || 0) + 1), acc), {}),
    recommendations: recommendEvents(req.vol.id, 4),
    monthly_hours: monthly, by_category: byCategory,
  });
}));

r.get('/me/certificates', wrap(async (req, res) => {
  issueDueCertificates(req.vol.id);
  res.json(db.prepare(`SELECT c.*, e.title AS event_title, e.start_at, n.name AS ngo_name FROM certificates c
    JOIN events e ON e.id = c.event_id JOIN ngos n ON n.id = e.ngo_id WHERE c.volunteer_id = ? ORDER BY c.issued_at DESC`).all(req.vol.id));
}));

r.get('/me/certificates/:code/pdf', wrap(async (req, res) => {
  const c = db.prepare(`SELECT c.*, e.title, e.start_at, n.name AS ngo_name, u.name AS vname, u.unique_id FROM certificates c
    JOIN events e ON e.id = c.event_id JOIN ngos n ON n.id = e.ngo_id JOIN volunteers v ON v.id = c.volunteer_id JOIN users u ON u.id = v.user_id
    WHERE c.code = ? AND c.volunteer_id = ?`).get(req.params.code, req.vol.id);
  if (!c) throw new HttpError(404, 'Certificate not found');
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="certificate-${c.code}.pdf"`);
  doc.pipe(res);
  const W = doc.page.width, H = doc.page.height, navy = '#0B1F3A', teal = '#0FA3A3';
  doc.rect(0, 0, W, H).fill('#FFFFFF');
  doc.rect(20, 20, W - 40, H - 40).lineWidth(3).stroke(navy);
  doc.rect(30, 30, W - 60, H - 60).lineWidth(1).stroke(teal);
  doc.rect(0, 0, W, 90).fill(navy);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(20).text('VOLUNTEERHUB', 0, 38, { align: 'center', characterSpacing: 4 });
  doc.fillColor(navy).font('Helvetica-Bold').fontSize(38).text('Certificate of Appreciation', 0, 125, { align: 'center' });
  doc.fillColor('#555').font('Helvetica').fontSize(14).text('This certificate is proudly presented to', 0, 190, { align: 'center' });
  doc.fillColor(teal).font('Helvetica-Bold').fontSize(34).text(c.vname, 0, 218, { align: 'center' });
  doc.fillColor('#333').font('Helvetica').fontSize(14)
    .text(`for volunteering ${c.hours} hour${c.hours === 1 ? '' : 's'} at "${c.title}"`, 0, 280, { align: 'center' })
    .text(`organised by ${c.ngo_name} on ${new Date(c.start_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.`, 0, 302, { align: 'center' });
  doc.fillColor('#777').fontSize(10).text(`Certificate ID: ${c.code}   |   Volunteer ID: ${c.unique_id}   |   Issued ${new Date(c.issued_at + 'Z').toLocaleDateString('en-IN')}`, 0, H - 80, { align: 'center' });
  doc.fillColor('#777').fontSize(9).text(`Verify at ${process.env.CLIENT_URL || 'http://localhost:5173'}/verify/${c.code}`, 0, H - 64, { align: 'center' });
  doc.end();
}));

r.get('/me/report.csv', wrap(async (req, res) => {
  const rows = myRegistrations(req.vol.id, req.user.id).filter((x) => x.attended);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Event,NGO,Role,Date,Hours,Certificate',
    ...rows.map((x) => [x.title, x.ngo_name, x.role_title, x.start_at.slice(0, 10), x.hours, x.certificate_code].map(esc).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="my-participation.csv"');
  res.send(csv);
}));

export default r;
