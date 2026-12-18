import db from './db.js';

const clients = new Map();
export function sseAdd(userId, res) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId).add(res);
  res.on('close', () => clients.get(userId)?.delete(res));
}
function push(userId, payload) {
  for (const res of clients.get(userId) || []) res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

let transporter = null;
async function getTransporter() {
  if (transporter !== null) return transporter;
  if (!process.env.SMTP_HOST) return (transporter = false);
  try {
    const nodemailer = (await import('nodemailer')).default;
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  } catch (e) {
    console.warn('[email] transporter setup failed:', e.message);
    transporter = false;
  }
  return transporter;
}

export async function sendEmail(to, subject, body) {
  const info = db.prepare('INSERT INTO email_outbox (to_email, subject, body) VALUES (?,?,?)').run(to, subject, body);
  const t = await getTransporter();
  if (t) {
    try {
      await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@volunteerhub.org', to, subject, text: body });
      db.prepare('UPDATE email_outbox SET sent = 1 WHERE id = ?').run(info.lastInsertRowid);
      return true;
    } catch (e) { console.warn('[email] send failed:', e.message); }
  } else if (process.env.NODE_ENV !== 'test') {
    console.log(`\n[email -> ${to}] ${subject}\n${body}\n`);
  }
  return false;
}

export function notify(userId, type, title, body = '', link = null, opts = {}) {
  const { email = false, emailSubject, emailBody } = opts;
  const r = db.prepare('INSERT INTO notifications (user_id, type, title, body, link) VALUES (?,?,?,?,?)')
    .run(userId, type, title, body, link);
  push(userId, { id: Number(r.lastInsertRowid), type, title, body, link, is_read: 0, created_at: new Date().toISOString() });
  if (email) {
    const u = db.prepare('SELECT email FROM users WHERE id = ?').get(userId);
    if (u) sendEmail(u.email, emailSubject || title, emailBody || body || title).catch(() => {});
  }
}

export function notifyRole(role, type, title, body = '', link = null) {
  for (const u of db.prepare('SELECT id FROM users WHERE role = ? AND status = ?').all(role, 'active'))
    notify(u.id, type, title, body, link);
}

export function audit(user, action, entity = null, entityId = null, details = null) {
  db.prepare('INSERT INTO admin_activity_logs (user_id, actor_name, action, entity, entity_id, details) VALUES (?,?,?,?,?,?)')
    .run(user?.id ?? null, user?.name ?? 'system', action, entity, entityId, details ? JSON.stringify(details) : null);
}

export function sendEventReminders(nowMs = Date.now()) {
  const now = new Date(nowMs).toISOString();
  const soon = new Date(nowMs + 24 * 3600_000).toISOString();
  const due = db.prepare(`
    SELECT r.id, e.id AS event_id, e.title, e.start_at, e.duration_hours, e.venue, e.city,
           n.name AS ngo_name, ro.title AS role_title, v.user_id, u.name AS volunteer_name
    FROM event_registrations r
    JOIN events e ON e.id = r.event_id
    JOIN ngos n ON n.id = e.ngo_id
    JOIN event_roles ro ON ro.id = r.role_id
    JOIN volunteers v ON v.id = r.volunteer_id
    JOIN users u ON u.id = v.user_id
    WHERE r.status = 'confirmed' AND r.reminder_sent = 0 AND e.cancelled = 0 AND e.completed = 0
      AND e.start_at > ? AND e.start_at <= ?`).all(now, soon);
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  for (const d of due) {
    const when = new Date(d.start_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    const shortBody = `Starts ${when} at ${d.venue}, ${d.city}.`;
    const emailBody = [
      `Hi ${d.volunteer_name},`,
      '',
      `This is a reminder that "${d.title}" organised by ${d.ngo_name} starts within 24 hours.`,
      '',
      `Role: ${d.role_title}`,
      `Starts: ${when} (${d.duration_hours}h)`,
      `Venue: ${d.venue}, ${d.city}`,
      '',
      `View event details: ${clientUrl}/events/${d.event_id}`,
    ].join('\n');
    notify(d.user_id, 'reminder', `Reminder: ${d.title}`, shortBody, `/events/${d.event_id}`, {
      email: true,
      emailSubject: `Reminder: ${d.title} starts tomorrow`,
      emailBody,
    });
    db.prepare('UPDATE event_registrations SET reminder_sent = 1 WHERE id = ?').run(d.id);
  }
  return due.length;
}
