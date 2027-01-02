require('dotenv').config();
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { pool, init } = require('./db');
const { getSuggestions } = require('./ai');   // Gemini AI suggestions
const V = require('./public/validation.js');   // form ke rules (browser bhi yahi file use karta hai)
const { mailAdmins } = require('./mailer');     // admin ki Gmail par email
const { waitUntil } = require('@vercel/functions');   // jawab bhejne ke baad bhi kaam poora ho (Vercel)

const app = express();
app.use(express.json());
app.use((req, res, next) => { req.body = req.body || {}; next(); });   // body na ho to crash na ho
// Har :id sirf number ho (warna database error aata)
app.param('id', (req, res, next, id) => {
  if (!/^[0-9]{1,9}$/.test(id)) return res.status(400).json({ error: 'Invalid id' });
  next();
});
app.use(express.static(path.join(__dirname, 'public')));
// Database tables ek hi baar tayyar hon. Har /api request pehle yahan intezaar karti hai
// Vercel par: tables pehle se bane hon to dobara banane ki koshish nahi (tez, aur dusre servers se takrao nahi)
// Fail ho to agli request dobara koshish karti hai (pehle ek baar fail hone par sab requests fail rehti thin)
let dbReady = null;
function ensureDb() {
  if (!dbReady) {
    const start = process.env.VERCEL
      ? pool.query("SELECT to_regclass('public.chat_log') AS t").then((r) => (r.rows[0].t ? null : init()))
      : init();
    dbReady = start
      .then(() => console.log('Database Connected Successfully! (Neon PostgreSQL)'))
      .catch((e) => { dbReady = null; throw e; });
  }
  return dbReady;
}
app.use('/api', async (req, res, next) => {
  try { await ensureDb(); next(); }
  catch (e) { console.log('Database error:', e.message); res.status(500).json({ error: 'Database error' }); }
});

const T = require('./testcases');   // test cases (terminal / Vercel Logs mein live dikhte hain)
app.use('/api', T.middleware);

const CATEGORIES = ['Electrical', 'Plumbing', 'Cleaning', 'Internet'];
const PRIORITIES = ['Normal', 'Urgent', 'Low'];
const VISIT_TIMES = ['Anytime', 'Morning', 'Afternoon', 'Evening', 'After 5 PM'];

function makeToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function safeUser(u) {
  return { id: u.id, name: u.name, username: u.username, email: u.email, role: u.role, room: u.room, category: u.category };
}

// Email save waisi hi hoti hai jaisi likhi gayi. Par Ali@ aur ali@ se do account na banein
async function emailTaken(email, myId = 0) {
  const r = await pool.query('SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2', [email.trim(), myId]);
  return r.rows.length > 0;
}

// Token check karta hai
function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ error: 'Please log in again' });
  }
}

// Sirf admin ke liye
function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Only admin can do this' });
  next();
}

// ---------- Notification helpers (bell icon par number inse aata hai) ----------
// Complaint ka naam notification ke liye: "Internet complaint #3"
const label = (category, id) => `${category} complaint #${id}`;

// Ek user ko notification
async function notifyUser(userId, text) {
  if (!userId) return;
  await pool.query('INSERT INTO notifications (user_id, text) VALUES ($1, $2)', [userId, text]);
}
// Saare admins ko notification (website ki bell) aur Gmail par email bhi
// details = email mein table ki tarah dikhne wali cheezein (optional)
async function notifyAdmins(text, details) {
  await pool.query("INSERT INTO notifications (user_id, text) SELECT id, $1 FROM users WHERE role = 'admin'", [text]);
  waitUntil(mailAdmins(text, details));   // email peeche jati hai, user intezaar nahi karta
}
// Saare residents aur staff ko notification (notice ke liye)
async function notifyEveryone(text) {
  await pool.query("INSERT INTO notifications (user_id, text) SELECT id, $1 FROM users WHERE role IN ('resident', 'staff')", [text]);
}

