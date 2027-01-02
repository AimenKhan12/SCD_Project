// =====================================================================
// testcases.js : HostelCare ke SAARE test cases ek hi file mein
//
// Java (JUnit) jaisa style:
//     @Test                         ->  test('naam', ...)
//     assertEquals(expected, actual) ->  assertEqual(actual, expected, 'error message')
//     assertTrue(condition)         ->  assertTrue(condition, 'error message')
//
// Kaam kaise hota hai: website par koi button/form dabta hai (jaise Login) to server.js
// pehle yahan ke test cases chalata hai. Natija VS Code ke terminal mein live dikhta hai
// (PASS / FAIL). Sab PASS to kaam hota hai, koi FAIL to kaam ruk jata hai aur user ko
// wohi error message milta hai.
//
// Naya test add karna ho: kisi section ki list mein ek test(...) add karo.
// Sir kuch badalne ko kahein to sirf isi file mein badlo, server.js ko haath nahi lagana.
// =====================================================================

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('./db');
const V = require('./public/validation.js');      // form ke rules (field-wise)

const CATEGORIES = ['Electrical', 'Plumbing', 'Cleaning', 'Internet'];
const isId = (v) => /^[0-9]{1,9}$/.test(String(v));

// ---------- JUnit jaise helpers ----------
class TestFail extends Error {}

// assertEqual(actual, expected, message): barabar na hon to test FAIL.
// message na do to actual hi error message ban jata hai (validation.js ke rules aise hi kaam karte hain)
function assertEqual(actual, expected, message) {
  if (actual !== expected) throw new TestFail(message || actual);
}
// assertTrue(condition, message): condition sahi na ho to test FAIL
function assertTrue(condition, message) {
  assertEqual(!!condition, true, message);
}
// @Test: test('naam', function, status). Fail par user ko status (default 400) milta hai
function test(name, fn, status) {
  return { name, fn, status };
}

