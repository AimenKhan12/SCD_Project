// =====================================================================
// tests/project.test.js : HostelCare ke SAARE unit tests ek hi file mein
// Chalane ka tareeqa (project folder mein):  npm test
//
// Java ka @Test  ->  it('...')      |  assertEquals(a, b)  ->  assert.strictEqual(a, b)
// Real database (Neon) use hota hai. Test apna data "Zzunittest" naam se banata hai
// aur shuru/aakhir mein khud delete kar deta hai, aapka asli data safe rehta hai.
//
// BUTTON / FORM  ->  TEST SECTION (is file mein Ctrl+F karke dhoondho)
//   Signup form ................ SECTION 2      Login form .................. SECTION 3
//   Forgot password form ....... SECTION 4      Contact form (landing) ...... SECTION 5
//   Admin: Add Staff button .... SECTION 6      Admin: Delete Staff button .. SECTION 15
//   Submit Complaint button .... SECTION 7      Complaint timeline .......... SECTION 8
//   Admin: Assign staff ........ SECTION 9      Update Status (staff/admin).. SECTION 10
//   Rating (stars) button ...... SECTION 11     Delete Complaint button ..... SECTION 12
//   Notice board (admin post) .. SECTION 13     Notifications (bell) ........ SECTION 14
//   Change Password form ....... SECTION 16     AI suggestion buttons ....... SECTION 17
//   FAQ (socket) ............... SECTION 18     Form rules (validation.js) .. SECTION 1
//   Edit complaint ............. SECTION 20     Edit staff .................. SECTION 21
//   Edit / Delete notice ....... SECTION 22     Messages (view, delete) ..... SECTION 23
//   Chatbot send ............... SECTION 24     Front-end buttons ........... SECTION 25
// =====================================================================

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const app = require('../server.js');            // aapka asli server
const { pool } = require('../db.js');           // asli Neon database
const V = require('../public/validation.js');   // form ke rules