// ---------- Resident Signup ----------
app.post('/api/signup', async (req, res) => {
  try {
    const { name, username, room, email, password, phone } = req.body;   // (NAYA) phone yahan se uthaya

    // Rules validation.js mein hain. Pehli galti ka message wapas jata hai
    const err = V.checkName(name) || V.checkUsername(username) || V.checkRoom(room) || V.checkPhone(phone) || V.checkEmail(email) || V.checkPassword(password);
    if (err) return res.status(400).json({ error: err });
    if (await emailTaken(email)) return res.status(400).json({ error: 'This email is already registered' });

    const cleanPhone = phone.replace(/[\s-]/g, '');   // (NAYA) sirf digits save hote hain

    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (name, email, password_hash, role, room, phone_number, username, last_login) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) RETURNING *',
      [name.trim(), email.trim(), hash, 'resident', room.trim(), cleanPhone, username.trim()]
    );
    const user = result.rows[0];

    // Resident ko welcome, admin ko batao ke naya resident aaya
    await notifyUser(user.id, 'Welcome to HostelCare! You can now submit complaints.');
    await notifyAdmins(`New resident registered: ${user.name} (${user.room}).`,
      { Name: user.name, Room: user.room, Email: user.email, Phone: cleanPhone });

    res.json({ token: makeToken(user), user: safeUser(user) });
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: e.constraint === 'users_username_unique' ? 'This username is already taken' : 'This email is already registered' });
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Ping: login page khulte hi database ko jaga deta hai (Neon so jata hai) ----------
app.get('/api/ping', (req, res) => {
  pool.query('SELECT 1').catch(() => {});
  res.json({ ok: true });
});

// ---------- Login ----------
app.post('/api/login', async (req, res) => {
  try {
    const { email, password, role } = req.body;

    // "email" field mein email ya username dono aa sakte hain
    const err = V.checkLoginId(email, role) || (password ? '' : 'Password is required.');
    if (err) return res.status(400).json({ error: err });

    // Email ya username BILKUL waisa hona chahiye jaisa account banate waqt likha tha
    const column = email.includes('@') ? 'email' : 'username';

    // 1. Sirf EK query (pehle 2 thi, har query database tak ka safar hai)
    // testcases.js ne user aur password check kar liya ho to dobara nahi karte (login tez)
    const user = req.verifiedUser || (await pool.query(`SELECT * FROM users WHERE ${column} = $1`, [email])).rows[0];

    if (!user) {
      return res.status(401).json({ error: `No account found with this ${column === 'email' ? 'email' : 'username'}.` });
    }

    // 2. Account mil gaya, par role galat select kiya
    if (user.role !== role) {
      return res.status(401).json({ error: 'Wrong role selected for this account.' });
    }

    // 3. Ab password check karo
    const ok = req.verifiedUser ? true : await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }

    // last_login peeche update hota hai
    pool.query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id])
      .catch(e => console.log('last_login error:', e.message));

    res.json({ token: makeToken(user), user: safeUser(user) });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- (NAYA) Forgot password: resident email + signup wala phone number se naya password ----------
app.post('/api/forgot-password', async (req, res) => {
  try {
    const { email, phone, password } = req.body;

    // Teeno ke rules validation.js mein hain
    const err = V.checkEmail(email) || V.checkPhone(phone) || V.checkPassword(password);
    if (err) return res.status(400).json({ error: err });

    const cleanPhone = phone.replace(/[\s-]/g, '');

    // Sirf resident, aur email + phone dono match hon. Galat ho to ek hi message (andaza na lage)
    const r = await pool.query(
      `SELECT id, password_hash FROM users
       WHERE email = $1 AND role = 'resident'
         AND regexp_replace(COALESCE(phone_number, ''), '\\D', '', 'g') = $2`,
      [email, cleanPhone]
    );
    const user = r.rows[0];
    if (!user) return res.status(400).json({ error: 'Email and phone number do not match.' });

    // Naya password purane jaisa na ho
    if (await bcrypt.compare(password, user.password_hash)) {
      return res.status(400).json({ error: 'New password must be different from the old one.' });
    }

    const hash = await bcrypt.hash(password, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, user.id]);
    await notifyUser(user.id, 'Your password was reset.');

    res.json({ ok: true });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/staff', auth, adminOnly, async (req, res) => {
  const result = await pool.query(
    `SELECT u.id, u.name, u.username, u.email, u.category, u.created_at,
       (SELECT COUNT(*) FROM complaints c WHERE c.assigned_to = u.id AND c.status <> 'Resolved')::int AS open_count
     FROM users u WHERE u.role = 'staff' ORDER BY u.id DESC`
  );
  res.json(result.rows);
});

