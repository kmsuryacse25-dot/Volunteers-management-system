import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import db from './lib/db.js';
import { PUBLIC_UPLOADS, errorHandler } from './middleware.js';
import auth from './routes/auth.js';
import volunteers from './routes/volunteers.js';
import ngos from './routes/ngos.js';
import events from './routes/events.js';
import admin from './routes/admin.js';
import { notifications, feedback } from './routes/misc.js';
import { notify, sendEventReminders } from './lib/services.js';
import { issueDueCertificates } from './lib/queries.js';

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '200kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use('/uploads', express.static(PUBLIC_UPLOADS, { index: false, dotfiles: 'deny', maxAge: '7d' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', auth);
app.use('/api/volunteers', volunteers);
app.use('/api/ngos', ngos);
app.use('/api/events', events);
app.use('/api/admin', admin);
app.use('/api/notifications', notifications);
app.use('/api/feedback', feedback);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

function runJobs() {
  try {
    sendEventReminders();
    for (const c of issueDueCertificates()) {
      const uid = db.prepare('SELECT user_id FROM volunteers WHERE id = ?').get(c.volunteer_id)?.user_id;
      const title = db.prepare('SELECT title FROM events WHERE id = ?').get(c.event_id)?.title;
      if (uid) notify(uid, 'certificate', 'Certificate issued', `Your certificate for ${title} is ready.`, '/volunteer/certificates', { email: true });
    }
  } catch (e) { console.error('[jobs]', e.message); }
}
setInterval(runJobs, 60_000).unref();
setTimeout(runJobs, 5000).unref();

if (!db.prepare("SELECT 1 FROM users WHERE role = 'super_admin'").get())
  console.warn('\n[setup] No data yet. Run "npm run seed" to create the super admin and demo data.\n');

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`VolunteerHub API running on http://localhost:${port}`));