// ---------- Common helpers (sab tests yehi use karte hain) ----------
let server, BASE;
// call('POST', '/api/login', {..data..}, token)  ->  { status, data }
async function call(method, url, body, token) {
  const r = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

// Test ka apna data (sab "Zzunittest" se shuru hota hai)
const RES   = { name: 'Zzunittest Resident', username: 'zzres123', room: 'Block T, Room 99', phone: '0300 1234567', email: 'zzunittest.resident@gmail.com', password: 'Test@1234' };
const STAFF = { name: 'Zzunittest Staff', username: 'zzstaff123', email: 'zzunittest.staff@gmail.com', password: 'Staff@1234', category: 'Internet' };
const CONTACT_EMAIL = 'zzunittest.contact@gmail.com';
const NEWPASS = 'New@12345', FINALPASS = 'Final@12345';

let adminToken, resToken, staffToken, staffId, c1, c2;   // c1, c2 = test complaints ki id

// Test ka sara data delete (shuru mein aur aakhir mein chalta hai)
async function cleanup() {
  const u = await pool.query('SELECT id FROM users WHERE email = ANY($1)', [[RES.email, STAFF.email]]);
  const ids = u.rows.map(r => r.id);
  if (ids.length) {
    const c = await pool.query('SELECT id FROM complaints WHERE resident_id = ANY($1)', [ids]);
    for (const row of c.rows) await pool.query('DELETE FROM notifications WHERE text LIKE $1', ['%complaint #' + row.id + ' %']);
    await pool.query('DELETE FROM users WHERE id = ANY($1)', [ids]);   // complaints, history, ai_log, notifications saath delete
  }
  await pool.query("DELETE FROM notifications WHERE text LIKE '%Zzunittest%'");
  await pool.query("DELETE FROM notices WHERE text LIKE 'Zzunittest%'");
  await pool.query('DELETE FROM contacts WHERE email = $1', [CONTACT_EMAIL]);
  await pool.query("DELETE FROM chat_log WHERE question LIKE '%Zzunittest%'").catch(() => {});   // table abhi na bani ho to bhi chale
}

before(async () => {
  await cleanup();
  await new Promise(ok => { server = app.listen(0, ok); });
  BASE = 'http://localhost:' + server.address().port;
  // PRE-CONDITION: database mein koi ek admin pehle se hona chahiye (jo aapne create-user.js se banaya)
  const a = await pool.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  assert.ok(a.rows[0], 'Database mein koi admin nahi mila (node create-user.js admin ... chalayein)');
  adminToken = jwt.sign({ id: a.rows[0].id, role: 'admin' }, process.env.JWT_SECRET);
});

after(async () => {
  await cleanup();
  server.close();
  await pool.end();
});

// =====================================================================
// SECTION 1: FORM RULES (validation.js) : har field ka rule. '' matlab sahi, warna error message
// =====================================================================
describe('SECTION 1: Form field rules', () => {
  // FIELD: Name (signup, contact, add staff)
  it('Name: sahi naam pass', () => assert.strictEqual(V.checkName('Ayesha Khan'), ''));
  it('Name: khali naam fail', () => assert.strictEqual(V.checkName(''), 'Name is required.'));
  it('Name: 1 letter fail', () => assert.strictEqual(V.checkName('A'), 'Name must be at least 2 letters.'));
  it('Name: number wala fail', () => assert.strictEqual(V.checkName('Ali123'), 'Name can only have letters and spaces.'));

  // FIELD: Username (signup, add staff)
  it('Username: letters + numbers pass', () => assert.strictEqual(V.checkUsername('ali123'), ''));
  it('Username: khali fail', () => assert.strictEqual(V.checkUsername(''), 'Username is required.'));
  it('Username: sirf letters fail', () => assert.strictEqual(V.checkUsername('alikhan'), 'Username must have both letters and numbers, like ali123.'));
  it('Username: sirf numbers fail', () => assert.strictEqual(V.checkUsername('12345'), 'Username must have both letters and numbers, like ali123.'));
  it('Username: symbol wala fail', () => assert.strictEqual(V.checkUsername('ali@123'), 'Username must be 3-20 letters and numbers only (no spaces or symbols).'));

  // FIELD: Email (login, signup, forgot, contact, add staff)
  it('Email: sahi email pass', () => assert.strictEqual(V.checkEmail('ali@gmail.com'), ''));
  it('Email: khali fail', () => assert.strictEqual(V.checkEmail(''), 'Email is required.'));
  it('Email: @ ke baghair fail', () => assert.strictEqual(V.checkEmail('ali.gmail.com'), 'Email must contain @.'));
  it('Email: .comm fail', () => assert.strictEqual(V.checkEmail('ali@gmail.comm'), 'Enter a valid email domain like @gmail.com (not .comm).'));
  it('Email: domain mein capital fail', () => assert.strictEqual(V.checkEmail('ali@Gmail.com'), 'Domain must be in lowercase (e.g., gmail.com, not Gmail.com).'));

  // FIELD: Password (signup, forgot, change password, add staff)
  it('Password: sahi password pass', () => assert.strictEqual(V.checkPassword('Test@1234'), ''));
  it('Password: khali fail', () => assert.strictEqual(V.checkPassword(''), 'Password is required.'));
  it('Password: 8 se chhota fail', () => assert.strictEqual(V.checkPassword('A@1'), 'Password must be at least 8 characters.'));
  it('Password: number ke baghair fail', () => assert.strictEqual(V.checkPassword('Abcdefg@'), 'Password must have at least 1 number.'));
  it('Password: special char ke baghair fail', () => assert.strictEqual(V.checkPassword('Abcdefg1'), 'Password must have at least 1 special character, like @ or !.'));

  // FIELD: Room (signup, contact)
  it('Room: sahi room pass', () => assert.strictEqual(V.checkRoom('Block B, Room 12'), ''));
  it('Room: khali fail', () => assert.strictEqual(V.checkRoom(''), 'Room is required.'));
  it('Room: number ke baghair fail', () => assert.strictEqual(V.checkRoom('Block B'), 'Room must have a number, like Block B, Room 12.'));

  // FIELD: Phone (signup, forgot password)
  it('Phone: 11 digits pass', () => assert.strictEqual(V.checkPhone('03001234567'), ''));
  it('Phone: space/dash chalta hai', () => assert.strictEqual(V.checkPhone('0300-123 4567'), ''));
  it('Phone: khali fail', () => assert.strictEqual(V.checkPhone(''), 'Phone number is required.'));
  it('Phone: 10 digits fail', () => assert.strictEqual(V.checkPhone('0300123456'), 'Phone number must be 11 digits, like 03001234567.'));

  // FIELD: Long text (complaint description, contact message, notice)
  it('Text: sahi text pass', () => assert.strictEqual(V.checkText('Tap is leaking', 'Description', 10, 500), ''));
  it('Text: khali fail', () => assert.strictEqual(V.checkText('', 'Description', 10, 500), 'Description is required.'));
  it('Text: chhota fail', () => assert.strictEqual(V.checkText('Help', 'Description', 10, 500), 'Description must be at least 10 characters.'));
  it('Text: sirf numbers fail', () => assert.strictEqual(V.checkText('1234567890', 'Description', 10, 500), 'Description must contain letters (not just numbers or symbols).'));
  it('Text: 500 se lamba fail', () => assert.strictEqual(V.checkText('a'.repeat(501), 'Description', 10, 500), 'Description must be at most 500 characters.'));

  // FIELD: Confirm password (change password)
  it('Confirm: same pass', () => assert.strictEqual(V.checkSame('Abc@1234', 'Abc@1234'), ''));
  it('Confirm: different fail', () => assert.strictEqual(V.checkSame('Abc@1234', 'Xyz@1234'), 'Passwords do not match.'));
});

// =====================================================================
// SECTION 2: SIGNUP FORM (button: Create Account)
// =====================================================================
describe('SECTION 2: Signup form', () => {
  // PRE: ye email database mein pehle se nahi hai | POST: account ban gaya, token mila
  it('Signup: galat data (khali naam) -> 400', async () => {
    const r = await call('POST', '/api/signup', { ...RES, name: '' });
    assert.strictEqual(r.status, 400);
  });
  it('Signup: kamzor password -> 400', async () => {
    const r = await call('POST', '/api/signup', { ...RES, password: 'abc' });
    assert.strictEqual(r.status, 400);
  });
  it('Signup: galat phone -> 400', async () => {
    const r = await call('POST', '/api/signup', { ...RES, phone: '123' });
    assert.strictEqual(r.status, 400);
  });
  it('Signup: sahi data -> account ban jata hai + token', async () => {
    const r = await call('POST', '/api/signup', RES);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.user.role, 'resident');
    assert.ok(r.data.token);
    resToken = r.data.token;
  });
  it('Signup: wahi email dobara -> "already registered"', async () => {
    const r = await call('POST', '/api/signup', RES);
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.data.error, 'This email is already registered');
  });
});

