import db from './db.js';
import { parseJSON, overlaps, haversineKm, cleanSkills } from './util.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const LEVEL = { Beginner: 0.55, Intermediate: 0.8, Expert: 1 };
const W = { skills: 55, interests: 15, experience: 10, availability: 10, proximity: 10 };

export function loadVolunteer(volunteerId) {
  const v = db.prepare(`
    SELECT v.*, u.name FROM volunteers v JOIN users u ON u.id = v.user_id WHERE v.id = ?`).get(volunteerId);
  if (!v) return null;
  v.interests = parseJSON(v.interests);
  v.availability = parseJSON(v.availability);
  v.skills = db.prepare('SELECT skill, level, years FROM volunteer_skills WHERE volunteer_id = ?').all(volunteerId);
  v.attended = db.prepare('SELECT COUNT(*) c FROM attendance WHERE volunteer_id = ?').get(volunteerId).c;
  return v;
}

function skillMatch(vol, role) {
  const required = parseJSON(role.skills);
  const matched = [], missing = [];
  let credit = 0;
  for (const req of required) {
    const have = vol.skills.find((s) => norm(s.skill) === norm(req) || norm(s.skill).includes(norm(req)) || norm(req).includes(norm(s.skill)));
    if (have) {
      matched.push({ skill: req, level: have.level, years: have.years });
      credit += (LEVEL[have.level] ?? 0.7) * Math.min(1, 0.9 + Math.min(have.years, 5) * 0.02);
    } else missing.push(req);
  }
  return { required, matched, missing, ratio: required.length ? credit / required.length : 0.5 };
}

export function findConflict(volunteerId, event) {
  const rows = db.prepare(`
    SELECT e.id, e.title, e.start_at, e.duration_hours FROM event_registrations r
    JOIN events e ON e.id = r.event_id
    WHERE r.volunteer_id = ? AND r.status IN ('pending','confirmed') AND e.cancelled = 0 AND e.id != ?`).all(volunteerId, event.id);
  return rows.find((o) => overlaps(event.start_at, event.duration_hours, o.start_at, o.duration_hours)) || null;
}

export function scoreVolunteerForRole(vol, role, event, { checkConflict = true } = {}) {
  const sm = skillMatch(vol, role);
  const interest = vol.interests.some((i) => norm(i) === norm(event.category)) ? 1 : 0;
  const level = sm.matched.length
    ? sm.matched.reduce((a, m) => a + (LEVEL[m.level] ?? 0.7), 0) / sm.matched.length : 0;
  const experience = level * 0.6 + Math.min(vol.attended, 10) / 10 * 0.4;
  const day = new Date(event.start_at).getDay();
  const availability = !vol.availability.length || vol.availability.includes(day) ? 1 : 0;
  const km = haversineKm(vol.lat, vol.lng, event.lat, event.lng);
  let proximity = 0.5;
  if (vol.city && event.city && vol.city.toLowerCase() === event.city.toLowerCase()) proximity = 1;
  else if (km != null) proximity = km <= 10 ? 1 : km <= 30 ? 0.7 : km <= 100 ? 0.3 : 0;

  const parts = {
    skills: sm.ratio * W.skills, interests: interest * W.interests, experience: experience * W.experience,
    availability: availability * W.availability, proximity: proximity * W.proximity,
  };
  const score = Math.round(Object.values(parts).reduce((a, b) => a + b, 0));

  const conflict = checkConflict ? findConflict(vol.id, event) : null;
  const tooYoung = vol.age < (event.min_age || 0);
  return {
    volunteer_id: vol.id, name: vol.name, role_id: role.id, role_title: role.title, score,
    matched: sm.matched, missing: sm.missing, parts, conflict, ineligible: tooYoung,
    reason: buildReason(vol, role, event, sm, { interest, availability, proximity, km, conflict, tooYoung }),
  };
}