// ---------- Staff account banana (admin) ----------
app.post('/api/staff', auth, adminOnly, async (req, res) => {
  try {
    const { name, username, email, password, category } = req.body;

    // Rules validation.js mein hain
    const err = V.checkName(name) || V.checkUsername(username) || V.checkEmail(email) || V.checkPassword(password)
      || (CATEGORIES.includes(category) ? '' : 'Wrong category');
    if (err) return res.status(400).json({ error: err });
    if (await emailTaken(email)) return res.status(400).json({ error: 'This email is already registered' });

    const hash = await bcrypt.hash(password, 10);
    const r = await pool.query(
      'INSERT INTO users (name, email, password_hash, role, category, username) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [name.trim(), email.trim(), hash, 'staff', category, username.trim()]
    );

    // Naye staff ko welcome
    await notifyUser(r.rows[0].id, `Welcome to HostelCare! You are the ${category} staff member.`);

    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: e.constraint === 'users_username_unique' ? 'This username is already taken' : 'This email is already registered' });
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Staff UPDATE (admin) ----------
app.put('/api/staff/:id', auth, adminOnly, async (req, res) => {
  try {
    const { name, username, email, category } = req.body;
    const err = V.checkName(name) || V.checkUsername(username) || V.checkEmail(email) || (CATEGORIES.includes(category) ? '' : 'Wrong category');
    if (err) return res.status(400).json({ error: err });
    if (await emailTaken(email, Number(req.params.id))) return res.status(400).json({ error: 'This email is already registered' });

    const id = Number(req.params.id);
    const old = await pool.query("SELECT category FROM users WHERE id = $1 AND role = 'staff'", [id]);
    if (!old.rows[0]) return res.status(404).json({ error: 'Staff not found' });

    await pool.query("UPDATE users SET name = $1, email = $2, category = $3, username = $5 WHERE id = $4 AND role = 'staff'",
      [name.trim(), email.trim(), category, id, username.trim()]);

    // Category badli to is ka baaki kaam purani category ke sab se free staff ko do
    const oldCategory = old.rows[0].category;
    if (oldCategory !== category) {
      const other = await pool.query(
        `SELECT u.id FROM users u WHERE u.role = 'staff' AND u.category = $1 AND u.id <> $2
         ORDER BY (SELECT COUNT(*) FROM complaints c WHERE c.assigned_to = u.id AND c.status <> 'Resolved'), u.id
         LIMIT 1`, [oldCategory, id]);
      const newId = other.rows[0] ? other.rows[0].id : null;
      await pool.query("UPDATE complaints SET assigned_to = $1 WHERE assigned_to = $2 AND status <> 'Resolved'", [newId, id]);
    }

    await notifyUser(id, 'Admin updated your account details.');
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: e.constraint === 'users_username_unique' ? 'This username is already taken' : 'This email is already registered' });
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Staff delete (admin) ----------
app.delete('/api/staff/:id', auth, adminOnly, async (req, res) => {
  const id = req.params.id;
  const s = await pool.query("SELECT category FROM users WHERE id = $1 AND role = 'staff'", [id]);
  if (!s.rows[0]) return res.json({ ok: true });

  // Same category ka dusra staff jiske paas sabse kam open kaam hai
  const other = await pool.query(
    `SELECT u.id FROM users u
     WHERE u.role = 'staff' AND u.category = $1 AND u.id <> $2
     ORDER BY (SELECT COUNT(*) FROM complaints c WHERE c.assigned_to = u.id AND c.status <> 'Resolved'), u.id
     LIMIT 1`, [s.rows[0].category, id]);
  const newId = other.rows[0] ? other.rows[0].id : null;

  // Kitni complaints dusre staff ko jayengi
  const moved = await pool.query("SELECT id FROM complaints WHERE assigned_to = $1 AND status <> 'Resolved'", [id]);

  await pool.query("UPDATE complaints SET assigned_to = $1 WHERE assigned_to = $2 AND status <> 'Resolved'", [newId, id]);
  await pool.query("DELETE FROM users WHERE id = $1 AND role = 'staff'", [id]);

  // Jis staff ko complaints mili usko batao (category ke saath)
  if (newId && moved.rows.length) await notifyUser(newId, `${moved.rows.length} ${s.rows[0].category} complaint(s) were moved to you.`);

  res.json({ ok: true });
});

// ---------- Quick AI suggestion (Gemini) ----------
// Resident complaint likhta hai, AI 3-4 aasan steps deta hai
app.post('/api/ai-suggest', auth, async (req, res) => {
  if (req.user.role !== 'resident') return res.status(403).json({ error: 'Only residents can use this' });
  const { category, text } = req.body;
  const err = V.checkText(text, 'Description', 10, 500);
  if (err || !CATEGORIES.includes(category)) return res.status(400).json({ error: err || 'Choose a category' });
  try {
    res.json(await getSuggestions(category, text));
  } catch (e) {
    console.log('AI error:', e.message);
    res.status(503).json({ error: 'AI is not available right now. You can submit your complaint normally.' });
  }
});

// Resident ne bataya: "fixed" (solved: true) ya "still not fixed" (solved: false)
app.post('/api/ai-result', auth, async (req, res) => {
  try {
    await pool.query('INSERT INTO ai_log (user_id, solved) VALUES ($1, $2)', [req.user.id, req.body.solved === true]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: 'Could not save' }); }
});

// Admin ke dashboard ke liye: AI ne kitni problems solve karwayi
app.get('/api/ai-stats', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    const r = await pool.query('SELECT COUNT(*) FILTER (WHERE solved)::int AS solved, COUNT(*)::int AS total FROM ai_log');
    res.json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: 'Could not load' }); }
});