// =====================================================================
// SECTION 3: LOGIN FORM (button: Login)
// =====================================================================
describe('SECTION 3: Login form', () => {
  // PRE: resident account maujood hai (Section 2) | POST: sahi login par token + website access
  it('Login: sahi email+password -> login ho jata hai', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: RES.password, role: 'resident' });
    assert.strictEqual(r.status, 200);
    assert.ok(r.data.token);
  });
  it('Login: token se website access (complaints list) khulti hai', async () => {
    const r = await call('GET', '/api/complaints', null, resToken);
    assert.strictEqual(r.status, 200);
  });
  it('Login: token ke baghair access nahi milta -> 401', async () => {
    const r = await call('GET', '/api/complaints');
    assert.strictEqual(r.status, 401);
  });
  it('Login: galat password -> 401', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: 'Wrong@1234', role: 'resident' });
    assert.strictEqual(r.status, 401);
    assert.strictEqual(r.data.error, 'Incorrect password.');
  });
  it('Login: aisi email jo maujood nahi -> 401', async () => {
    const r = await call('POST', '/api/login', { email: 'zzunittest.nobody@gmail.com', password: 'Test@1234', role: 'resident' });
    assert.strictEqual(r.status, 401);
  });
  it('Login: galat role select -> 401', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: RES.password, role: 'admin' });
    assert.strictEqual(r.status, 401);
  });
  it('Login: username se bhi login ho', async () => {
    const r = await call('POST', '/api/login', { email: RES.username, password: RES.password, role: 'resident' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.user.username, RES.username);
  });
  it('Login: username capital/small ya space alag ho -> 401', async () => {
    for (const email of [RES.username.toUpperCase(), ' ' + RES.username, RES.username + ' ']) {
      const r = await call('POST', '/api/login', { email, password: RES.password, role: 'resident' });
      assert.strictEqual(r.status, 401);
    }
  });
  it('Login: email capital/small ya space alag ho -> 401', async () => {
    for (const email of [RES.email.toUpperCase().replace('@GMAIL.COM', '@gmail.com'), ' ' + RES.email]) {
      const r = await call('POST', '/api/login', { email, password: RES.password, role: 'resident' });
      assert.strictEqual(r.status, 401);
    }
  });
  it('Signup: wahi email capital mein dobara -> "already registered"', async () => {
    const r = await call('POST', '/api/signup', { ...RES, username: 'zzother123', email: 'ZZ' + RES.email.slice(2) });
    assert.strictEqual(r.data.error, 'This email is already registered');
  });
  it('Login: ghalat username -> 401', async () => {
    const r = await call('POST', '/api/login', { email: 'zznobody999', password: 'Test@1234', role: 'resident' });
    assert.strictEqual(r.data.error, 'No account found with this username.');
  });
  it('Login: admin sirf email se -> 400', async () => {
    const r = await call('POST', '/api/login', { email: RES.username, password: RES.password, role: 'admin' });
    assert.strictEqual(r.status, 400);
  });
  it('Login: galat email format -> 400', async () => {
    const r = await call('POST', '/api/login', { email: 'abc', password: 'x', role: 'resident' });
    assert.strictEqual(r.status, 400);
  });
  it('Login: khali password -> 400', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: '', role: 'resident' });
    assert.strictEqual(r.status, 400);
  });
  it('Ping (login page khulte hi DB jagana) -> ok', async () => {
    const r = await call('GET', '/api/ping');
    assert.strictEqual(r.data.ok, true);
  });
});

// =====================================================================
// SECTION 4: FORGOT PASSWORD FORM (button: Reset Password)
// =====================================================================
describe('SECTION 4: Forgot password form', () => {
  // PRE: resident ki email + phone sahi hon | POST: naya password chalta hai, purana nahi
  it('Forgot: galat phone -> 400', async () => {
    const r = await call('POST', '/api/forgot-password', { email: RES.email, phone: '03009999999', password: NEWPASS });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.data.error, 'Email and phone number do not match.');
  });
  it('Forgot: kamzor naya password -> 400', async () => {
    const r = await call('POST', '/api/forgot-password', { email: RES.email, phone: RES.phone, password: 'abc' });
    assert.strictEqual(r.status, 400);
  });
  it('Forgot: purane jaisa password -> 400', async () => {
    const r = await call('POST', '/api/forgot-password', { email: RES.email, phone: RES.phone, password: RES.password });
    assert.strictEqual(r.status, 400);
  });
  it('Forgot: sahi email+phone -> password reset', async () => {
    const r = await call('POST', '/api/forgot-password', { email: RES.email, phone: RES.phone, password: NEWPASS });
    assert.strictEqual(r.status, 200);
  });
  it('Forgot: naye password se login ho jata hai', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: NEWPASS, role: 'resident' });
    assert.strictEqual(r.status, 200);
  });
  it('Forgot: purane password se login nahi hota', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: RES.password, role: 'resident' });
    assert.strictEqual(r.status, 401);
  });
});

// =====================================================================
// SECTION 5: CONTACT FORM (landing page, button: Send Message)
// =====================================================================
describe('SECTION 5: Contact form', () => {
  const good = { name: 'Zzunittest Contact', room: 'Block T, Room 5', email: CONTACT_EMAIL, message: 'Hello, this is a unit test message.' };
  it('Contact: sahi form -> message save', async () => {
    const r = await call('POST', '/api/contact', good);
    assert.strictEqual(r.status, 200);
  });
  it('Contact: room ke baghair bhi chalta hai (optional)', async () => {
    const r = await call('POST', '/api/contact', { ...good, room: '' });
    assert.strictEqual(r.status, 200);
  });
  it('Contact: khali naam -> 400', async () => {
    const r = await call('POST', '/api/contact', { ...good, name: '' });
    assert.strictEqual(r.status, 400);
  });
  it('Contact: galat email -> 400', async () => {
    const r = await call('POST', '/api/contact', { ...good, email: 'abc' });
    assert.strictEqual(r.status, 400);
  });
  it('Contact: chhota message -> 400', async () => {
    const r = await call('POST', '/api/contact', { ...good, message: 'Hi' });
    assert.strictEqual(r.status, 400);
  });
  it('Contact: galat room -> 400', async () => {
    const r = await call('POST', '/api/contact', { ...good, room: 'Block' });
    assert.strictEqual(r.status, 400);
  });
});

