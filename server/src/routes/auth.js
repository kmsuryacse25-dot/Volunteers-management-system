import { Router } from 'express';
import db from '../lib/db.js';
import { hashPassword, verifyPassword, makeCode, validate, HttpError, sha256, randomToken, lookupCityCoords, CATEGORIES } from '../lib/util.js';
import { signToken, auth, wrap, uploadDocs, rateLimit } from '../middleware.js';
import { notify, notifyRole, sendEmail, audit } from '../lib/services.js';

const r = Router();
const publicUser = (u) => ({ id: u.id, unique_id: u.unique_id, role: u.role, name: u.name, email: u.email });

function sessionFor(user) {
  const out = { token: signToken(user), user: publicUser(user) };
  if (user.role === 'ngo_admin') {
    const n = db.prepare('SELECT id, ngo_code, name, status, remarks FROM ngos WHERE user_id = ?').get(user.id);
    out.ngo = n || null;
  }
  return out;
}

r.post('/register/volunteer', wrap(async (req, res) => {
  const b = validate(req.body, {
    name: { required: true, min: 2, max: 80 }, email: { required: true, type: 'email' },
    password: { required: true, type: 'password' }, age: { required: true, type: 'int', min: 14, max: 100 },
    gender: { oneOf: ['Female', 'Male', 'Non-binary', 'Prefer not to say'], default: 'Prefer not to say' },
    phone: { required: true, type: 'phone' }, address: { max: 200 }, city: { required: true, max: 60 }, bio: { max: 500 },
  });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(b.email)) throw new HttpError(409, 'An account with this email already exists', { email: 'Already registered' });

  const skills = Array.isArray(req.body.skills) ? req.body.skills : [];
  const interests = Array.isArray(req.body.interests) ? req.body.interests.filter((i) => CATEGORIES.includes(i)) : [];

  const coords = lookupCityCoords(b.city);
  const user = db.transaction(() => {
    const uid = db.prepare('INSERT INTO users (unique_id, role, name, email, password_hash) VALUES (?,?,?,?,?)')
      .run(makeCode('VOL', db, 'users', 'unique_id'), 'volunteer', b.name, b.email, hashPassword(b.password)).lastInsertRowid;
    const vid = db.prepare(`INSERT INTO volunteers (user_id, age, gender, phone, address, city, lat, lng, bio, interests) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(uid, b.age, b.gender, b.phone, b.address ?? null, b.city, coords?.lat ?? null, coords?.lng ?? null, b.bio ?? null, JSON.stringify(interests)).lastInsertRowid;
    const ins = db.prepare('INSERT OR IGNORE INTO volunteer_skills (volunteer_id, skill, level, years) VALUES (?,?,?,?)');
    for (const s of skills.slice(0, 20)) {
      const skill = String(s.skill || '').trim();
      if (skill) ins.run(vid, skill.slice(0, 40), ['Beginner', 'Intermediate', 'Expert'].includes(s.level) ? s.level : 'Intermediate', Math.min(Math.max(Number(s.years) || 0, 0), 50));
    }
    return db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
  })();
  notify(user.id, 'welcome', 'Welcome to VolunteerHub!', `Your Volunteer ID is ${user.unique_id}.`, '/volunteer');
  sendEmail(user.email, 'Welcome to VolunteerHub', `Hi ${user.name},\n\nYour Volunteer ID is ${user.unique_id}. You can sign in with your email or this ID.`);
  res.status(201).json(sessionFor(user));
}));

r.post('/register/ngo', uploadDocs.array('documents', 6), wrap(async (req, res) => {
  const b = validate(req.body, {
    admin_name: { required: true, min: 2, max: 80 }, email: { required: true, type: 'email' }, password: { required: true, type: 'password' },
    name: { required: true, min: 3, max: 120 }, description: { required: true, min: 20, max: 1500 }, mission: { max: 300 },
    category: { required: true, oneOf: CATEGORIES }, registration_number: { required: true, min: 4, max: 60 },
    contact_email: { required: true, type: 'email' }, contact_phone: { required: true, type: 'phone' }, website: { max: 120 },
    address: { required: true, min: 5, max: 250 }, city: { required: true, max: 60 },
  });
  if (!req.files?.length) throw new HttpError(422, 'Upload at least one verification document (registration certificate)', { documents: 'Required' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(b.email)) throw new HttpError(409, 'An account with this email already exists', { email: 'Already registered' });

  const types = [].concat(req.body.doc_types || []);
  const coords = lookupCityCoords(b.city);
  const out = db.transaction(() => {
    const uid = db.prepare('INSERT INTO users (unique_id, role, name, email, password_hash) VALUES (?,?,?,?,?)')
      .run(makeCode('NGO', db, 'users', 'unique_id'), 'ngo_admin', b.admin_name, b.email, hashPassword(b.password)).lastInsertRowid;
    const nid = db.prepare(`INSERT INTO ngos (user_id, ngo_code, name, description, mission, category, registration_number, contact_email, contact_phone, website, address, city, lat, lng)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(uid, makeCode('NGO', db, 'ngos', 'ngo_code'), b.name, b.description, b.mission ?? null, b.category, b.registration_number,
        b.contact_email, b.contact_phone, b.website ?? null, b.address, b.city, coords?.lat ?? null, coords?.lng ?? null).lastInsertRowid;
    const ins = db.prepare('INSERT INTO ngo_documents (ngo_id, doc_type, original_name, stored_name, mime, size) VALUES (?,?,?,?,?,?)');
    req.files.forEach((f, i) => ins.run(nid, String(types[i] || 'Supporting Document').slice(0, 60), f.originalname.slice(0, 120), f.filename, f.mimetype, f.size));
    db.prepare('INSERT INTO ngo_verification_history (ngo_id, action, remarks, acted_by) VALUES (?,?,?,?)').run(nid, 'submitted', 'Application submitted', uid);
    return { user: db.prepare('SELECT * FROM users WHERE id = ?').get(uid), nid };
  })();
  notifyRole('super_admin', 'verification', 'New NGO awaiting review', `${b.name} submitted verification documents.`, '/admin/verification');
  audit(out.user, 'ngo.submitted', 'ngo', out.nid);
  sendEmail(b.email, 'We received your NGO application', `Hi ${b.admin_name},\n\nYour NGO "${b.name}" is pending verification. We will notify you once the review is complete.`);
  res.status(201).json(sessionFor(out.user));
}));

