// mailer.js : admin ko Gmail par email bhejta hai (website ki bell notification ke saath saath)
// Zaroorat: .env mein GMAIL_USER aur GMAIL_APP_PASSWORD (Gmail ka "App password"). ADMIN_EMAIL optional hai.
// Email na bhej saken to website par koi asar nahi parta, bas terminal mein [MAIL] ka message aata hai.

const nodemailer = require('nodemailer');
const { pool } = require('./db');

const say = (m) => { if (!process.env.NODE_TEST_CONTEXT) console.log(m); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let transporter = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000
    });
  }
  return transporter;
}

// Kis kis ko email jaye: ADMIN_EMAIL (.env) ho to wahi, warna database ke saare admins ki email
async function adminEmails() {
  if (process.env.ADMIN_EMAIL) return process.env.ADMIN_EMAIL.split(',').map(e => e.trim()).filter(Boolean);
  const r = await pool.query("SELECT email FROM users WHERE role = 'admin'");
  return r.rows.map(x => x.email).filter(e => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e));
}

// text = bell wali notification ka message, details = { 'Naam': 'value' } (email mein table ban jati hai)
async function mailAdmins(text, details) {
  try {
    if (process.env.NODE_TEST_CONTEXT) return;     // npm test chalte waqt asli email nahi jati
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      say('[MAIL] GMAIL_USER / GMAIL_APP_PASSWORD missing in .env, email skipped');
      return;
    }
    const to = await adminEmails();
    if (!to.length) { say('[MAIL] No admin email found, email skipped'); return; }

    const rows = Object.entries(details || {}).map(([k, v]) =>
      `<tr><td style="padding:8px 12px;border-bottom:1px solid #e3eef0;color:#5b7480;width:38%"><b>${esc(k)}</b></td>` +
      `<td style="padding:8px 12px;border-bottom:1px solid #e3eef0;color:#0a2f3a">${esc(v)}</td></tr>`).join('');

    const html =
      `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #d5e6e9;border-radius:12px;overflow:hidden">` +
      `<div style="background:linear-gradient(135deg,#0f766e,#14b8a6);color:#fff;padding:16px 20px"><b style="font-size:18px">HostelCare</b><br><span style="font-size:13px;opacity:.9">Admin notification</span></div>` +
      `<div style="padding:18px 20px"><p style="font-size:16px;color:#0a2f3a;margin:0 0 12px"><b>${esc(text)}</b></p>` +
      (rows ? `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>` : '') +
      `<p style="font-size:12px;color:#8aa0a8;margin:16px 0 0">This is the same notification you see on the HostelCare admin panel (bell icon).</p></div></div>`;

    const plain = text + '\n\n' + Object.entries(details || {}).map(([k, v]) => k + ': ' + v).join('\n');
    const subject = ('HostelCare: ' + text).replace(/[\r\n]+/g, ' ').slice(0, 150);

    const sending = getTransporter().sendMail({ from: '"HostelCare" <' + process.env.GMAIL_USER + '>', to: to.join(', '), subject, text: plain, html });
    const timeout = new Promise((_, no) => setTimeout(() => no(new Error('email took too long')), 9000));
    await Promise.race([sending, timeout]);
    say('[MAIL] Email sent to admin: ' + to.join(', '));
  } catch (e) {
    console.log('[MAIL] Could not send email: ' + e.message);
  }
}

module.exports = { mailAdmins };