// ---------- Har button / form ke test cases ----------
const CASES = {

  // BUTTON: Create Account (Signup form)
  SIGNUP: { title: 'SIGNUP FORM', pass: 'Account will be created', tests: [
    test('Name is valid',      r => assertEqual(V.checkName(r.body.name), '')),
    test('Username is valid',  r => assertEqual(V.checkUsername(r.body.username), '')),
    test('Room is valid',      r => assertEqual(V.checkRoom(r.body.room), '')),
    test('Phone is valid',     r => assertEqual(V.checkPhone(r.body.phone), '')),
    test('Email is valid',     r => assertEqual(V.checkEmail(r.body.email), '')),
    test('Password is strong', r => assertEqual(V.checkPassword(r.body.password), ''))
  ]},

  // BUTTON: Login (Login form). PRE-CONDITION: pehle ye saare test pass hon, phir login
  LOGIN: { title: 'LOGIN FORM', pass: 'Login successful', tests: [
    test('Email or username format is valid', r => assertEqual(V.checkLoginId(r.body.email, r.body.role), '')),
    test('Password is not empty', r => assertTrue(r.body.password, 'Password is required.')),
    test('Account exists in database', async (r, ctx) => {
      // Email ya username BILKUL waisa hona chahiye (capital, small, space sab)
      const column = r.body.email.includes('@') ? 'email' : 'username';
      const found = await pool.query(`SELECT * FROM users WHERE ${column} = $1`, [r.body.email]);
      ctx.user = found.rows[0];
      assertTrue(ctx.user, `No account found with this ${column === 'email' ? 'email' : 'username'}.`);
    }, 401),
    test('Selected role is correct', (r, ctx) =>
      assertEqual(ctx.user.role, r.body.role, 'Wrong role selected for this account.'), 401),
    test('Password is correct', async (r, ctx) =>
      assertTrue(await bcrypt.compare(r.body.password, ctx.user.password_hash), 'Incorrect password.'), 401)
  ]},

  // BUTTON: Reset Password (Forgot password form)
  FORGOT: { title: 'FORGOT PASSWORD FORM', pass: 'Password reset allowed', tests: [
    test('Email is valid',         r => assertEqual(V.checkEmail(r.body.email), '')),
    test('Phone is valid',         r => assertEqual(V.checkPhone(r.body.phone), '')),
    test('New password is strong', r => assertEqual(V.checkPassword(r.body.password), ''))
  ]},

  // BUTTON: Send Message (Contact form, landing page)
  CONTACT: { title: 'CONTACT FORM', pass: 'Message will be saved', tests: [
    test('Name is valid',                   r => assertEqual(V.checkName(r.body.name), '')),
    test('Room is valid (optional field)',  r => assertEqual(r.body.room ? V.checkRoom(r.body.room) : '', '')),
    test('Email is valid',                  r => assertEqual(V.checkEmail(r.body.email), '')),
    test('Message is valid (10-500 chars)', r => assertEqual(V.checkText(r.body.message, 'Message', 10, 500), ''))
  ]},

  // BUTTON: Add Staff (Admin)
  ADD_STAFF: { title: 'ADD STAFF FORM', pass: 'Staff will be created', tests: [
    test('User is admin',      r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Name is valid',      r => assertEqual(V.checkName(r.body.name), '')),
    test('Username is valid',  r => assertEqual(V.checkUsername(r.body.username), '')),
    test('Email is valid',     r => assertEqual(V.checkEmail(r.body.email), '')),
    test('Password is strong', r => assertEqual(V.checkPassword(r.body.password), '')),
    test('Category is valid',  r => assertTrue(CATEGORIES.includes(r.body.category), 'Wrong category'))
  ]},

  // BUTTON: Delete Staff (Admin)
  DELETE_STAFF: { title: 'DELETE STAFF BUTTON', pass: 'Staff will be deleted', tests: [
    test('User is admin',     r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Staff id is valid', r => assertTrue(isId(r.pathId), 'Invalid staff id'))
  ]},

  // BUTTON: Submit Complaint (Resident)
  COMPLAINT: { title: 'SUBMIT COMPLAINT FORM', pass: 'Complaint will be submitted', tests: [
    test('User is a resident', r => assertEqual(r.user.role, 'resident', 'Only residents can submit complaints'), 403),
    test('Category is chosen', r => assertTrue(CATEGORIES.includes(r.body.category), 'Choose a category')),
    test('Description is valid (10-500 chars)', r => assertEqual(V.checkText(r.body.description, 'Description', 10, 500), ''))
  ]},

  // BUTTON: Stars (Rating, Resident)
  RATE: { title: 'RATING BUTTON', pass: 'Rating will be saved', tests: [
    test('Complaint id is valid', r => assertTrue(isId(r.pathId), 'Invalid complaint id')),
    test('Rating is 1 to 5',      r => assertTrue(parseInt(r.body.rating) >= 1 && parseInt(r.body.rating) <= 5, 'Choose 1 to 5 stars'))
  ]},

  // BUTTON: Delete (Resident apni complaint)
  DELETE_COMPLAINT: { title: 'DELETE COMPLAINT BUTTON', pass: 'Complaint will be deleted', tests: [
    test('User is a resident',    r => assertEqual(r.user.role, 'resident', 'Only residents can delete their complaints'), 403),
    test('Complaint id is valid', r => assertTrue(isId(r.pathId), 'Invalid complaint id'))
  ]},

  // BUTTON: Assign (Admin)
  ASSIGN: { title: 'ASSIGN STAFF BUTTON', pass: 'Staff will be assigned', tests: [
    test('User is admin',             r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Complaint id is valid',     r => assertTrue(isId(r.pathId), 'Invalid complaint id')),
    test('A staff member is chosen',  r => assertTrue(parseInt(r.body.staff_id), 'Choose a staff member'))
  ]},

  // BUTTON: In Progress / Resolved (Staff, Admin)
  STATUS: { title: 'UPDATE STATUS BUTTON', pass: 'Status will be updated', tests: [
    test('User is staff or admin', r => assertTrue(r.user.role !== 'resident', 'Not allowed'), 403),
    test('Complaint id is valid',  r => assertTrue(isId(r.pathId), 'Invalid complaint id')),
    test('Status is valid',        r => assertTrue(['Pending', 'In Progress', 'Resolved'].includes(r.body.status), 'Wrong status'))
  ]},

  // BUTTON: View History (timeline)
  HISTORY: { title: 'COMPLAINT HISTORY BUTTON', pass: 'History will be shown', tests: [
    test('Complaint id is valid', r => assertTrue(isId(r.pathId), 'Invalid complaint id'))
  ]},

  // BUTTON: Post Notice (Admin)
  NOTICE: { title: 'POST NOTICE FORM', pass: 'Notice will be posted', tests: [
    test('User is admin', r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Notice text is valid (3-300 chars)', r => assertEqual(V.checkText((r.body.text || '').trim(), 'Notice', 3, 300), ''))
  ]},

  // BUTTON: Change Password (form)
  CHANGE_PASSWORD: { title: 'CHANGE PASSWORD FORM', pass: 'Password will be changed', tests: [
    test('Both password boxes are filled', r => assertTrue(r.body.old && r.body.next, 'Fill both boxes')),
    test('Confirm box is ticked',          r => assertEqual(r.body.confirm, true, 'Please tick the confirm box.')),
    test('New password is strong',         r => assertEqual(V.checkPassword(r.body.next), '')),
    test('New password is different',      r => assertTrue(r.body.old !== r.body.next, 'New password must be different from the current one.')),
    test('Current password is correct', async r => {
      const u = await pool.query('SELECT password_hash FROM users WHERE id = $1', [r.user.id]);
      if (u.rows[0]) assertTrue(await bcrypt.compare(r.body.old, u.rows[0].password_hash), 'Current password is wrong');
    })
  ]},

  // BUTTON: Get AI help
  AI_SUGGEST: { title: 'AI SUGGESTION BUTTON', pass: 'AI will answer', tests: [
    test('User is a resident', r => assertEqual(r.user.role, 'resident', 'Only residents can use this'), 403),
    test('Description is valid (10-500 chars)', r => assertEqual(V.checkText(r.body.text, 'Description', 10, 500), '')),
    test('Category is chosen', r => assertTrue(CATEGORIES.includes(r.body.category), 'Choose a category'))
  ]},

  // BUTTON: Fixed / Still not fixed (AI suggestion ke baad)
  AI_RESULT: { title: 'AI FIXED / NOT FIXED BUTTON', pass: 'Answer will be saved', tests: [
    test('Answer is Fixed or Not fixed', r => assertTrue(typeof r.body.solved === 'boolean', 'Choose Fixed or Not fixed'))
  ]},

  // BUTTON: Bell icon (mark all as read)
  NOTIF_READ: { title: 'NOTIFICATIONS BUTTON', pass: 'Notifications will be marked read', tests: [
    test('User is logged in', r => assertTrue(r.user && r.user.id, 'Please log in again'), 401)
  ]},
  // BUTTON: Chatbot send (typed question)
  CHAT: { title: 'CHATBOT QUESTION', pass: 'Question will be answered', tests: [
    test('Question is not empty', r => assertTrue(String(r.body.question || '').trim(), 'Please type a question.')),
    test('Question is 2 to 300 characters', r => assertTrue(String(r.body.question).trim().length >= 2 && String(r.body.question).trim().length <= 300, 'Your question must be 2 to 300 characters.'))
  ]},
  // BUTTON: Edit complaint -> Save changes (Resident)
  EDIT_COMPLAINT: { title: 'EDIT COMPLAINT FORM', pass: 'Complaint will be updated', tests: [
    test('User is a resident',    r => assertEqual(r.user.role, 'resident', 'Only residents can edit their complaints'), 403),
    test('Complaint id is valid', r => assertTrue(isId(r.pathId), 'Invalid complaint id')),
    test('Description is valid (10-500 chars)', r => assertEqual(V.checkText(r.body.description, 'Description', 10, 500), ''))
  ]},

  // BUTTON: Edit staff -> Save changes (Admin)
  EDIT_STAFF: { title: 'EDIT STAFF FORM', pass: 'Staff will be updated', tests: [
    test('User is admin',     r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Name is valid',     r => assertEqual(V.checkName(r.body.name), '')),
    test('Username is valid', r => assertEqual(V.checkUsername(r.body.username), '')),
    test('Email is valid',    r => assertEqual(V.checkEmail(r.body.email), '')),
    test('Category is valid', r => assertTrue(CATEGORIES.includes(r.body.category), 'Wrong category'))
  ]},

  // BUTTON: Edit notice -> Save changes (Admin)
  EDIT_NOTICE: { title: 'EDIT NOTICE FORM', pass: 'Notice will be updated', tests: [
    test('User is admin', r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Notice text is valid (3-300 chars)', r => assertEqual(V.checkText(String(r.body.text || '').trim(), 'Notice', 3, 300), ''))
  ]},

  // BUTTON: Delete notice (Admin)
  DELETE_NOTICE: { title: 'DELETE NOTICE BUTTON', pass: 'Notice will be deleted', tests: [
    test('User is admin',      r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Notice id is valid', r => assertTrue(isId(r.pathId), 'Invalid id'))
  ]},

  // BUTTON: Messages menu (Admin)
  VIEW_MESSAGES: { title: 'MESSAGES PAGE', pass: 'Messages will be shown', tests: [
    test('User is admin', r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403)
  ]},

  // BUTTON: Delete message (Admin)
  DELETE_MESSAGE: { title: 'DELETE MESSAGE BUTTON', pass: 'Message will be deleted', tests: [
    test('User is admin',       r => assertEqual(r.user.role, 'admin', 'Only admin can do this'), 403),
    test('Message id is valid', r => assertTrue(isId(r.pathId), 'Invalid id'))
  ]},

  // BUTTON: FAQ question click (socket)
  FAQ: { title: 'FAQ QUESTION CLICK', pass: 'Question sent to Java socket server', tests: [
    test('FAQ number is 1 to 10', r => assertTrue(isId(r.pathId) && Number(r.pathId) >= 1 && Number(r.pathId) <= 10, 'Invalid question'))
  ]}
};

// ---------- Kaun si URL kis test group se judti hai ----------
// [method, url pattern, group, login zaroori hai?]
const ROUTES = [
  ['POST',   /^\/signup$/,                      'SIGNUP',           false],
  ['POST',   /^\/login$/,                       'LOGIN',            false],
  ['POST',   /^\/forgot-password$/,             'FORGOT',           false],
  ['POST',   /^\/contact$/,                     'CONTACT',          false],

  ['GET',    /^\/faq\/([^/]+)$/,                'FAQ',              false],
    ['POST',   /^\/chat$/,                       'CHAT',             false],
  ['POST',   /^\/staff$/,                       'ADD_STAFF',        true],
  ['DELETE', /^\/staff\/([^/]+)$/,              'DELETE_STAFF',     true],
  ['POST',   /^\/complaints$/,                  'COMPLAINT',        true],
  ['POST',   /^\/complaints\/([^/]+)\/rate$/,   'RATE',             true],
  ['DELETE', /^\/complaints\/([^/]+)$/,         'DELETE_COMPLAINT', true],
  ['PUT',  /^\/complaints\/([^/]+)\/assign$/, 'ASSIGN',           true],
  ['PUT',  /^\/complaints\/([^/]+)\/status$/, 'STATUS',           true],
  ['GET',    /^\/complaints\/([^/]+)\/history$/, 'HISTORY',         true],
  ['POST',   /^\/notices$/,                     'NOTICE',           true],
  ['POST',   /^\/password$/,                    'CHANGE_PASSWORD',  true],
  ['POST',   /^\/ai-suggest$/,                  'AI_SUGGEST',       true],
  ['POST',   /^\/ai-result$/,                   'AI_RESULT',        true],
  ['POST',   /^\/notifications\/read$/,         'NOTIF_READ',       true],
  ['PUT',    /^\/complaints\/([^/]+)$/,         'EDIT_COMPLAINT',   true],
  ['PUT',    /^\/staff\/([^/]+)$/,              'EDIT_STAFF',       true],
  ['PUT',    /^\/notices\/([^/]+)$/,            'EDIT_NOTICE',      true],
  ['DELETE', /^\/notices\/([^/]+)$/,            'DELETE_NOTICE',    true],
  ['GET',    /^\/contact$/,                     'VIEW_MESSAGES',    true],
  ['DELETE', /^\/contact\/([^/]+)$/,            'DELETE_MESSAGE',   true]
];

// ---------- Terminal mein live dikhane wala hissa (isay badalne ki zaroorat nahi) ----------
const QUIET = !!process.env.NODE_TEST_CONTEXT;   // npm test chalte waqt terminal saaf rakhta hai
const G = '\x1b[32m', R = '\x1b[31m', C = '\x1b[36m', X = '\x1b[0m';
const say = (m) => { if (!QUIET) console.log(m); };

// ---------- Browser ki validation ka report (form galat bharne par bhi terminal mein test dikhte hain) ----------
// Browser galat form server tak nahi bhejta, isliye validation.js ka validate() har field ka natija yahan bhejta hai
const FIELD_TESTS = {
  em: 'Email is valid', pw: 'Password is not empty',                                              // Login
  sn: 'Name is valid', sr: 'Room is valid', sph: 'Phone is valid', se: 'Email is valid', sp: 'Password is strong',   // Signup
  fe: 'Email is valid', fp: 'Phone is valid', fn: 'New password is strong', fc: 'Confirm password matches',          // Forgot
  'c-name': 'Name is valid', 'c-room': 'Room is valid (optional field)', 'c-email': 'Email is valid', 'c-msg': 'Message is valid (10-500 chars)', // Contact
  an: 'Name is valid', ae: 'Email is valid', ap: 'Password is strong',                            // Add staff
  nn: 'Notice text is valid (3-300 chars)', nd: 'Description is valid (10-500 chars)',            // Notice, Complaint/AI
  op: 'Current password is filled', np2: 'New password is strong and different', np3: 'Confirm password matches', cf: 'Confirm box is ticked' // Change password
};
const FORM_TITLES = {   // form ka pehla field -> form ka naam
  em: 'LOGIN FORM', sn: 'SIGNUP FORM', fe: 'FORGOT PASSWORD FORM', 'c-name': 'CONTACT FORM', an: 'ADD STAFF FORM',
  nn: 'POST NOTICE FORM', nd: 'COMPLAINT DESCRIPTION', op: 'CHANGE PASSWORD FORM'
};
const clean = (v) => String(v).replace(/[^\x20-\x7E]/g, ' ').slice(0, 120);   // terminal ke liye safe text

function report(req, res) {
  const rules = Array.isArray(req.body && req.body.rules) ? req.body.rules.slice(0, 10) : [];
  if (rules.length) {
    say(`\n${C}===== ${FORM_TITLES[rules[0][0]] || 'FORM'} : TEST CASES (browser check) =====${X}`);
    rules.forEach(([id, msg], i) => {
      const name = FIELD_TESTS[id] || clean(id) + ' is valid';
      say(msg ? `  Test ${i + 1}: ${name} ... ${R}FAIL${X}  (${clean(msg)})`
              : `  Test ${i + 1}: ${name} ... ${G}PASS${X}`);
    });
    say(`${R}RESULT: TEST FAILED -> action blocked${X}`);
  }
  res.json({ ok: true });
}

// server.js: app.use('/api', T.middleware): har /api request se pehle yeh chalta hai
async function middleware(req, res, next) {
  if (req.method === 'POST' && req.path === '/test-report') return report(req, res);   // browser ka report
  const route = ROUTES.find(r => r[0] === req.method && r[1].test(req.path));
  if (!route) return next();                     // jis button ke test nahi, wo waise hi chalta hai
  const [, pattern, key, needsLogin] = route;

  // Login wale kaam: token dekho. Token nahi to test nahi chalte, server.js khud "log in again" kehta hai
  try {
    req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET);
  } catch (e) {
    req.user = null;
    if (needsLogin) return next();
  }
  req.body = req.body || {};
  req.pathId = (req.path.match(pattern) || [])[1];

  const set = CASES[key], ctx = {};
  say(`\n${C}===== ${set.title} : TEST CASES =====${X}`);
  for (let i = 0; i < set.tests.length; i++) {
    const t = set.tests[i];
    try {
      await t.fn(req, ctx);
      say(`  Test ${i + 1}: ${t.name} ... ${G}PASS${X}`);
    } catch (e) {
      if (e instanceof TestFail) {
        say(`  Test ${i + 1}: ${t.name} ... ${R}FAIL${X}  (${e.message})`);
        say(`${R}RESULT: TEST FAILED -> action blocked${X}`);
        return res.status(t.status || 400).json({ error: e.message });
      }
      say(`${R}RESULT: test error: ${e.message}${X}`);
      return res.status(500).json({ error: 'Server error' });
    }
  }
  say(`${G}RESULT: ALL TESTS PASSED -> ${set.pass}${X}`);
  if (key === 'LOGIN') req.verifiedUser = ctx.user;   // server.js dobara password check na kare
  next();
}

module.exports = { middleware, CASES };