function buildReason(vol, role, event, sm, x) {
  const bits = [];
  if (sm.required.length) {
    if (sm.matched.length)
      bits.push(`Has ${sm.matched.map((m) => `${m.skill} (${m.level}${m.years ? `, ${m.years}y` : ''})`).join(', ')} for the ${role.title} role`);
    if (sm.missing.length) bits.push(`missing ${sm.missing.join(', ')}`);
    if (!sm.matched.length) bits.length = 0, bits.push(`No listed skills match ${role.title} (${sm.required.join(', ')})`);
  } else bits.push(`${role.title} has no specific skill requirements`);
  if (x.interest) bits.push(`interested in ${event.category}`);
  if (vol.attended) bits.push(`${vol.attended} past event${vol.attended > 1 ? 's' : ''} attended`);
  bits.push(x.availability ? 'available on the event day' : 'may be unavailable on that weekday');
  if (vol.city && event.city && vol.city.toLowerCase() === event.city.toLowerCase()) bits.push(`based in ${event.city}`);
  else if (x.km != null) bits.push(`${Math.round(x.km)} km away`);
  if (x.conflict) bits.push(`CONFLICT: already booked for "${x.conflict.title}" at the same time`);
  if (x.tooYoung) bits.push(`below the minimum age of ${event.min_age}`);
  const s = bits.join('; ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}

function loadEvent(eventId) {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!event) return null;
  event.roles = db.prepare('SELECT * FROM event_roles WHERE event_id = ?').all(eventId);
  return event;
}

export function rankCandidates(eventId, roleId, limit = 20) {
  const event = loadEvent(eventId);
  const role = event?.roles.find((r) => r.id === Number(roleId));
  if (!role) return [];
  const ids = db.prepare(`SELECT v.id FROM volunteers v JOIN users u ON u.id = v.user_id WHERE u.status = 'active'`).all();
  const registered = new Set(db.prepare(`SELECT volunteer_id FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed','waitlisted')`).all(eventId).map((r) => r.volunteer_id));
  return ids.map(({ id }) => {
    const r = scoreVolunteerForRole(loadVolunteer(id), role, event);
    r.registered = registered.has(id);
    return r;
  }).filter((r) => !r.conflict && !r.ineligible)
    .sort((a, b) => b.score - a.score).slice(0, limit);
}

const ROLE_CATALOG = {
  photography: ['Event Photographer', 'Capture photos of the event for the NGO records and social media.'],
  videography: ['Videographer', 'Record video highlights and testimonials during the event.'],
  firstaid: ['First Aid Responder', 'Stay on standby for first aid and basic medical help.'],
  eventmanagement: ['Event Coordinator', 'Coordinate schedules, volunteers and on-ground activities.'],
  teaching: ['Teaching Facilitator', 'Teach and guide participants through the sessions.'],
  cooking: ['Kitchen Volunteer', 'Prepare and serve food for the event.'],
  driving: ['Transport & Delivery Driver', 'Handle pickups, drop-offs and deliveries.'],
  graphicdesign: ['Design & Branding Volunteer', 'Create posters, banners and other visuals.'],
  fundraising: ['Fundraising Volunteer', 'Reach out to donors and support fundraising at the event.'],
  counselling: ['Counselling Support', 'Offer a listening ear and basic guidance to beneficiaries.'],
  gardening: ['Gardening Volunteer', 'Plant, water and maintain the green spaces.'],
  socialmedia: ['Social Media Volunteer', 'Post live updates and promote the event online.'],
  translation: ['Translator', 'Help beneficiaries and volunteers communicate across languages.'],
  publicspeaking: ['Speaker & Emcee', 'Host sessions and address the audience.'],
  logistics: ['Logistics Coordinator', 'Manage supplies, set-up and transport on the ground.'],
  msoffice: ['Computer Skills Trainer', 'Teach basic computer operations and MS Office tools.'],
  communication: ['Communication Lead', 'Welcome participants and relay information clearly.'],
};

const same = (a, b) => !!a && !!b && (a === b || a.includes(b) || b.includes(a));

function roleText(skill, event) {
  const key = norm(skill);
  const hit = ROLE_CATALOG[key] || Object.entries(ROLE_CATALOG).find(([k]) => same(k, key))?.[1];
  return hit || [`${skill} Volunteer`, `Use your ${skill} skills to support ${event.title}.`];
}

export function peerSkills(eventId, excludeVolunteerId) {
  return db.prepare(`SELECT ro.skills FROM event_registrations r JOIN event_roles ro ON ro.id = r.role_id
    WHERE r.event_id = ? AND r.volunteer_id != ? AND r.status IN ('pending','confirmed','waitlisted')`)
    .all(eventId, excludeVolunteerId).map((x) => parseJSON(x.skills));
}

export function planRole(event, vol, peers = []) {
  const required = cleanSkills(parseJSON(event.skills_needed));
  const text = norm(`${event.title} ${event.category} ${event.description}`);
  const load = (skill) => peers.filter((p) => p.some((s) => same(norm(s), norm(skill)))).length;
  let cands = [];
  if (required.length) {
    for (const req of required) {
      const have = vol.skills.find((s) => same(norm(s.skill), norm(req)));
      if (have) cands.push({ skill: req, level: have.level, years: have.years });
    }
  } else {
    const related = vol.skills.filter((s) => norm(s.skill) && text.includes(norm(s.skill)));
    cands = (related.length ? related : vol.skills).map((s) => ({ skill: s.skill, level: s.level, years: s.years }));
  }
  if (!cands.length) {
    return {
      skill: null, title: 'General Volunteer', responsibilities: `Support the organisers with day-of tasks at ${event.title}.`, skills: [],
      reason: required.length ? `None of the volunteer's skills match the skills needed (${required.join(', ')}), so they are placed in general support.`
        : 'No skills listed on the profile, so they are placed in general support.',
    };
  }
  const ranked = cands.map((c) => ({ ...c, load: load(c.skill), score: (LEVEL[c.level] ?? 0.7) * 3 + Math.min(c.years || 0, 5) * 0.2 - load(c.skill) * 1.5 }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const [title, responsibilities] = roleText(best.skill, event);
  const others = ranked.slice(1).map((c) => c.skill);
  const reason = `${best.skill} (${best.level}${best.years ? `, ${best.years}y` : ''}) is the best fit for ${title}`
    + `${best.load ? `; ${best.load} other volunteer${best.load > 1 ? 's' : ''} already cover it, but it is still their strongest match` : '; no one else covers it yet'}`
    + `${others.length ? `. Other matching skills: ${others.join(', ')}` : ''}.`;
  return { skill: best.skill, title, responsibilities, skills: [best.skill], reason };
}

export function ensureRole(event, plan) {
  const roles = db.prepare('SELECT * FROM event_roles WHERE event_id = ?').all(event.id);
  const counts = db.prepare(`SELECT role_id, COUNT(*) c FROM event_registrations WHERE event_id = ? AND status IN ('pending','confirmed','waitlisted') GROUP BY role_id`).all(event.id);
  const used = (id) => counts.find((x) => x.role_id === id)?.c || 0;
  const fits = roles.filter((ro) => {
    const sk = parseJSON(ro.skills);
    return plan.skill ? sk.some((s) => same(norm(s), norm(plan.skill))) : !sk.length;
  }).sort((a, b) => used(a.id) - used(b.id));
  if (fits.length) return fits[0];
  const slots = Math.max(1, Number(event.max_volunteers) || 1);
  const id = db.prepare('INSERT INTO event_roles (event_id, title, responsibilities, skills, slots) VALUES (?,?,?,?,?)')
    .run(event.id, plan.title, plan.responsibilities, JSON.stringify(plan.skills), slots).lastInsertRowid;
  return db.prepare('SELECT * FROM event_roles WHERE id = ?').get(id);
}

export function saveAllocation(event, vol, role, plan) {
  const s = scoreVolunteerForRole(vol, role, event, { checkConflict: false });
  db.prepare(`INSERT INTO volunteer_allocations (event_id, role_id, volunteer_id, score, reason, source, status) VALUES (?,?,?,?,?,'ai','suggested')
    ON CONFLICT(event_id, volunteer_id) DO UPDATE SET role_id = excluded.role_id, score = excluded.score, reason = excluded.reason, source = 'ai', status = 'suggested'`)
    .run(event.id, role.id, vol.id, s.score, plan.reason);
}

export function allocateEvent(eventId) {
  const event = loadEvent(eventId);
  if (!event) return null;
  db.prepare(`DELETE FROM volunteer_allocations WHERE event_id = ? AND source = 'ai' AND status = 'suggested'`).run(eventId);

  const locked = new Set(db.prepare('SELECT volunteer_id FROM volunteer_allocations WHERE event_id = ?').all(eventId).map((a) => a.volunteer_id));
  const pending = db.prepare(`SELECT volunteer_id FROM event_registrations WHERE event_id = ? AND status = 'pending' ORDER BY created_at, id`).all(eventId)
    .filter((r) => !locked.has(r.volunteer_id));
  const pendingIds = new Set(pending.map((r) => r.volunteer_id));
  const peers = db.prepare(`SELECT r.volunteer_id, ro.skills FROM event_registrations r JOIN event_roles ro ON ro.id = r.role_id
    WHERE r.event_id = ? AND r.status IN ('confirmed','waitlisted','pending')`).all(eventId)
    .filter((x) => !pendingIds.has(x.volunteer_id)).map((x) => parseJSON(x.skills));

  let assigned = 0;
  const unassignable = [];
  for (const { volunteer_id } of pending) {
    const vol = loadVolunteer(volunteer_id);
    const conflict = findConflict(volunteer_id, event);
    if (conflict || vol.age < (event.min_age || 0)) {
      unassignable.push({ volunteer_id, name: vol.name, reason: conflict ? `Already booked for "${conflict.title}" at the same time.` : `Below the minimum age of ${event.min_age}.` });
      continue;
    }
    const plan = planRole(event, vol, peers);
    const role = ensureRole(event, plan);
    peers.push(parseJSON(role.skills));
    db.prepare('UPDATE event_registrations SET role_id = ? WHERE event_id = ? AND volunteer_id = ?').run(role.id, eventId, volunteer_id);
    saveAllocation(event, vol, role, plan);
    assigned++;
  }
  return { assigned, leftover: 0, unassignable };
}

export function recommendEvents(volunteerId, limit = 6) {
  const vol = loadVolunteer(volunteerId);
  if (!vol) return [];
  const events = db.prepare(`
    SELECT e.*, n.name AS ngo_name FROM events e JOIN ngos n ON n.id = e.ngo_id
    WHERE n.status = 'approved' AND e.cancelled = 0 AND e.completed = 0
      AND e.start_at > ? AND e.registration_deadline > ?
      AND e.id NOT IN (SELECT event_id FROM event_registrations WHERE volunteer_id = ? AND status != 'cancelled')`)
    .all(new Date().toISOString(), new Date().toISOString(), volunteerId);
  const out = [];
  for (const e of events) {
    if (vol.age < e.min_age) continue;
    const plan = planRole(e, vol, []);
    const required = cleanSkills(parseJSON(e.skills_needed));
    const best = scoreVolunteerForRole(vol, { id: 0, title: plan.title, skills: JSON.stringify(required.length ? required : plan.skills) }, e);
    if (!best || best.conflict) continue;
    out.push({ ...e, match_score: best.score, best_role: best.role_title, why: best.reason });
  }
  return out.sort((a, b) => b.match_score - a.match_score).slice(0, limit);
}

export async function polishReasons(items) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || !items.length) return items;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
        max_tokens: 1500,
        messages: [{ role: 'user', content:
          'Rewrite each volunteer-role match explanation in one friendly sentence (max 30 words). Keep every fact. ' +
          'Return ONLY a JSON array of strings, same order and length.\n' + JSON.stringify(items.map((i) => i.reason)) }],
      }),
    });
    if (!res.ok) return items;
    const data = await res.json();
    const arr = JSON.parse(data.content?.[0]?.text?.match(/\[[\s\S]*\]/)?.[0] || '[]');
    if (arr.length === items.length) items.forEach((it, i) => { if (typeof arr[i] === 'string') it.reason = arr[i]; });
  } catch { }
  return items;
}