// =====================================================================
// SECTION 6: ADMIN - ADD STAFF (button: Add Staff)
// =====================================================================
describe('SECTION 6: Admin add staff', () => {
  // PRE: admin login hai | POST: staff list mein naya staff aur wo login kar sakta hai
  it('Add staff: resident ko ijazat nahi -> 403', async () => {
    const r = await call('POST', '/api/staff', STAFF, resToken);
    assert.strictEqual(r.status, 403);
  });
  it('Add staff: token ke baghair -> 401', async () => {
    const r = await call('POST', '/api/staff', STAFF);
    assert.strictEqual(r.status, 401);
  });
  it('Add staff: galat category -> 400', async () => {
    const r = await call('POST', '/api/staff', { ...STAFF, category: 'Cooking' }, adminToken);
    assert.strictEqual(r.status, 400);
  });
  it('Add staff: kamzor password -> 400', async () => {
    const r = await call('POST', '/api/staff', { ...STAFF, password: 'abc' }, adminToken);
    assert.strictEqual(r.status, 400);
  });
  it('Add staff: admin sahi data deta hai -> staff ban jata hai', async () => {
    const r = await call('POST', '/api/staff', STAFF, adminToken);
    assert.strictEqual(r.status, 200);
  });
  it('Add staff: wahi email dobara -> 400', async () => {
    const r = await call('POST', '/api/staff', STAFF, adminToken);
    assert.strictEqual(r.status, 400);
  });
  it('Staff list: admin ko nayi staff nazar aati hai', async () => {
    const r = await call('GET', '/api/staff', null, adminToken);
    const mine = r.data.find(s => s.email === STAFF.email);
    assert.ok(mine);
    staffId = mine.id;
  });
  it('Staff list: resident ko nahi dikhti -> 403', async () => {
    const r = await call('GET', '/api/staff', null, resToken);
    assert.strictEqual(r.status, 403);
  });
  it('Staff login: nayi staff login kar sakti hai', async () => {
    const byName = await call('POST', '/api/login', { email: STAFF.username, password: STAFF.password, role: 'staff' });
    assert.strictEqual(byName.status, 200);   // staff username se bhi login kare
    const r = await call('POST', '/api/login', { email: STAFF.email, password: STAFF.password, role: 'staff' });
    assert.strictEqual(r.status, 200);
    staffToken = r.data.token;
  });
});