// ---------- Complaint history (timeline) ----------
// Ek line mein history table mein naya step likhta hai
async function addHistory(complaintId, status, note) {
  await pool.query('INSERT INTO complaint_history (complaint_id, status, note) VALUES ($1, $2, $3)', [complaintId, status, note || '']);
}

// Complaint ki timeline (resident: apni, staff: apni assigned, admin: sab)
app.get('/api/complaints/:id/history', auth, async (req, res) => {
  const c = await pool.query('SELECT resident_id, assigned_to, created_at FROM complaints WHERE id = $1', [req.params.id]);
  const row = c.rows[0];
  if (!row) return res.status(404).json({ error: 'Complaint not found' });
  const allowed = req.user.role === 'admin' || row.resident_id === req.user.id || row.assigned_to === req.user.id;
  if (!allowed) return res.status(403).json({ error: 'Not allowed' });

  const h = await pool.query('SELECT status, note, created_at FROM complaint_history WHERE complaint_id = $1 ORDER BY id', [req.params.id]);
  // Purani complaints (history se pehle ki) ke liye sirf Submitted dikhao
  res.json(h.rows.length ? h.rows : [{ status: 'Submitted', note: '', created_at: row.created_at }]);
});

// ---------- Complaints ----------
app.get('/api/complaints', auth, async (req, res) => {
  let where = '';
  let params = [];
  if (req.user.role === 'resident') { where = 'WHERE c.resident_id = $1'; params = [req.user.id]; }
  if (req.user.role === 'staff') { where = 'WHERE c.assigned_to = $1'; params = [req.user.id]; }

  const result = await pool.query(
    `SELECT c.*, u.name AS resident_name, u.room, s.name AS staff_name
     FROM complaints c
     JOIN users u ON u.id = c.resident_id
     LEFT JOIN users s ON s.id = c.assigned_to
     ${where}
     ORDER BY c.id DESC`, params);
  res.json(result.rows);
});

