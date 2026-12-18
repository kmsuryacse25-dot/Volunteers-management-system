import fs from 'node:fs';
import path from 'node:path';
try { process.loadEnvFile(path.resolve('.env')); } catch { }
import db, { ROOT } from './lib/db.js';
import { hashPassword, makeCode, nowISO } from './lib/util.js';
import { overlaps } from './lib/util.js';

const PRIVATE = path.join(ROOT, 'private_uploads');
fs.mkdirSync(PRIVATE, { recursive: true });

let seedN = 42;
const rnd = () => ((seedN = (seedN * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const pickN = (a, n) => [...a].sort(() => rnd() - 0.5).slice(0, n);

const iso = (daysOffset, hour = 9) => {
  const d = new Date(); d.setDate(d.getDate() + daysOffset); d.setHours(hour, 0, 0, 0); return d.toISOString();
};

function tinyPdf(lines) {
  const esc = (s) => s.replace(/[()\\]/g, '\\$&');
  const content = `BT /F1 16 Tf 60 760 Td 20 TL ${lines.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

db.exec('PRAGMA foreign_keys = OFF');
for (const t of ['email_outbox', 'admin_activity_logs', 'feedback', 'certificates', 'notifications', 'attendance',
  'volunteer_allocations', 'event_registrations', 'event_roles', 'events', 'ngo_verification_history',
  'ngo_documents', 'ngos', 'volunteer_skills', 'volunteers', 'users']) {
  db.exec(`DELETE FROM ${t}`);
  try { db.exec(`DELETE FROM sqlite_sequence WHERE name='${t}'`); } catch { }
}
db.exec('PRAGMA foreign_keys = ON');
for (const f of fs.readdirSync(PRIVATE)) fs.rmSync(path.join(PRIVATE, f), { force: true });

const insUser = db.prepare('INSERT INTO users (unique_id, role, name, email, password_hash) VALUES (?,?,?,?,?)');
const addUser = (role, prefix, name, email, pw) =>
  Number(insUser.run(makeCode(prefix, db, 'users', 'unique_id'), role, name, email, hashPassword(pw)).lastInsertRowid);

const CITIES = {
  Bengaluru: [12.9716, 77.5946], Mysuru: [12.2958, 76.6394], Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707], Mangaluru: [12.9141, 74.856],
};
const jitter = (n) => n + (rnd() - 0.5) * 0.08;

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
if (!/^\S+@\S+\.\S+$/.test(ADMIN_EMAIL) || ADMIN_PASSWORD.length < 8 || !/[a-z]/.test(ADMIN_PASSWORD) || !/[A-Z]/.test(ADMIN_PASSWORD) || !/\d/.test(ADMIN_PASSWORD)) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env first (password: 8+ characters with upper case, lower case and a number).');
  process.exit(1);
}
const adminId = addUser('super_admin', 'ADM', process.env.ADMIN_NAME || 'Platform Admin', ADMIN_EMAIL, ADMIN_PASSWORD);

if (process.env.SEED_DEMO === 'false') {
  console.log(`Created Super Admin ${ADMIN_EMAIL} (no demo data).`);
  process.exit(0);
}

const NGOS = [
  { name: 'Asha Education Trust', cat: 'Education', city: 'Bengaluru', status: 'approved', email: 'ngo1@demo.com', owner: 'Meera Nair',
    mission: 'Every child deserves a classroom, a teacher and a chance.', desc: 'Runs free evening schools and digital literacy labs for children in urban slums.' },
  { name: 'GreenRoots Foundation', cat: 'Environment', city: 'Bengaluru', status: 'approved', email: 'ngo2@demo.com', owner: 'Karthik Rao',
    mission: 'Restore urban green cover, one lake and one tree at a time.', desc: 'Lake clean-ups, native tree plantations and community composting drives.' },
  { name: 'CareBridge Health Mission', cat: 'Healthcare', city: 'Mysuru', status: 'approved', email: 'ngo3@demo.com', owner: 'Dr. Farah Khan',
    mission: 'Bringing primary healthcare to the doorstep of rural families.', desc: 'Free health camps, first-aid training and elder-care visits across Mysuru district.' },
  { name: 'Annapurna Food Bank', cat: 'Food & Hunger', city: 'Hyderabad', status: 'approved', email: 'ngo4@demo.com', owner: 'Suresh Reddy',
    mission: 'No plate left empty.', desc: 'Collects surplus food from restaurants and weddings and serves it to the hungry.' },
  { name: 'Paws & Hearts Rescue', cat: 'Animal Welfare', city: 'Chennai', status: 'pending', email: 'ngo5@demo.com', owner: 'Divya Menon',
    mission: 'A safe home for every street animal.', desc: 'Rescue, vaccination and adoption drives for stray dogs and cats.' },
  { name: 'Hope Horizon Society', cat: 'Women Empowerment', city: 'Bengaluru', status: 'rejected', email: 'ngo6@demo.com', owner: 'Anil Kumar',
    mission: 'Skills and dignity for women.', desc: 'Tailoring and entrepreneurship workshops for women.', remarks: 'Registration certificate was unreadable and the registration number could not be verified.' },
  { name: 'Sahaya Relief Network', cat: 'Disaster Relief', city: 'Mangaluru', status: 'more_documents', email: 'ngo7@demo.com', owner: 'Ibrahim Sheikh',
    mission: 'First on the ground when disaster strikes.', desc: 'Flood and cyclone relief logistics along the coast.', remarks: 'Please upload your latest 80G / 12A tax-exemption certificate.' },
];
const insNgo = db.prepare(`INSERT INTO ngos (user_id, ngo_code, name, description, mission, category, registration_number,
  contact_email, contact_phone, website, address, city, lat, lng, status, remarks) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const insDoc = db.prepare('INSERT INTO ngo_documents (ngo_id, doc_type, original_name, stored_name, mime, size) VALUES (?,?,?,?,?,?)');
const insHist = db.prepare('INSERT INTO ngo_verification_history (ngo_id, action, remarks, acted_by, created_at) VALUES (?,?,?,?,?)');

const ngoIds = [];
NGOS.forEach((n, i) => {
  const uid = addUser('ngo_admin', 'NGO', n.owner, n.email, 'Ngo@12345');
  const [lat, lng] = CITIES[n.city];
  const code = makeCode('NGO', db, 'ngos', 'ngo_code');
  const id = Number(insNgo.run(uid, code, n.name, n.desc, n.mission, n.cat, `KA/${2010 + i}/NGO/${1000 + i * 37}`,
    `contact@${n.name.split(' ')[0].toLowerCase()}.org`, `+91 98${String(10000000 + i * 1234567).slice(0, 8)}`,
    `https://${n.name.split(' ')[0].toLowerCase()}.org`, `${10 + i}, Main Road, ${n.city}`, n.city, jitter(lat), jitter(lng),
    n.status, n.remarks || null).lastInsertRowid);
  ngoIds.push(id);
  for (const [type, label] of [['Registration Certificate', 'registration-certificate'], ['Address Proof', 'address-proof']]) {
    const stored = `seed-${id}-${label}.pdf`;
    fs.writeFileSync(path.join(PRIVATE, stored), tinyPdf([`${n.name}`, type, `Reg. no: KA/${2010 + i}/NGO/${1000 + i * 37}`, 'Demo document generated by the seed script']));
    insDoc.run(id, type, `${label}.pdf`, stored, 'application/pdf', fs.statSync(path.join(PRIVATE, stored)).size);
  }
  insHist.run(id, 'submitted', 'Application submitted', uid, iso(-40 + i));
  if (n.status === 'approved') insHist.run(id, 'approved', 'Documents verified', adminId, iso(-38 + i));
  if (n.status === 'rejected') insHist.run(id, 'rejected', n.remarks, adminId, iso(-20));
  if (n.status === 'more_documents') insHist.run(id, 'more_documents', n.remarks, adminId, iso(-5));
});

const SKILLS = ['Photography', 'First Aid', 'Event Management', 'Teaching', 'Cooking', 'Driving', 'Social Media', 'Fundraising',
  'Counselling', 'Gardening', 'Public Speaking', 'Data Entry', 'Videography', 'Translation', 'Animal Care', 'Logistics'];
const INTERESTS = ['Education', 'Healthcare', 'Environment', 'Food & Hunger', 'Animal Welfare', 'Elder Care', 'Child Welfare', 'Community Development'];
const NAMES = ['Aarav Sharma', 'Ananya Iyer', 'Rohan Gupta', 'Priya Patel', 'Vikram Singh', 'Sneha Kulkarni', 'Arjun Reddy', 'Kavya Nair',
  'Rahul Verma', 'Ishita Bose', 'Aditya Joshi', 'Pooja Hegde', 'Manish Kumar', 'Neha Desai', 'Siddharth Rao', 'Tanvi Shah', 'Yash Mehta',
  'Divya Pillai', 'Harsh Vardhan', 'Lakshmi Menon', 'Nikhil Bhat', 'Shruti Kamath', 'Varun Shetty', 'Zoya Ahmed', 'Omkar Patil', 'Riya Chatterjee', 'Deepak Naik'];
const insVol = db.prepare(`INSERT INTO volunteers (user_id, age, gender, phone, address, city, lat, lng, bio, interests, availability)
  VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
const insSkill = db.prepare('INSERT INTO volunteer_skills (volunteer_id, skill, level, years) VALUES (?,?,?,?)');
const LEVELS = ['Beginner', 'Intermediate', 'Expert'];

const volIds = [];
const makeVol = (name, email, skills, interests, city, age, availability = []) => {
  const uid = addUser('volunteer', 'VOL', name, email, 'Volunteer@123');
  const [lat, lng] = CITIES[city];
  const id = Number(insVol.run(uid, age, pick(['Female', 'Male']), `+91 9${Math.floor(100000000 + rnd() * 899999999)}`,
    `${Math.floor(rnd() * 90) + 1}, Park Street, ${city}`, city, jitter(lat), jitter(lng),
    'Passionate about community service.', JSON.stringify(interests), JSON.stringify(availability)).lastInsertRowid);
  for (const s of skills) insSkill.run(id, s.skill, s.level, s.years);
  volIds.push(id);
  return id;
};
makeVol('Surya Demo', 'volunteer@demo.com',
  [{ skill: 'Photography', level: 'Expert', years: 4 }, { skill: 'First Aid', level: 'Intermediate', years: 2 }, { skill: 'Teaching', level: 'Intermediate', years: 1 }],
  ['Education', 'Environment'], 'Bengaluru', 21);
NAMES.forEach((name, i) => {
  const skills = pickN(SKILLS, 2 + Math.floor(rnd() * 3)).map((skill) => ({ skill, level: pick(LEVELS), years: Math.floor(rnd() * 6) }));
  makeVol(name, `${name.split(' ')[0].toLowerCase()}${i}@demo.com`, skills, pickN(INTERESTS, 2), i % 6 === 5 ? 'Mysuru' : i % 7 === 6 ? 'Hyderabad' : 'Bengaluru',
    19 + Math.floor(rnd() * 25), rnd() > 0.7 ? [0, 6] : []);
});

const insEvent = db.prepare(`INSERT INTO events (ngo_id, title, description, category, start_at, duration_hours, venue, city, lat, lng,
  registration_deadline, eligibility, min_age, cancelled, completed) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const insRole = db.prepare('INSERT INTO event_roles (event_id, title, responsibilities, skills, slots) VALUES (?,?,?,?,?)');

const EVENTS = [
  [0, 'Weekend Learning Camp', 'Education', 6, 9, 6, [['Teacher', 'Run classroom sessions', ['Teaching'], 4], ['Photographer', 'Capture the day', ['Photography'], 1], ['Registration Desk', 'Welcome and sign in', ['Event Management'], 2]]],
  [0, 'Digital Literacy Drive', 'Education', 14, 10, 5, [['Trainer', 'Teach basic computer skills', ['Teaching', 'Data Entry'], 3], ['Coordinator', 'Plan the schedule', ['Event Management'], 1]]],
  [0, 'Book Donation Day', 'Education', -25, 10, 4, [['Collector', 'Collect and sort books', ['Logistics'], 4], ['Photographer', 'Event photography', ['Photography'], 1]]],
  [0, 'Annual Day Celebration', 'Education', -60, 16, 4, [['Stage Manager', 'Run the stage', ['Event Management', 'Public Speaking'], 2], ['Videographer', 'Record the programme', ['Videography'], 1]]],
  [1, 'Lake Clean-up Drive', 'Environment', 3, 7, 4, [['Clean-up Crew', 'Collect waste', ['Gardening'], 10], ['First Aider', 'On-site first aid', ['First Aid'], 2], ['Photographer', 'Document the drive', ['Photography'], 1]]],
  [1, 'Native Tree Plantation', 'Environment', 21, 8, 5, [['Planter', 'Plant and water saplings', ['Gardening'], 12], ['Event Manager', 'Manage volunteers', ['Event Management'], 2]]],
  [1, 'Composting Workshop', 'Environment', -12, 10, 3, [['Trainer', 'Run the workshop', ['Gardening', 'Public Speaking'], 2], ['Social Media', 'Live coverage', ['Social Media'], 1]]],
  [2, 'Free Health Camp', 'Healthcare', 9, 9, 7, [['First Aider', 'Basic checks and triage', ['First Aid'], 4], ['Counsellor', 'Patient counselling', ['Counselling'], 2], ['Registration', 'Patient registration', ['Data Entry'], 3], ['Driver', 'Transport equipment', ['Driving'], 1]]],
  [2, 'First-Aid Training for Schools', 'Healthcare', -18, 11, 3, [['Trainer', 'Teach first aid', ['First Aid', 'Teaching'], 3]]],
  [3, 'Community Kitchen Sunday', 'Food & Hunger', 1, 11, 5, [['Cook', 'Prepare meals', ['Cooking'], 6], ['Server', 'Serve and clean', ['Logistics'], 6], ['Driver', 'Deliver meals', ['Driving'], 2]]],
  [3, 'Wedding Surplus Rescue', 'Food & Hunger', -8, 20, 4, [['Collector', 'Collect surplus food', ['Logistics', 'Driving'], 4]]],
  [3, 'Festival Meal Drive', 'Food & Hunger', 30, 10, 6, [['Cook', 'Prepare festival meals', ['Cooking'], 8], ['Photographer', 'Photo story', ['Photography'], 1]]],
];

const eventIds = [];
const roleMap = {};
for (const [ngoIdx, title, cat, off, hour, hrs, roles] of EVENTS) {
  const nid = ngoIds[ngoIdx];
  const n = NGOS[ngoIdx];
  const [lat, lng] = CITIES[n.city];
  const start = iso(off, hour);
  const past = off < 0;
  const eid = Number(insEvent.run(nid, title, `${title} organised by ${n.name}. Join us and make a visible difference in the community. Refreshments are provided.`, cat, start, hrs,
    `${n.name.split(' ')[0]} Community Hall`, n.city, jitter(lat), jitter(lng),
    iso(off - 1, hour), 'Open to everyone above the minimum age. Wear comfortable clothes.', 16, 0, past ? 1 : 0).lastInsertRowid);
  eventIds.push(eid);
  roleMap[eid] = roles.map(([t, r, sk, slots]) => ({ id: Number(insRole.run(eid, t, r, JSON.stringify(sk), slots).lastInsertRowid), slots, title: t, skills: sk }));
}
{
  const n = NGOS[1]; const [lat, lng] = CITIES[n.city];
  const eid = Number(insEvent.run(ngoIds[1], 'Monsoon Seed Ball Workshop', 'Cancelled due to forecasted heavy rain.', 'Environment', iso(4, 10), 3, 'GreenRoots Studio', n.city, lat, lng, iso(3, 10), null, 16, 1, 0).lastInsertRowid);
  insRole.run(eid, 'Helper', 'Assist participants', '[]', 5);
  const now = new Date(); const start = new Date(now.getTime() - 2 * 3600_000).toISOString();
  const n0 = NGOS[0]; const [la, lo] = CITIES[n0.city];
  const oid = Number(insEvent.run(ngoIds[0], 'Reading Marathon (Live today)', 'A day of storytelling and reading with children.', 'Education', start, 8, 'Asha Learning Centre', n0.city, la, lo, iso(-1, 9), 'Open to all', 16, 0, 0).lastInsertRowid);
  roleMap[oid] = [{ id: Number(insRole.run(oid, 'Storyteller', 'Read to children', JSON.stringify(['Teaching', 'Public Speaking']), 4).lastInsertRowid), slots: 4 },
    { id: Number(insRole.run(oid, 'Photographer', 'Photos and video', JSON.stringify(['Photography']), 1).lastInsertRowid), slots: 1 }];
  eventIds.push(oid);
}

for (const e of db.prepare('SELECT id FROM events').all()) {
  const rs = db.prepare('SELECT skills, slots FROM event_roles WHERE event_id = ?').all(e.id);
  const sk = [...new Set(rs.flatMap((r) => JSON.parse(r.skills)))];
  db.prepare('UPDATE events SET max_volunteers = ?, skills_needed = ? WHERE id = ?').run(rs.reduce((a, r) => a + r.slots, 0), JSON.stringify(sk), e.id);
}

const insReg = db.prepare('INSERT INTO event_registrations (event_id, volunteer_id, role_id, status, created_at) VALUES (?,?,?,?,?)');
const insAtt = db.prepare('INSERT INTO attendance (event_id, volunteer_id, hours, method, checked_in_at) VALUES (?,?,?,?,?)');
const insCert = db.prepare('INSERT INTO certificates (code, event_id, volunteer_id, hours) VALUES (?,?,?,?)');
const insFb = db.prepare('INSERT INTO feedback (event_id, from_user_id, kind, ngo_id, volunteer_id, rating, comment) VALUES (?,?,?,?,?,?,?)');
const comments = ['Well organised and meaningful.', 'Loved the team spirit!', 'Great cause, would join again.', 'Could use better time management.', 'Amazing experience.'];

const busy = {};
const free = (vid, e) => !(busy[vid] || []).some((b) => overlaps(e.start_at, e.duration_hours, b.start, b.hours));
const userOfVol = db.prepare('SELECT user_id FROM volunteers WHERE id = ?');

for (const eid of eventIds) {
  const e = db.prepare('SELECT * FROM events WHERE id = ?').get(eid);
  if (e.cancelled) continue;
  const roles = roleMap[eid];
  if (!roles) continue;
  const count = {};
  const past = e.completed === 1;
  const wantedRegs = past ? 6 + Math.floor(rnd() * 6) : 8 + Math.floor(rnd() * 8);
  for (const vid of pickN(volIds, wantedRegs)) {
    if (!free(vid, e)) continue;
    const role = pick(roles);
    let status = past ? 'confirmed' : pick(['confirmed', 'confirmed', 'pending']);
    if ((count[role.id] || 0) >= role.slots) status = 'waitlisted';
    else count[role.id] = (count[role.id] || 0) + 1;
    insReg.run(eid, vid, role.id, status, iso(-30));
    if (status !== 'waitlisted') (busy[vid] = busy[vid] || []).push({ start: e.start_at, hours: e.duration_hours });
    if (past && status === 'confirmed' && rnd() > 0.15) {
      insAtt.run(eid, vid, e.duration_hours, rnd() > 0.3 ? 'qr' : 'manual', e.start_at);
      insCert.run(makeCode('CERT', db, 'certificates', 'code'), eid, vid, e.duration_hours);
      const rating = 3 + Math.floor(rnd() * 3);
      if (rnd() > 0.35) insFb.run(eid, userOfVol.get(vid).user_id, 'volunteer_to_ngo', e.ngo_id, null, rating, pick(comments));
      if (rnd() > 0.5) insFb.run(eid, db.prepare('SELECT user_id FROM ngos WHERE id = ?').get(e.ngo_id).user_id, 'ngo_to_volunteer', null, vid, 4 + Math.floor(rnd() * 2), 'Reliable and enthusiastic.');
    }
  }
}
{
  const demo = 1;
  for (const eid of [eventIds[2], eventIds[6]]) {
    const e = db.prepare('SELECT * FROM events WHERE id = ?').get(eid);
    if (!db.prepare('SELECT 1 FROM event_registrations WHERE event_id=? AND volunteer_id=?').get(eid, demo) && free(demo, e)) {
      insReg.run(eid, demo, roleMap[eid][0].id, 'confirmed', iso(-30));
      insAtt.run(eid, demo, e.duration_hours, 'qr', e.start_at);
      insCert.run(makeCode('CERT', db, 'certificates', 'code'), eid, demo, e.duration_hours);
    }
  }
}

const demoUser = userOfVol.get(1).user_id;
const insN = db.prepare('INSERT INTO notifications (user_id, type, title, body, link) VALUES (?,?,?,?,?)');
insN.run(demoUser, 'welcome', 'Welcome to VolunteerHub!', 'Add your skills to get personalised event recommendations.', '/volunteer/profile');
insN.run(demoUser, 'certificate', 'Certificate issued', 'Your certificate for Book Donation Day is ready.', '/volunteer/certificates');
const ngoOwner = (i) => db.prepare('SELECT user_id FROM ngos WHERE id = ?').get(ngoIds[i]).user_id;
insN.run(ngoOwner(0), 'approval', 'Your NGO is verified', 'You can now publish events.', '/ngo');
for (const u of db.prepare("SELECT id FROM users WHERE role='super_admin'").all())
  insN.run(u.id, 'verification', 'New NGO awaiting review', 'Paws & Hearts Rescue submitted documents.', '/admin/verification');

const insLog = db.prepare('INSERT INTO admin_activity_logs (user_id, actor_name, action, entity, entity_id, details, created_at) VALUES (?,?,?,?,?,?,?)');
insLog.run(adminId, 'Platform Admin', 'ngo.approved', 'ngo', ngoIds[0], '{"remarks":"Documents verified"}', iso(-38));
insLog.run(adminId, 'Platform Admin', 'ngo.rejected', 'ngo', ngoIds[5], '{"remarks":"Certificate unreadable"}', iso(-20));
insLog.run(adminId, 'Platform Admin', 'ngo.more_documents', 'ngo', ngoIds[6], '{"remarks":"Upload 80G certificate"}', iso(-5));

const c = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;
console.log(`Seeded: ${c('users')} users, ${c('ngos')} NGOs, ${c('volunteers')} volunteers, ${c('events')} events, ${c('event_registrations')} registrations, ${c('attendance')} attendance, ${c('certificates')} certificates.`);
console.log(`\nDemo logins\n  Super Admin : ${ADMIN_EMAIL} (the password you set in .env)\n  NGO Admin   : ngo1@demo.com / Ngo@12345   (ngo2..ngo4 also approved; ngo5 pending, ngo6 rejected, ngo7 needs documents)\n  Volunteer   : volunteer@demo.com / Volunteer@123\n`);