// =====================================================================
// SECTION 7: SUBMIT COMPLAINT (resident, button: Submit Complaint)
// =====================================================================
describe('SECTION 7: Submit complaint', () => {
  // PRE: resident login hai | POST: complaint list mein Pending status ke saath nazar aati hai
  const good = { category: 'Internet', priority: 'Normal', visit_time: 'Anytime', description: 'Zzunittest wifi is not working in my room' };
  it('Complaint: khali description -> 400', async () => {
    const r = await call('POST', '/api/complaints', { ...good, description: '' }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Complaint: chhoti description -> 400', async () => {
    const r = await call('POST', '/api/complaints', { ...good, description: 'bad' }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Complaint: galat category -> 400', async () => {
    const r = await call('POST', '/api/complaints', { ...good, category: 'Cooking' }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Complaint: staff submit nahi kar sakta -> 403', async () => {
    const r = await call('POST', '/api/complaints', good, staffToken);
    assert.strictEqual(r.status, 403);
  });
  it('Complaint: token ke baghair -> 401', async () => {
    const r = await call('POST', '/api/complaints', good);
    assert.strictEqual(r.status, 401);
  });
  it('Complaint: sahi form -> complaint ban jati hai', async () => {
    const r = await call('POST', '/api/complaints', good, resToken);
    assert.strictEqual(r.status, 200);
    c1 = r.data.id;
    assert.ok(c1);
  });
  it('Complaint: resident ki list mein Pending dikhti hai', async () => {
    const r = await call('GET', '/api/complaints', null, resToken);
    const mine = r.data.find(c => c.id === c1);
    assert.strictEqual(mine.status, 'Pending');
  });
  it('Complaint: admin ko sab complaints nazar aati hain', async () => {
    const r = await call('GET', '/api/complaints', null, adminToken);
    assert.ok(r.data.find(c => c.id === c1));
  });
});

// =====================================================================
// SECTION 8: COMPLAINT TIMELINE (button: View History)
// =====================================================================
describe('SECTION 8: Complaint history', () => {
  it('History: resident apni complaint ki history dekh sakta hai', async () => {
    const r = await call('GET', `/api/complaints/${c1}/history`, null, resToken);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data[0].status, 'Submitted');
  });
  it('History: jo complaint maujood nahi -> 404', async () => {
    const r = await call('GET', '/api/complaints/999999999/history', null, resToken);
    assert.strictEqual(r.status, 404);
  });
    it('History: auto-assign hui complaint ki history staff ko dikhti hai -> 200', async () => {
    const r = await call('GET', `/api/complaints/${c1}/history`, null, staffToken);
    assert.strictEqual(r.status, 200);
  });
  it('History: kisi aur resident ko dusre ki complaint nahi dikhti -> 403', async () => {
    const otherResident = jwt.sign({ id: 999999998, role: 'resident' }, process.env.JWT_SECRET);
    const r = await call('GET', `/api/complaints/${c1}/history`, null, otherResident);
    assert.strictEqual(r.status, 403);
  });
});


// =====================================================================
// SECTION 9: ADMIN - ASSIGN STAFF (button: Assign)
// =====================================================================
describe('SECTION 9: Assign staff', () => {
  // PRE: complaint aur staff dono maujood hain | POST: complaint us staff ki list mein aati hai
  it('Assign: resident ko ijazat nahi -> 403', async () => {
    const r = await call('PUT', `/api/complaints/${c1}/assign`, { staff_id: staffId }, resToken);
    assert.strictEqual(r.status, 403);
  });
  it('Assign: staff chuna hi nahi -> 400', async () => {
    const r = await call('PUT', `/api/complaints/${c1}/assign`, {}, adminToken);
    assert.strictEqual(r.status, 400);
  });
  it('Assign: jo complaint maujood nahi -> 404', async () => {
    const r = await call('PUT', '/api/complaints/999999999/assign', { staff_id: staffId }, adminToken);
    assert.strictEqual(r.status, 404);
  });
  it('Assign: admin staff ko assign karta hai -> staff ki list mein aati hai', async () => {
    const r = await call('PUT', `/api/complaints/${c1}/assign`, { staff_id: staffId }, adminToken);
    assert.strictEqual(r.status, 200);
    const list = await call('GET', '/api/complaints', null, staffToken);
    assert.ok(list.data.find(c => c.id === c1));
  });
});

// =====================================================================
// SECTION 10: UPDATE STATUS (staff / admin buttons: In Progress, Resolved)
// =====================================================================
describe('SECTION 10: Update status', () => {
  // PRE: complaint staff ko assign hai | POST: GET karne par naya status nazar aata hai
  const statusOf = async () => (await call('GET', '/api/complaints', null, resToken)).data.find(c => c.id === c1).status;

  it('Status: resident nahi badal sakta -> 403', async () => {
    const r = await call('PUT', `/api/complaints/${c1}/status`, { status: 'Resolved' }, resToken);
    assert.strictEqual(r.status, 403);
  });
  it('Status: galat status -> 400', async () => {
    const r = await call('PUT', `/api/complaints/${c1}/status`, { status: 'Done' }, staffToken);
    assert.strictEqual(r.status, 400);
  });
  it('Status: staff "In Progress" karta hai', async () => {
    await call('PUT', `/api/complaints/${c1}/status`, { status: 'In Progress' }, staffToken);
    assert.strictEqual(await statusOf(), 'In Progress');
  });
  it('Status: admin "Pending" karta hai', async () => {
    await call('PUT', `/api/complaints/${c1}/status`, { status: 'Pending' }, adminToken);
    assert.strictEqual(await statusOf(), 'Pending');
  });
  it('Status: staff "Resolved" karta hai', async () => {
    await call('PUT', `/api/complaints/${c1}/status`, { status: 'Resolved' }, staffToken);
    assert.strictEqual(await statusOf(), 'Resolved');
  });
});

// =====================================================================
// SECTION 11: RATING (resident, stars button)
// =====================================================================
describe('SECTION 11: Rating', () => {
  // PRE: complaint Resolved hai | POST: rating save hoti hai, dobara badli nahi ja sakti
  const ratingOf = async () => (await call('GET', '/api/complaints', null, resToken)).data.find(c => c.id === c1).rating;

  it('Rating: 0 star -> 400', async () => {
    const r = await call('POST', `/api/complaints/${c1}/rate`, { rating: 0 }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Rating: 6 star -> 400', async () => {
    const r = await call('POST', `/api/complaints/${c1}/rate`, { rating: 6 }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Rating: 5 star save hoti hai', async () => {
    await call('POST', `/api/complaints/${c1}/rate`, { rating: 5 }, resToken);
    assert.strictEqual(await ratingOf(), 5);
  });
  it('Rating: dobara rate karne se badalti nahi', async () => {
    await call('POST', `/api/complaints/${c1}/rate`, { rating: 1 }, resToken);
    assert.strictEqual(await ratingOf(), 5);
  });
});

// =====================================================================
// SECTION 12: DELETE COMPLAINT (resident, button: Delete)
// =====================================================================
describe('SECTION 12: Delete complaint', () => {
  // PRE: complaint Pending ho | POST: complaint list se gayab
  it('Delete: staff nahi kar sakta -> 403', async () => {
    const r = await call('DELETE', `/api/complaints/${c1}`, null, staffToken);
    assert.strictEqual(r.status, 403);
  });
  it('Delete: Resolved complaint delete nahi hoti -> 400', async () => {
    const r = await call('DELETE', `/api/complaints/${c1}`, null, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Delete: Pending complaint delete ho jati hai', async () => {
    const n = await call('POST', '/api/complaints', { category: 'Internet', description: 'Zzunittest second complaint for delete' }, resToken);
    c2 = n.data.id;
    const r = await call('DELETE', `/api/complaints/${c2}`, null, resToken);
    assert.strictEqual(r.status, 200);
    const list = await call('GET', '/api/complaints', null, resToken);
    assert.strictEqual(list.data.find(c => c.id === c2), undefined);
  });
});

// =====================================================================
// SECTION 13: NOTICE BOARD (admin button: Post Notice)
// =====================================================================
describe('SECTION 13: Notices', () => {
  it('Notice: resident post nahi kar sakta -> 403', async () => {
    const r = await call('POST', '/api/notices', { text: 'Zzunittest notice' }, resToken);
    assert.strictEqual(r.status, 403);
  });
  it('Notice: bohat chhota text -> 400', async () => {
    const r = await call('POST', '/api/notices', { text: 'ab' }, adminToken);
    assert.strictEqual(r.status, 400);
  });
  it('Notice: admin post karta hai', async () => {
    const r = await call('POST', '/api/notices', { text: 'Zzunittest notice: water off at 5 pm' }, adminToken);
    assert.strictEqual(r.status, 200);
  });
  it('Notice: resident ko notice board par nazar aata hai', async () => {
    const r = await call('GET', '/api/notices', null, resToken);
    assert.ok(r.data.find(n => n.text.startsWith('Zzunittest notice')));
  });
});

// =====================================================================
// SECTION 14: NOTIFICATIONS (bell icon)
// =====================================================================
describe('SECTION 14: Notifications', () => {
  it('Bell: resident ko notifications milti hain (unread > 0)', async () => {
    const r = await call('GET', '/api/notifications', null, resToken);
    assert.strictEqual(r.status, 200);
    assert.ok(r.data.unread > 0);
  });
  it('Bell: "mark as read" ke baad unread 0', async () => {
    await call('POST', '/api/notifications/read', null, resToken);
    const r = await call('GET', '/api/notifications', null, resToken);
    assert.strictEqual(r.data.unread, 0);
  });
  it('Bell: token ke baghair -> 401', async () => {
    const r = await call('GET', '/api/notifications');
    assert.strictEqual(r.status, 401);
  });
});

// =====================================================================
// SECTION 15: ADMIN - DELETE STAFF (button: Delete)
// =====================================================================
describe('SECTION 15: Delete staff', () => {
  it('Delete staff: resident nahi kar sakta -> 403', async () => {
    const r = await call('DELETE', `/api/staff/${staffId}`, null, resToken);
    assert.strictEqual(r.status, 403);
  });
  it('Delete staff: admin delete karta hai -> list se gayab', async () => {
    const r = await call('DELETE', `/api/staff/${staffId}`, null, adminToken);
    assert.strictEqual(r.status, 200);
    const list = await call('GET', '/api/staff', null, adminToken);
    assert.strictEqual(list.data.find(s => s.email === STAFF.email), undefined);
  });
});

// =====================================================================
// SECTION 16: CHANGE PASSWORD FORM (button: Change Password)
// =====================================================================
describe('SECTION 16: Change password form', () => {
  // PRE: resident login hai (password NEWPASS) | POST: naya password chalta hai, purana nahi
  it('Change password: khali box -> 400', async () => {
    const r = await call('POST', '/api/password', { old: '', next: '', confirm: true }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Change password: confirm box tick nahi -> 400', async () => {
    const r = await call('POST', '/api/password', { old: NEWPASS, next: FINALPASS, confirm: false }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Change password: kamzor naya password -> 400', async () => {
    const r = await call('POST', '/api/password', { old: NEWPASS, next: 'abc', confirm: true }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Change password: naya password purane jaisa -> 400', async () => {
    const r = await call('POST', '/api/password', { old: NEWPASS, next: NEWPASS, confirm: true }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Change password: current password galat -> 400', async () => {
    const r = await call('POST', '/api/password', { old: 'Wrong@1234', next: FINALPASS, confirm: true }, resToken);
    assert.strictEqual(r.data.error, 'Current password is wrong');
  });
  it('Change password: sab sahi -> password badal jata hai', async () => {
    const r = await call('POST', '/api/password', { old: NEWPASS, next: FINALPASS, confirm: true }, resToken);
    assert.strictEqual(r.status, 200);
  });
  it('Change password: naye password se login ho jata hai', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: FINALPASS, role: 'resident' });
    assert.strictEqual(r.status, 200);
  });
  it('Change password: purane password se login nahi hota', async () => {
    const r = await call('POST', '/api/login', { email: RES.email, password: NEWPASS, role: 'resident' });
    assert.strictEqual(r.status, 401);
  });
});

// =====================================================================
// SECTION 17: AI SUGGESTION BUTTONS (Get AI help, Fixed / Still not fixed)
// =====================================================================
describe('SECTION 17: AI suggestion', () => {
  it('AI: chhota text -> 400', async () => {
    const r = await call('POST', '/api/ai-suggest', { category: 'Internet', text: 'bad' }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('AI: galat category -> 400', async () => {
    const r = await call('POST', '/api/ai-suggest', { category: 'Cooking', text: 'wifi is not working' }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('AI: admin use nahi kar sakta -> 403', async () => {
    const r = await call('POST', '/api/ai-suggest', { category: 'Internet', text: 'wifi is not working' }, adminToken);
    assert.strictEqual(r.status, 403);
  });
  it('AI: "Fixed" button ka jawab save hota hai', async () => {
    const r = await call('POST', '/api/ai-result', { solved: true }, resToken);
    assert.strictEqual(r.data.ok, true);
  });
  it('AI stats: admin dekh sakta hai', async () => {
    const r = await call('GET', '/api/ai-stats', null, adminToken);
    assert.strictEqual(r.status, 200);
    assert.ok(r.data.total >= 1);
  });
  it('AI stats: resident nahi dekh sakta -> 403', async () => {
    const r = await call('GET', '/api/ai-stats', null, resToken);
    assert.strictEqual(r.status, 403);
  });
});

// =====================================================================
// SECTION 18: FAQ (socket) : jawab Java Server.java se aata hai
// =====================================================================
describe('SECTION 18: FAQ socket', () => {
  it('FAQ: galat number -> 400', async () => {
    const r = await call('GET', '/api/faq/99');
    assert.strictEqual(r.status, 400);
  });
  it('FAQ: Java server chal raha ho to jawab aata hai, warna "offline" message', async () => {
    const r = await call('GET', '/api/faq/3');
    if (r.status === 200) assert.ok(r.data.answer.length > 0);   // Java server on
    else assert.strictEqual(r.status, 503);                      // Java server off
  });
});

// =====================================================================
// SECTION 19: Edit / Delete (CRUD) aur exception handling
// =====================================================================
describe('SECTION 19: Update, Delete and error handling', () => {
  it('Notice: create, update, delete', async () => {
    await call('POST', '/api/notices', { text: 'Zzunittest edit notice' }, adminToken);
    const n = (await call('GET', '/api/notices', null, adminToken)).data.find(x => x.text === 'Zzunittest edit notice');
    assert.strictEqual((await call('PUT', '/api/notices/' + n.id, { text: 'Zzunittest updated' }, adminToken)).status, 200);
    assert.strictEqual((await call('DELETE', '/api/notices/' + n.id, null, adminToken)).status, 200);
    assert.strictEqual((await call('DELETE', '/api/notices/' + n.id, null, adminToken)).status, 404);
  });
  it('Staff update: galat naam -> 400', async () => {
    const r = await call('PUT', '/api/staff/1', { name: '123', email: 'a@gmail.com', category: 'Internet' }, adminToken);
    assert.strictEqual(r.status, 400);
  });
  it('Galat id -> 400', async () => {
    assert.strictEqual((await call('DELETE', '/api/notices/abc', null, adminToken)).status, 400);
  });
  it('Galat API address -> 404', async () => {
    assert.strictEqual((await call('GET', '/api/nothing')).status, 404);
  });
});

// =====================================================================
// SECTION 20: EDIT COMPLAINT (resident, button: Edit -> Save changes)
// =====================================================================
describe('SECTION 20: Edit complaint', () => {
  // PRE: complaint Pending ho | POST: nayi description save ho jati hai
  const change = { priority: 'Urgent', visit_time: 'Morning', description: 'Zzunittest wifi is still not working' };
  let id;
  before(async () => {
    const r = await call('POST', '/api/complaints', { category: 'Internet', description: 'Zzunittest complaint to edit' }, resToken);
    id = r.data.id;
  });
  it('Edit complaint: chhoti description -> 400', async () => {
    const r = await call('PUT', '/api/complaints/' + id, { ...change, description: 'bad' }, resToken);
    assert.strictEqual(r.status, 400);
  });
  it('Edit complaint: admin edit nahi kar sakta -> 403', async () => {
    const r = await call('PUT', '/api/complaints/' + id, change, adminToken);
    assert.strictEqual(r.status, 403);
  });
  it('Edit complaint: sahi data -> update ho jati hai', async () => {
    const r = await call('PUT', '/api/complaints/' + id, change, resToken);
    assert.strictEqual(r.status, 200);
    const list = await call('GET', '/api/complaints', null, resToken);
    assert.strictEqual(list.data.find(c => c.id === id).description, change.description);
  });
});

// =====================================================================
// SECTION 21: EDIT STAFF (admin, button: Edit -> Save changes)
// =====================================================================
describe('SECTION 21: Edit staff', () => {
  // PRE: staff maujood ho | POST: naya naam list mein nazar aata hai
  const person = { name: 'Zzunittest Editor', username: 'zzedit123', email: STAFF.email, category: 'Cleaning' };
  let id;
  before(async () => {
    await call('POST', '/api/staff', { ...person, password: 'Staff@1234' }, adminToken);
    id = (await call('GET', '/api/staff', null, adminToken)).data.find(s => s.email === STAFF.email).id;
  });
  after(async () => { await call('DELETE', '/api/staff/' + id, null, adminToken); });

  it('Edit staff: galat username -> 400', async () => {
    const r = await call('PUT', '/api/staff/' + id, { ...person, username: 'abc' }, adminToken);
    assert.strictEqual(r.status, 400);
  });
  it('Edit staff: resident ko ijazat nahi -> 403', async () => {
    const r = await call('PUT', '/api/staff/' + id, person, resToken);
    assert.strictEqual(r.status, 403);
  });
  it('Edit staff: sahi data -> naam badal jata hai', async () => {
    const r = await call('PUT', '/api/staff/' + id, { ...person, name: 'Zzunittest Renamed' }, adminToken);
    assert.strictEqual(r.status, 200);
    const list = await call('GET', '/api/staff', null, adminToken);
    assert.strictEqual(list.data.find(s => s.id === id).name, 'Zzunittest Renamed');
  });
});

// =====================================================================
// SECTION 22: EDIT / DELETE NOTICE (admin buttons)
// =====================================================================
describe('SECTION 22: Edit and delete notice', () => {
  // PRE: notice post ho chuka ho | POST: badalta hai, phir gayab
  let id;
  before(async () => {
    await call('POST', '/api/notices', { text: 'Zzunittest notice to change' }, adminToken);
    id = (await call('GET', '/api/notices', null, adminToken)).data.find(n => n.text === 'Zzunittest notice to change').id;
  });
  it('Edit notice: chhota text -> 400', async () => {
    assert.strictEqual((await call('PUT', '/api/notices/' + id, { text: 'a' }, adminToken)).status, 400);
  });
  it('Edit notice: sahi text -> 200', async () => {
    assert.strictEqual((await call('PUT', '/api/notices/' + id, { text: 'Zzunittest changed notice' }, adminToken)).status, 200);
  });
  it('Delete notice: resident nahi kar sakta -> 403', async () => {
    assert.strictEqual((await call('DELETE', '/api/notices/' + id, null, resToken)).status, 403);
  });
  it('Delete notice: admin delete karta hai -> 200', async () => {
    assert.strictEqual((await call('DELETE', '/api/notices/' + id, null, adminToken)).status, 200);
  });
});

// =====================================================================
// SECTION 23: MESSAGES PAGE (admin: view aur delete)
// =====================================================================
describe('SECTION 23: Contact messages', () => {
  // PRE: contact form se message aaya ho | POST: delete ke baad list mein nahi
  let id;
  before(async () => {
    await call('POST', '/api/contact', { name: 'Zzunittest Contact', email: CONTACT_EMAIL, message: 'Zzunittest message for admin page' });
  });
  it('Messages: resident nahi dekh sakta -> 403', async () => {
    assert.strictEqual((await call('GET', '/api/contact', null, resToken)).status, 403);
  });
  it('Messages: admin ko message nazar aata hai', async () => {
    const mine = (await call('GET', '/api/contact', null, adminToken)).data.find(m => m.email === CONTACT_EMAIL);
    assert.ok(mine);
    id = mine.id;
  });
  it('Delete message: resident nahi kar sakta -> 403', async () => {
    assert.strictEqual((await call('DELETE', '/api/contact/' + id, null, resToken)).status, 403);
  });
  it('Delete message: admin delete karta hai -> 200', async () => {
    assert.strictEqual((await call('DELETE', '/api/contact/' + id, null, adminToken)).status, 200);
  });
});

// =====================================================================
// SECTION 24: CHATBOT (button: Send)
// =====================================================================
describe('SECTION 24: Chatbot', () => {
  it('Chat: khali sawal -> 400', async () => {
    assert.strictEqual((await call('POST', '/api/chat', { question: '' })).status, 400);
  });
  it('Chat: emergency sawal -> safety jawab', async () => {
    const r = await call('POST', '/api/chat', { question: 'Zzunittest there is a fire' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.source, 'safety');
  });
});

// =====================================================================
// SECTION 25: FRONT-END BUTTONS (public/app.js). Ye browser ka code hai,
// isliye yahan nakli (fake) localStorage aur page bana kar chalate hain
// =====================================================================
describe('SECTION 25: Front-end buttons', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const path = require('node:path');

  const store = {};   // nakli localStorage
  const browser = {
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    location: { href: '' },
    document: { querySelector: () => null, body: {} },
    MutationObserver: class { observe() {} }
  };
  const code = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  const app2 = vm.runInNewContext(code + ';({ home, esc, saveSession, logout, searchBar, problemText })', browser);

  it('Login button: har role apne panel par jata hai', () => {
    assert.strictEqual(app2.home({ role: 'admin' }), '/admin.html');
    assert.strictEqual(app2.home({ role: 'staff' }), '/staff.html');
    assert.strictEqual(app2.home({ role: 'resident' }), '/resident.html');
  });
  it('Logout button: token hat jata hai aur login page khulta hai', () => {
    app2.saveSession({ token: 'abc', user: { id: 1 } });
    app2.logout();
    assert.strictEqual(store.token, undefined);
    assert.strictEqual(browser.location.href, '/login.html');
  });
  it('Search / Filter / Sort bar ban jati hai', () => {
    const html = app2.searchBar();
    assert.ok(html.includes('id="sq"') && html.includes('id="sf"') && html.includes('id="ss"'));
  });
  it('Security: HTML tags screen par code ban kar nahi chalte', () => {
    assert.strictEqual(app2.esc('<b>'), '&lt;b&gt;');
  });
});

// =====================================================================
// SECTION 26: SOCKET FAQ ke jawab (faq-server.js, Server.java ka Node version)
// =====================================================================
describe('SECTION 26: Socket FAQ answers', () => {
  const faq = require('../faq-server.js');
  // PRE: sawal "number:" ki shakal mein aaye | POST: sahi jawab wapas mile
  it('Socket: FAQ number 2 -> complaint wala jawab', () => assert.ok(faq.handle('2:').response.startsWith('Choose a category')));
  it('Socket: likha hua sawal -> keyword se jawab', () => assert.ok(faq.handle('12:how do I reset my password').response.includes('Forgot password')));
  it('Socket: anjaan sawal -> NOMATCH', () => assert.strictEqual(faq.handle('12:zzz').response, 'NOMATCH'));
  it('Socket: 11 -> connection band', () => assert.strictEqual(faq.handle('11:').exit, true));
  it('Socket: galat format -> error', () => assert.ok(faq.handle('abc').response.startsWith('Invalid format')));
});

// =====================================================================
// SECTION 27: THREAD (overdue-worker.js alag thread mein chalta hai)
// =====================================================================
describe('SECTION 27: Background thread', () => {
  it('Thread: Overdue thread start hota hai', async () => {
    const { Worker } = require('node:worker_threads');
    const path = require('node:path');
    const t = new Worker(path.join(__dirname, '../overdue-worker.js'), { workerData: { name: 'Test-Thread' }, stdout: true });
    await new Promise((ok, fail) => { t.once('online', ok); t.once('error', fail); });
    assert.ok(t.threadId > 0);
    await t.terminate();   // test ke baad thread band
  });
});