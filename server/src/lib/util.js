import crypto from 'node:crypto';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
export function verifyPassword(password, stored) {
  const [alg, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (n = 32) => crypto.randomBytes(n).toString('hex');

export function makeCode(prefix, db, table, column) {
  for (let i = 0; i < 20; i++) {
    const code = `${prefix}-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
    const exists = db.prepare(`SELECT 1 FROM ${table} WHERE ${column} = ?`).get(code);
    if (!exists) return code;
  }
  throw new Error('Could not generate unique id');
}

export const parseJSON = (s, fallback = []) => {
  try { const v = JSON.parse(s); return v ?? fallback; } catch { return fallback; }
};

export const nowISO = () => new Date().toISOString();
export const eventEnd = (e) =>
  new Date(new Date(e.start_at).getTime() + e.duration_hours * 3600_000);

export function eventStatus(e, now = new Date()) {
  if (e.cancelled) return 'Cancelled';
  const start = new Date(e.start_at);
  const end = eventEnd(e);
  if (now < start) return 'Upcoming';
  if (now <= end && !e.completed) return 'Ongoing';
  return 'Completed';
}

export function overlaps(aStart, aHours, bStart, bHours) {
  const a0 = new Date(aStart).getTime(), a1 = a0 + aHours * 3600_000;
  const b0 = new Date(bStart).getTime(), b1 = b0 + bHours * 3600_000;
  return a0 < b1 && b0 < a1;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => v == null || !Number.isFinite(Number(v)))) return null;
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const CITY_COORDS = {
  bengaluru: [12.9716, 77.5946], bangalore: [12.9716, 77.5946],
  mysuru: [12.2958, 76.6394], mysore: [12.2958, 76.6394],
  hyderabad: [17.385, 78.4867],
  chennai: [13.0827, 80.2707], madras: [13.0827, 80.2707],
  mangaluru: [12.9141, 74.856], mangalore: [12.9141, 74.856],
  mumbai: [19.076, 72.8777], bombay: [19.076, 72.8777],
  delhi: [28.6139, 77.209], 'new delhi': [28.6139, 77.209],
  pune: [18.5204, 73.8567],
  kolkata: [22.5726, 88.3639], calcutta: [22.5726, 88.3639],
  ahmedabad: [23.0225, 72.5714],
  jaipur: [26.9124, 75.7873],
  kochi: [9.9312, 76.2673], cochin: [9.9312, 76.2673],
  thiruvananthapuram: [8.5241, 76.9366], trivandrum: [8.5241, 76.9366],
  coimbatore: [11.0168, 76.9558],
  lucknow: [26.8467, 80.9462],
  chandigarh: [30.7333, 76.7794],
  bhopal: [23.2599, 77.4126],
  indore: [22.7196, 75.8577],
  nagpur: [21.1458, 79.0882],
  surat: [21.1702, 72.8311],
  visakhapatnam: [17.6868, 83.2185], vizag: [17.6868, 83.2185],
  patna: [25.5941, 85.1376],
  bhubaneswar: [20.2961, 85.8245],
  guwahati: [26.1445, 91.7362],
  vadodara: [22.3072, 73.1812],
  noida: [28.5355, 77.391],
  gurugram: [28.4595, 77.0266], gurgaon: [28.4595, 77.0266],
  thane: [19.2183, 72.9781],
  nashik: [19.9975, 73.7898],
  madurai: [9.9252, 78.1198],
  hubballi: [15.3647, 75.124], hubli: [15.3647, 75.124],
  belagavi: [15.8497, 74.4977], belgaum: [15.8497, 74.4977],
};

export function lookupCityCoords(city) {
  const norm = String(city || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm) return null;
  const hit = CITY_COORDS[norm] || Object.entries(CITY_COORDS).find(([k]) => norm.includes(k))?.[1];
  return hit ? { lat: hit[0], lng: hit[1] } : null;
}

export class HttpError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; }
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+]?[0-9\s-]{8,15}$/;

export function validate(body, rules) {
  const errors = {};
  const out = {};
  for (const [field, r] of Object.entries(rules)) {
    let v = body?.[field];
    if (typeof v === 'string') v = v.trim();
    const empty = v === undefined || v === null || v === '';
    if (empty) {
      if (r.required) errors[field] = 'This field is required';
      else if (r.default !== undefined) out[field] = r.default;
      continue;
    }
    switch (r.type || 'string') {
      case 'email': if (!EMAIL.test(v)) errors[field] = 'Enter a valid email'; break;
      case 'phone': if (!PHONE.test(v)) errors[field] = 'Enter a valid phone number'; break;
      case 'int': v = Number(v); if (!Number.isInteger(v)) errors[field] = 'Must be a whole number'; break;
      case 'number': v = Number(v); if (!Number.isFinite(v)) errors[field] = 'Must be a number'; break;
      case 'date': if (Number.isNaN(new Date(v).getTime())) errors[field] = 'Enter a valid date'; break;
      case 'password':
        if (String(v).length < 8 || !/[A-Za-z]/.test(v) || !/[0-9]/.test(v))
          errors[field] = 'At least 8 characters with a letter and a number';
        break;
      default: v = String(v);
    }
    if (!errors[field]) {
      if (r.min !== undefined && (typeof v === 'number' ? v < r.min : String(v).length < r.min))
        errors[field] = typeof v === 'number' ? `Must be at least ${r.min}` : `At least ${r.min} characters`;
      if (r.max !== undefined && (typeof v === 'number' ? v > r.max : String(v).length > r.max))
        errors[field] = typeof v === 'number' ? `Must be at most ${r.max}` : `At most ${r.max} characters`;
      if (r.oneOf && !r.oneOf.includes(v)) errors[field] = `Must be one of: ${r.oneOf.join(', ')}`;
    }
    out[field] = v;
  }
  if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields', errors);
  return out;
}

export const CATEGORIES = [
  'Education', 'Healthcare', 'Environment', 'Animal Welfare', 'Disaster Relief',
  'Food & Hunger', 'Women Empowerment', 'Child Welfare', 'Elder Care', 'Arts & Culture', 'Community Development',
];

const PLACEHOLDER_SKILL = /^(none|n\/?a|na|nil|null|no|nothing|any|-+|\.+)$/i;
export function cleanSkills(list) {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const t = String(x ?? '').trim().slice(0, 40);
    if (t && !PLACEHOLDER_SKILL.test(t) && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out.slice(0, 15);
}