// ---------- Complaint submit karna (notification: resident, staff, admin) ----------
app.post('/api/complaints', auth, async (req, res) => {
  try {
    if (req.user.role !== 'resident') return res.status(403).json({ error: 'Only residents can submit complaints' });
    const { category, priority, visit_time, description } = req.body;
    if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose a category' });

    // Description ka rule validation.js mein hai (kam se kam 10 characters)
    const err = V.checkText(description, 'Description', 10, 500);
    if (err) return res.status(400).json({ error: err });

    // Us category ka wo staff jiske paas sabse kam open kaam hai
    const s = await pool.query(
      `SELECT u.id FROM users u
       WHERE u.role = 'staff' AND u.category = $1
       ORDER BY (SELECT COUNT(*) FROM complaints c WHERE c.assigned_to = u.id AND c.status <> 'Resolved'), u.id
       LIMIT 1`, [category]);
    const staffId = s.rows[0] ? s.rows[0].id : null;

    const r = await pool.query(
      `INSERT INTO complaints (resident_id, assigned_to, category, priority, visit_time, description)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [req.user.id, staffId, category, PRIORITIES.includes(priority) ? priority : 'Normal', VISIT_TIMES.includes(visit_time) ? visit_time : 'Anytime', description.trim()]);

    const id = r.rows[0].id;

    // Timeline: Submitted, aur auto-assign hua to kis staff ko
    await addHistory(id, 'Submitted', 'Complaint submitted by resident');
    let staffName = 'Not assigned yet';
    if (staffId) {
      const sn = await pool.query('SELECT name FROM users WHERE id = $1', [staffId]);
      staffName = sn.rows[0].name;
      await addHistory(id, 'Assigned', 'Auto-assigned to ' + staffName + ' (least busy staff)');
    }

    // Resident, staff aur admin teeno ko notification (admin ko email bhi)
    const [, , who] = await Promise.all([notifyUser(req.user.id, `Your ${label(category, id)} was submitted.`),
      notifyUser(staffId, `New ${label(category, id)} was assigned to you.`),
      pool.query('SELECT name, room FROM users WHERE id = $1', [req.user.id])]);
    await notifyAdmins(`New ${label(category, id)} from ${who.rows[0].name} (${who.rows[0].room}).`, {
      Complaint: label(category, id),
      Resident: who.rows[0].name,
      Room: who.rows[0].room,
      Category: category,
      Priority: priority || 'Normal',
      'Preferred visit time': visit_time || 'Anytime',
      Description: description.trim(),
      'Assigned to': staffName
    });

    res.json({ ok: true, id });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Resolved complaint ko rating dena (notification: staff, admin) ----------
app.post('/api/complaints/:id/rate', auth, async (req, res) => {
  const rating = parseInt(req.body.rating);
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Choose 1 to 5 stars' });
  const r = await pool.query(
    "UPDATE complaints SET rating = $1 WHERE id = $2 AND resident_id = $3 AND status = 'Resolved' AND rating IS NULL RETURNING assigned_to, category",
    [rating, req.params.id, req.user.id]);

  // Rating mili to staff aur admin ko batao
  if (r.rows[0]) {
    const name = label(r.rows[0].category, req.params.id);
    await notifyUser(r.rows[0].assigned_to, `${name} got ${rating} star(s) from the resident.`);
    await notifyAdmins(`${name} was rated ${rating} star(s).`, { Complaint: name, Rating: rating + ' / 5' });
  }
  res.json({ ok: true });
});

// ---------- Resident: apni Pending complaint delete karna ----------
// Sirf wahi complaint delete hogi jo is resident ki ho aur jiska status Pending ho
app.delete('/api/complaints/:id', auth, async (req, res) => {
  if (req.user.role !== 'resident') return res.status(403).json({ error: 'Only residents can delete their complaints' });
  const r = await pool.query(
    "DELETE FROM complaints WHERE id = $1 AND resident_id = $2 AND status = 'Pending' RETURNING id",
    [req.params.id, req.user.id]);
  if (!r.rows[0]) return res.status(400).json({ error: 'Only your Pending complaints can be deleted' });
  res.json({ ok: true });
});

// ---------- Resident: apni Pending complaint UPDATE karna ----------
app.put('/api/complaints/:id', auth, async (req, res) => {
  try {
    if (req.user.role !== 'resident') return res.status(403).json({ error: 'Only residents can edit their complaints' });
    const { priority, visit_time, description } = req.body;
    const err = V.checkText(description, 'Description', 10, 500)
      || (PRIORITIES.includes(priority) ? '' : 'Choose a priority')
      || (VISIT_TIMES.includes(visit_time) ? '' : 'Choose a visit time');
    if (err) return res.status(400).json({ error: err });

    const r = await pool.query(
      "UPDATE complaints SET priority = $1, visit_time = $2, description = $3 WHERE id = $4 AND resident_id = $5 AND status = 'Pending' RETURNING assigned_to, category",
      [priority, visit_time, String(description).trim(), req.params.id, req.user.id]);
    if (!r.rows[0]) return res.status(400).json({ error: 'Only your Pending complaints can be edited' });

    await addHistory(req.params.id, 'Edited', 'Resident updated the complaint');
    await notifyUser(r.rows[0].assigned_to, `${label(r.rows[0].category, req.params.id)} was updated by the resident.`);
    res.json({ ok: true });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Notices ----------
app.get('/api/notices', auth, async (req, res) => {
  const r = await pool.query('SELECT * FROM notices ORDER BY id DESC');
  res.json(r.rows);
});

// ---------- Notifications ----------
app.get('/api/notifications', auth, async (req, res) => {
  const r = await pool.query('SELECT * FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 50', [req.user.id]);
  res.json({ items: r.rows, unread: r.rows.filter(n => !n.is_read).length });
});

app.post('/api/notifications/read', auth, async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.user.id]);
  res.json({ ok: true });
});

// ---------- Change password ----------
app.post('/api/password', auth, async (req, res) => {
  try {
    const { old, next, confirm } = req.body;
    if (!old || !next) return res.status(400).json({ error: 'Fill both boxes' });
    if (confirm !== true) return res.status(400).json({ error: 'Please tick the confirm box.' });

    // Naya password strong ho (validation.js) aur purane se alag ho
    const err = V.checkPassword(next) || (old === next ? 'New password must be different from the current one.' : '');
    if (err) return res.status(400).json({ error: err });

    const r = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const ok = await bcrypt.compare(old, r.rows[0].password_hash);
    if (!ok) return res.status(400).json({ error: 'Current password is wrong' });

    const hash = await bcrypt.hash(next, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);

    // Apne aap ko bhi message (security ke liye)
    await notifyUser(req.user.id, 'Your password was changed.');

    res.json({ ok: true });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Admin: complaint ka staff badalna, PUT method (notification: naya staff, purana staff, resident) ----------
app.put('/api/complaints/:id/assign', auth, adminOnly, assignComplaint);
app.patch('/api/complaints/:id/assign', auth, adminOnly, assignComplaint);   // purana PATCH bhi chalta rahe
async function assignComplaint(req, res) {
  const staffId = parseInt(req.body.staff_id);
  if (!staffId) return res.status(400).json({ error: 'Choose a staff member' });

  // Purana staff, resident aur category pehle nikal lo
  const old = await pool.query('SELECT assigned_to, resident_id, category FROM complaints WHERE id = $1', [req.params.id]);
  if (!old.rows[0]) return res.status(404).json({ error: 'Complaint not found' });
  const oldStaff = old.rows[0].assigned_to;
  const name = label(old.rows[0].category, req.params.id);

  const chosen = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'staff'", [staffId]);
  if (!chosen.rows[0]) return res.status(400).json({ error: 'Staff member not found' });

  await pool.query('UPDATE complaints SET assigned_to = $1 WHERE id = $2', [staffId, req.params.id]);

  // Naye staff, purane staff aur resident ko batao
  const st = await pool.query('SELECT name FROM users WHERE id = $1', [staffId]);
  await addHistory(req.params.id, 'Reassigned', 'Admin assigned to ' + st.rows[0].name);
  await notifyUser(staffId, `${name} was assigned to you.`);
  if (oldStaff && oldStaff !== staffId) await notifyUser(oldStaff, `${name} was taken away from you.`);
  await notifyUser(old.rows[0].resident_id, `Your ${name} is now handled by ${st.rows[0].name}.`);

  res.json({ ok: true });
}

// ---------- Complaint ka status badalna, PUT method (admin: koi bhi, staff: sirf apni) ----------
app.put('/api/complaints/:id/status', auth, updateStatus);
app.patch('/api/complaints/:id/status', auth, updateStatus);   // purana PATCH bhi chalta rahe
async function updateStatus(req, res) {
  if (req.user.role === 'resident') return res.status(403).json({ error: 'Not allowed' });
  const { status } = req.body;
  if (!['Pending', 'In Progress', 'Resolved'].includes(status)) return res.status(400).json({ error: 'Wrong status' });

  let r;
  if (req.user.role === 'admin') {
    r = await pool.query('UPDATE complaints SET status = $1 WHERE id = $2 RETURNING resident_id, assigned_to, category', [status, req.params.id]);
  } else {
    r = await pool.query('UPDATE complaints SET status = $1 WHERE id = $2 AND assigned_to = $3 RETURNING resident_id, assigned_to, category',
      [status, req.params.id, req.user.id]);
  }

  if (r.rows[0]) {
    const name = label(r.rows[0].category, req.params.id);
    await addHistory(req.params.id, status, 'Status changed by ' + req.user.role);

    // Resident ko hamesha notification
    await notifyUser(r.rows[0].resident_id, `Your ${name} is now ${status}.`);

    if (req.user.role === 'staff') {
      // Staff ne badla to admin ko batao
      const st = await pool.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
      await notifyAdmins(`${name} marked ${status} by ${st.rows[0].name}.`, { Complaint: name, 'New status': status, 'Changed by': st.rows[0].name + ' (staff)' });
    } else {
      // Admin ne badla to staff ko batao
      await notifyUser(r.rows[0].assigned_to, `Admin changed ${name} to ${status}.`);
    }
  }
  res.json({ ok: true });
}

// ---------- Landing Page Contact Form ----------
app.post('/api/contact', async (req, res) => {
  try {
    const { name, room, email, message } = req.body;

    // Validation check
    const err = V.checkName(name) || (room ? V.checkRoom(room) : '') || V.checkEmail(email) || V.checkText(message, 'Message', 10, 500);
    if (err) return res.status(400).json({ error: err });

    await pool.query(
      'INSERT INTO contacts (name, room, email, message) VALUES ($1, $2, $3, $4)',
      [name.trim(), room ? room.trim() : null, email.trim().toLowerCase(), message.trim()]
    );

    res.json({ ok: true });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Admin: contact messages dekhna (Read) ----------
app.get('/api/contact', auth, adminOnly, async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM contacts ORDER BY id DESC');
    res.json(r.rows);
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Admin: contact message delete karna (Delete) ----------
app.delete('/api/contact/:id', auth, adminOnly, async (req, res) => {
  try {
    const r = await pool.query('DELETE FROM contacts WHERE id = $1 RETURNING id', [req.params.id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Message not found' });
    res.json({ ok: true });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Admin: notice post karna ----------
app.post('/api/notices', auth, adminOnly, async (req, res) => {
  const text = (req.body.text || '').trim();
  const err = V.checkText(text, 'Notice', 3, 300);
  if (err) return res.status(400).json({ error: err });
  await pool.query('INSERT INTO notices (text) VALUES ($1)', [text]);

  // Saare residents aur staff ko batao
  await notifyEveryone('New notice: ' + (text.length > 60 ? text.slice(0, 60) + '...' : text));

  res.json({ ok: true });
});

// ---------- Admin: notice UPDATE ----------
app.put('/api/notices/:id', auth, adminOnly, async (req, res) => {
  try {
    const text = String(req.body.text || '').trim();
    const err = V.checkText(text, 'Notice', 3, 300);
    if (err) return res.status(400).json({ error: err });
    const r = await pool.query('UPDATE notices SET text = $1 WHERE id = $2 RETURNING id', [text, req.params.id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Notice not found' });
    res.json({ ok: true });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- Admin: notice DELETE ----------
app.delete('/api/notices/:id', auth, adminOnly, async (req, res) => {
  try {
    const r = await pool.query('DELETE FROM notices WHERE id = $1 RETURNING id', [req.params.id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Notice not found' });
    res.json({ ok: true });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- FAQ: Java socket server se jawab lena (Server.java, port 5000) ----------
// Yahan Node "Client" hai: "number:" bhejta hai, Server.java jawab wapas deta hai
// Vercel par Java nahi chalta, wahan faq-server.js (Node socket server) yehi kaam karta hai
const net = require('net');
const faqDirect = process.env.VERCEL ? require('./faq-server') : null;
app.get('/api/faq/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 10) return res.status(400).json({ error: 'Invalid question' });

  let done = false;
  const socket = net.connect(5000, '127.0.0.1');
  socket.setTimeout(3000);
  const finish = (code, body) => { if (done) return; done = true; socket.destroy(); res.status(code).json(body); };
  // Socket na chale: Vercel par seedha faq-server.js se jawab, laptop par Java band = offline message
  const fail = () => {
    if (faqDirect) return finish(200, { answer: faqDirect.handle(id + ':').response });
    finish(503, { error: 'FAQ server is offline. Please start Server.java.' });
  };

  socket.on('connect', () => socket.write(id + ':\n'));
  socket.on('data', (chunk) => {
    if (done) return;
    done = true;
    res.json({ answer: chunk.toString().trim() });
    socket.end('11:\n');   // 11 = exit, server session band kar deta hai
  });
  socket.on('timeout', fail);
  socket.on('error', fail);
});

// ---------- CHATBOT: khud likha sawal (jawab hamesha aata hai) ----------
const chatbot = require('./chatbot');
app.post('/api/chat', async (req, res) => {
  try {
    const question = String(req.body.question || '').trim();
    const result = await chatbot.answer(question, req.ip);
    // Sawal aur jawab database mein save. Save fail ho to bhi chat ka jawab milta hai
    if (question) {
      await pool.query('INSERT INTO chat_log (question, answer, source) VALUES ($1, $2, $3)',
        [question.slice(0, 500), result.answer, result.source])
        .catch((e) => console.log('chat_log error:', e.message));
    }
    res.json(result);
  } catch (e) {
    console.log('Chat error:', e.message);
    res.status(500).json({ error: 'Chat is not available right now.' });
  }
});

// ---------- GLOBAL EXCEPTION HANDLING ----------
// Ghalat API address
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found' }));
// Kisi bhi route ka bacha hua error yahan aata hai (server crash nahi hota, user ko JSON message)
app.use((err, req, res, next) => {
  console.log('Unhandled error:', err.message);
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid data sent' });
  res.status(err.status || 500).json({ error: err.status && err.status < 500 ? 'Invalid request' : 'Server error' });
});
process.on('unhandledRejection', (e) => console.log('Unhandled promise error:', e && e.message));

// Local par chalane ke liye (node server.js). Vercel par iski zaroorat nahi
if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, (err) => {
    if (err) { console.log('Server start nahi hua:', err.message); process.exit(1); }
    console.log('Server Working: http://localhost:' + port);
  });

  // ---------- MULTITHREADING: background thread start karna ----------
  const { Worker } = require('worker_threads');
  console.log('Main thread: server working, ab doosra thread bana raha hoon...');
  const t = new Worker(path.join(__dirname, 'overdue-worker.js'), { workerData: { name: 'Overdue-Thread' } }); // NEW thread
  t.on('online', () => console.log('Main thread: Overdue-Thread start ho gaya (Running)'));
  t.on('error',  (e) => console.log('Main thread: Overdue-Thread error:', e.message));
  t.on('exit',   () => console.log('Main thread: Overdue-Thread khatam (Dead)'));
}

// Vercel ko app yahin se milti hai
module.exports = app;