r.post('/login', rateLimit(15, 10 * 60_000), wrap(async (req, res) => {
  const { identifier, password } = validate(req.body, { identifier: { required: true, max: 120 }, password: { required: true, max: 200 } });
  const user = db.prepare('SELECT * FROM users WHERE email = ? OR unique_id = ? COLLATE NOCASE').get(identifier, identifier);
  if (!user || !verifyPassword(password, user.password_hash)) throw new HttpError(401, 'Incorrect email/ID or password');
  if (user.status === 'suspended') throw new HttpError(403, 'This account has been suspended. Contact support.');
  res.json(sessionFor(user));
}));

r.get('/me', auth, wrap(async (req, res) => res.json(sessionFor(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)))));

r.post('/forgot', rateLimit(5, 15 * 60_000), wrap(async (req, res) => {
  const { email } = validate(req.body, { email: { required: true, type: 'email' } });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const out = { message: 'If that email is registered, a reset link has been sent.' };
  if (user) {
    const token = randomToken(24);
    db.prepare('UPDATE users SET reset_token_hash = ?, reset_expires = ? WHERE id = ?')
      .run(sha256(token), new Date(Date.now() + 3600_000).toISOString(), user.id);
    const link = `${process.env.CLIENT_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
    await sendEmail(user.email, 'Reset your VolunteerHub password', `Use this link within 1 hour:\n${link}`);
    if (process.env.NODE_ENV !== 'production') out.dev_reset_link = link;
  }
  res.json(out);
}));

r.post('/reset', rateLimit(10, 15 * 60_000), wrap(async (req, res) => {
  const { token, password } = validate(req.body, { token: { required: true }, password: { required: true, type: 'password' } });
  const user = db.prepare('SELECT * FROM users WHERE reset_token_hash = ?').get(sha256(token));
  if (!user || new Date(user.reset_expires) < new Date()) throw new HttpError(400, 'This reset link is invalid or has expired');
  db.prepare('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires = NULL WHERE id = ?').run(hashPassword(password), user.id);
  audit(user, 'auth.password_reset', 'user', user.id);
  res.json({ message: 'Password updated. You can sign in now.' });
}));

r.post('/change-password', auth, wrap(async (req, res) => {
  const { current_password, new_password } = validate(req.body, { current_password: { required: true }, new_password: { required: true, type: 'password' } });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(current_password, user.password_hash)) throw new HttpError(422, 'Current password is incorrect', { current_password: 'Incorrect' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(new_password), user.id);
  res.json({ message: 'Password changed' });
}));

export default r;
