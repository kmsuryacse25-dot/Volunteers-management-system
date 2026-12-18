import db from './db.js';
import { parseJSON, eventStatus, eventEnd, makeCode, cleanSkills } from './util.js';

export function hydrateEvents(rows, volunteerId = null) {
  const roleStmt = db.prepare(`
    SELECT r.*, (SELECT COUNT(*) FROM event_registrations g WHERE g.role_id = r.id AND g.status = 'confirmed') AS confirmed,
                (SELECT COUNT(*) FROM event_registrations g WHERE g.role_id = r.id AND g.status IN ('pending','confirmed')) AS taken,
                (SELECT COUNT(*) FROM event_registrations g WHERE g.role_id = r.id AND g.status = 'waitlisted') AS waitlisted
    FROM event_roles r WHERE r.event_id = ? ORDER BY r.id`);
  const activeStmt = db.prepare("SELECT COUNT(*) c FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed')");
  const regStmt = db.prepare(`SELECT id, role_id, status FROM event_registrations WHERE event_id = ? AND volunteer_id = ?`);
  return rows.map((e) => {
    const roles = roleStmt.all(e.id).map((r) => ({ ...r, skills: parseJSON(r.skills) }));
    const total = e.max_volunteers ?? roles.reduce((a, r) => a + r.slots, 0);
    const taken = activeStmt.get(e.id).c;
    const skills_needed = cleanSkills(parseJSON(e.skills_needed));
    const out = {
      ...e,
      status: eventStatus(e),
      ends_at: eventEnd(e).toISOString(),
      roles,
      skills_needed,
      max_volunteers: total,
      total_slots: total,
      filled_slots: taken,
      is_full: total > 0 && taken >= total,
      registration_open: !e.cancelled && !e.completed && new Date(e.registration_deadline) > new Date() && new Date(e.start_at) > new Date(),
    };
    if (volunteerId) {
      const reg = regStmt.get(e.id, volunteerId);
      out.my_registration = reg && reg.status !== 'cancelled' ? reg : null;
    }
    return out;
  });
}

export const EVENT_SELECT = `
  SELECT e.*, n.name AS ngo_name, n.logo AS ngo_logo, n.status AS ngo_status, n.id AS ngo_ref
  FROM events e JOIN ngos n ON n.id = e.ngo_id`;

export function profileCompletion(vol, skillCount) {
  const checks = [vol.age, vol.gender, vol.phone, vol.address, vol.city, vol.bio,
    parseJSON(vol.interests).length > 0, skillCount > 0];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

export function volunteerStats(volunteerId) {
  const hours = db.prepare('SELECT COALESCE(SUM(hours),0) h FROM attendance WHERE volunteer_id = ?').get(volunteerId).h;
  const events = db.prepare('SELECT COUNT(*) c FROM attendance WHERE volunteer_id = ?').get(volunteerId).c;
  const certificates = db.prepare('SELECT COUNT(*) c FROM certificates WHERE volunteer_id = ?').get(volunteerId).c;
  return { hours, events_attended: events, certificates };
}

export function ngoRating(ngoId) {
  return db.prepare(`SELECT ROUND(AVG(rating),1) avg, COUNT(*) count FROM feedback WHERE ngo_id = ? AND kind = 'volunteer_to_ngo'`).get(ngoId);
}

export function issueDueCertificates(volunteerId = null) {
  const rows = db.prepare(`
    SELECT a.event_id, a.volunteer_id, a.hours, e.start_at, e.duration_hours, e.completed, e.cancelled
    FROM attendance a JOIN events e ON e.id = a.event_id
    WHERE (? IS NULL OR a.volunteer_id = ?)
      AND NOT EXISTS (SELECT 1 FROM certificates c WHERE c.event_id = a.event_id AND c.volunteer_id = a.volunteer_id)`)
    .all(volunteerId, volunteerId);
  const ins = db.prepare('INSERT INTO certificates (code, event_id, volunteer_id, hours) VALUES (?,?,?,?)');
  const issued = [];
  for (const r of rows) {
    if (r.cancelled) continue;
    if (!r.completed && eventEnd(r) > new Date()) continue;
    const code = makeCode('CERT', db, 'certificates', 'code');
    ins.run(code, r.event_id, r.volunteer_id, r.hours);
    issued.push({ code, ...r });
  }
  return issued;
}
