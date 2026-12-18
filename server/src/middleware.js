import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import db, { ROOT } from './lib/db.js';
import { HttpError } from './lib/util.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
if (!process.env.JWT_SECRET) console.warn('[security] JWT_SECRET not set - using an insecure development secret.');

export const PUBLIC_UPLOADS = path.join(ROOT, 'uploads');
export const PRIVATE_UPLOADS = path.join(ROOT, 'private_uploads');
fs.mkdirSync(PUBLIC_UPLOADS, { recursive: true });
fs.mkdirSync(PRIVATE_UPLOADS, { recursive: true });

export const signToken = (user) => jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function auth(req, _res, next) {
  const header = req.headers.authorization;
  const raw = header?.startsWith('Bearer ') ? header.slice(7) : (req.path === '/stream' ? req.query.token : null);
  if (!raw) return next(new HttpError(401, 'Please sign in'));
  try {
    const { id } = jwt.verify(raw, JWT_SECRET);
    const user = db.prepare('SELECT id, unique_id, role, name, email, status FROM users WHERE id = ?').get(id);
    if (!user) throw new Error('no user');
    if (user.status === 'suspended') return next(new HttpError(403, 'This account has been suspended'));
    req.user = user;
    next();
  } catch {
    next(new HttpError(401, 'Session expired, please sign in again'));
  }
}

export const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'You do not have access to this resource'));

export function ngoOwner(req, _res, next) {
  const ngo = db.prepare('SELECT * FROM ngos WHERE user_id = ?').get(req.user.id);
  if (!ngo) return next(new HttpError(404, 'NGO profile not found'));
  req.ngo = ngo;
  next();
}
export function approvedNgo(req, res, next) {
  ngoOwner(req, res, (err) => {
    if (err) return next(err);
    if (req.ngo.status !== 'approved')
      return next(new HttpError(403, `Your NGO is ${req.ngo.status.replace('_', ' ')}. Only verified NGOs can do this.`));
    next();
  });
}

export function volunteerOnly(req, _res, next) {
  const vol = db.prepare('SELECT * FROM volunteers WHERE user_id = ?').get(req.user.id);
  if (!vol) return next(new HttpError(403, 'Volunteer profile required'));
  req.vol = vol;
  next();
}

const DOC_TYPES = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };
const IMG_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const storage = (dir, types) => multer.diskStorage({
  destination: dir,
  filename: (_req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + (types[file.mimetype] || '')),
});
const filter = (types) => (_req, file, cb) =>
  types[file.mimetype] ? cb(null, true) : cb(new HttpError(422, 'Only PDF, JPG or PNG files are allowed'));

export const uploadDocs = multer({ storage: storage(PRIVATE_UPLOADS, DOC_TYPES), fileFilter: filter(DOC_TYPES), limits: { fileSize: 5 * 1024 * 1024, files: 6 } });
export const uploadImages = multer({ storage: storage(PUBLIC_UPLOADS, IMG_TYPES), fileFilter: filter(IMG_TYPES), limits: { fileSize: 4 * 1024 * 1024, files: 3 } });

const hits = new Map();
export const rateLimit = (max, windowMs) => (req, _res, next) => {
  const key = `${req.path}:${req.ip}`;
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) return next(new HttpError(429, 'Too many attempts. Please wait a few minutes.'));
  arr.push(now); hits.set(key, arr);
  next();
};

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) err = new HttpError(422, err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message);
  const status = err.status || (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || /UNIQUE constraint/.test(err.message || '') ? 409 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({
    error: status === 500 ? 'Something went wrong on our side' : status === 409 && !err.status ? 'This record already exists' : err.message,
    fields: err.fields,
  });
}
