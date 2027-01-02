// app.js: shared helpers. Har page isko sabse pehle load karta hai.
const CATEGORIES = ['Electrical', 'Plumbing', 'Cleaning', 'Internet'];
const STATUSES = ['Pending', 'In Progress', 'Resolved'];

// Role ke hisaab se kaunsa page kholna hai
const home = u => !u ? '/login.html' : u.role === 'resident' ? '/resident.html' : u.role === 'admin' ? '/admin.html' : '/staff.html';

// Icons. Use: ic('bell', 20)
const ICONS = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  plus: '<circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  key: '<circle cx="8" cy="15" r="5"/><path d="M12 11l9-9M18 5l3 3M15 8l2 2"/>',
  check: '<path d="M22 11v1a10 10 0 1 1-6-9.1"/><path d="M22 4L12 14l-3-3"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  chart: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
  mega: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M19 5a10 10 0 0 1 0 14M15.5 8.5a5 5 0 0 1 0 7"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>',
  drop: '<path d="M12 2.7l5.7 5.7a8 8 0 1 1-11.4 0z"/>',
  wifi: '<path d="M5 12.5a11 11 0 0 1 14 0M1.4 9a16 16 0 0 1 21.2 0M8.5 16.1a6 6 0 0 1 7 0M12 20h.01"/>',
  trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3-6.2 3.3 1.2-6.8-5-4.9 6.9-1z"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
  pin: '<path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>'
};

ICONS.search = '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>';

const ic = (name, size = 18) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;

// HostelCare logo
const LOGO = `<div class="logo"><svg viewBox="0 0 40 40" width="42" height="42"><defs><linearGradient id="lgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f9b8e"/><stop offset="1" stop-color="#0a4a5a"/></linearGradient></defs><rect width="40" height="40" rx="10" fill="url(#lgg)"/><path d="M9 19.5 20 10l11 9.5V31H9z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><path d="m15.5 22 3.6 3.6 6-6.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><div><b>HostelCare</b><small>Complaint Management</small></div></div>`;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getUser = () => { try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; } };
const saveSession = d => { localStorage.setItem('token', d.token); localStorage.setItem('user', JSON.stringify(d.user)); };
const logout = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); location.href = '/login.html'; };   // sirf login hataya, theme yaad rehti hai

// Neeche chhota message
function toast(msg) {
  const d = document.createElement('div');
  d.className = 'tt';
  d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 2600);
}

// Complaint ki timeline popup mein dikhana (teeno panels mein yahi function chalta hai)
async function track(id) {
  try {
    const steps = await api('/complaints/' + id + '/history');
    const items = steps.map(h => `<li><b>${esc(h.status)}</b><br><small>${new Date(h.created_at).toLocaleString()}${h.note ? ' - ' + esc(h.note) : ''}</small></li>`).join('');
    document.body.insertAdjacentHTML('beforeend',
      `<div class="tl-bg" onclick="this.remove()"><div class="tl-box" onclick="event.stopPropagation()">
         <h3>Complaint #${id} timeline</h3><ul class="tl">${items}</ul>
         <button class="btn" onclick="this.closest('.tl-bg').remove()">Close</button></div></div>`);
  } catch (e) { toast(e.message); }
}

// Complaint ke text mein AI wala note ho ("[AI tried: ...]") to use chhota badge bana deta hai.
// Steps badge par mouse le jane par (tooltip) dikhte hain. Teeno panels yahi use karte hain.
function problemText(d) {
  const m = String(d || '').match(/\s*\[(?:Already tried|AI tried)(?::\s*([\s\S]*))?\]\s*$/);
  if (!m) return esc(d);
  const tip = m[1] ? ' title="Steps tried: ' + esc(m[1]) + '"' : '';
  return esc(d.slice(0, m.index)) + '<br><span class="ai-tag"' + tip + '>' + ic('zap', 12) + ' AI tips tried</span>';
}

// Server se baat karne ke liye. Example: api('/login', 'POST', { ... })
async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.getItem('token') || '') },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new Error('Cannot reach the server. Check your internet.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && localStorage.getItem('token')) logout();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// Edit popup (staff, notice, complaint). fields = [{ key, label, value, type, options }]
function editBox(title, fields, onSave) {
  const input = f => f.options ? `<select id="ed-${f.key}">${f.options.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
    : f.type === 'textarea' ? `<textarea id="ed-${f.key}" rows="3"></textarea>` : `<input id="ed-${f.key}">`;
  document.body.insertAdjacentHTML('beforeend',
    `<div class="tl-bg" id="ed-bg"><div class="tl-box fm"><h3>${esc(title)}</h3>
       ${fields.map(f => `<label>${esc(f.label)}</label>${input(f)}`).join('')}
       <button class="btn full" id="ed-save">Save changes</button>
       <button class="btn o full" id="ed-cancel">Cancel</button></div></div>`);
  fields.forEach(f => $('#ed-' + f.key).value = f.value);
  $('#ed-cancel').onclick = () => $('#ed-bg').remove();
  $('#ed-save').onclick = async () => {
    const values = {};
    fields.forEach(f => values[f.key] = $('#ed-' + f.key).value);
    try {
      await onSave(values);
      $('#ed-bg').remove();
      toast('Saved');
      typeof showPage === 'function' ? showPage(page) : render();
    } catch (e) { toast(e.message); }   // error par popup khula rehta hai
  };
}

// ===== SEARCH + FILTER + SORT BAR (My Complaints / All Complaints) =====
// Resident, staff aur admin teeno isi code ko use karte hain.
let SEARCH = '', FILTER = '', SORT = 'new';   // user ki choice (auto refresh par bhi bachi rehti hai)

ICONS.filter = '<path d="M3 4h18l-7 8.5V20l-4-2v-5.5z"/>';
ICONS.sort = '<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>';

// Complaint ki searchable text: id, category, problem, status, priority, naam, room
const rowKey = c => esc([c.id, c.category, c.description, c.status, c.priority, c.resident_name, c.staff_name, c.room].filter(Boolean).join(' ')).toLowerCase();

// Table row ke data-attributes (search, filter aur sort inhi se chalte hain)
const rowAttrs = c => `data-s="${rowKey(c)}" data-st="${esc(c.status)}" data-pr="${esc(c.priority)}" data-cat="${esc(c.category)}" data-t="${new Date(c.created_at).getTime()}"`;

const SORTS = [['new', 'Newest first'], ['old', 'Oldest first'], ['urgent', 'Urgent first'], ['pending', 'Pending first'], ['cat', 'Category A-Z']];

// Bar ka HTML (table se pehle lagta hai). opts.noResolved = staff ke liye Resolved filter nahi
function searchBar(opts = {}) {
  const sel = (v, cur) => v === cur ? ' selected' : '';
  const statuses = ['Pending', 'In Progress', ...(opts.noResolved ? [] : ['Resolved'])];
  return `<div class="stool">
    <div class="sbar">${ic('search', 17)}
      <input id="sq" type="search" placeholder="Search complaints (e.g. cl, el, pending)..." autocomplete="off" value="${esc(SEARCH)}" oninput="SEARCH = this.value; applySearch()">
    </div>
    <div class="sright">
      <label class="ssel" title="Filter">${ic('filter', 16)}<select id="sf" onchange="FILTER = this.value; applySearch()">
        <option value="">All complaints</option>
        <optgroup label="Status">${statuses.map(x => `<option value="st:${x}"${sel('st:' + x, FILTER)}>${x}</option>`).join('')}</optgroup>
        <optgroup label="Priority">${['Urgent', 'Normal', 'Low'].map(x => `<option value="pr:${x}"${sel('pr:' + x, FILTER)}>${x} priority</option>`).join('')}</optgroup>
      </select></label>
      <label class="ssel" title="Sort">${ic('sort', 16)}<select id="ss" onchange="SORT = this.value; applySearch()">
        ${SORTS.map(x => `<option value="${x[0]}"${sel(x[0], SORT)}>${x[1]}</option>`).join('')}
      </select></label>
    </div></div>
  <p class="scount" id="scount"></p><p class="empty nores" style="display:none">No complaints found.</p>`;
}

// Search + filter lagao, phir rows ko sort karo. Upper/lower case dono chalte hain, word ke shuru se match hota hai
function applySearch() {
  if (!$('#sq')) return;
  const q = SEARCH.trim().toLowerCase();
  const [fk, fv] = FILTER.split(':');
  const rows = [...document.querySelectorAll('#content tr[data-s]')];
  let shown = 0;
  rows.forEach(r => {
    const okQ = !q || (' ' + r.dataset.s).includes(' ' + q);
    const okF = !FILTER || (fk === 'st' ? r.dataset.st : r.dataset.pr) === fv;
    r.style.display = okQ && okF ? '' : 'none';
    if (okQ && okF) shown++;
  });
  // Sort: rows ko nayi tarteeb mein table ke end mein lagate jao (header upar hi rehta hai)
  const rank = r => SORT === 'urgent' ? ({ Urgent: 0, Normal: 1, Low: 2 })[r.dataset.pr] ?? 3
                  : SORT === 'pending' ? ({ Pending: 0, 'In Progress': 1, Resolved: 2 })[r.dataset.st] ?? 3 : 0;
  const t = r => Number(r.dataset.t);
  rows.sort((a, b) =>
    SORT === 'old' ? t(a) - t(b)
    : SORT === 'cat' ? a.dataset.cat.localeCompare(b.dataset.cat) || t(b) - t(a)
    : rank(a) - rank(b) || t(b) - t(a))
    .forEach(r => r.parentNode.appendChild(r));
  const n = $('.nores'), c = $('#scount');
  if (n) n.style.display = shown || !rows.length ? 'none' : '';
  if (c) c.textContent = rows.length ? `Showing ${shown} of ${rows.length} complaints` : '';
}

// Page ka content badalte hi (auto refresh bhi) search/filter/sort dobara lagao
new MutationObserver(applySearch).observe($('#content') || document.body, { childList: true });

// ===== SPEED: button dabate hi "busy" dikhe aur double click na ho =====
const sendRequest = api;
api = async function (path, method = 'GET', body) {
  const el = method !== 'GET' && typeof document !== 'undefined' ? document.activeElement : null;
  const btn = el && el.tagName === 'BUTTON' ? el : null;
  if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; document.body.style.cursor = 'progress'; }
  try { return await sendRequest(path, method, body); }
  finally { if (btn) { btn.disabled = false; btn.style.opacity = ''; document.body.style.cursor = ''; } }
};

// ===== SPEED: panel badalte hi purana data foran dikhao, naya data peeche load ho =====
function showCachedFirst(draw, ready) {
  try {
    if (!ready) return;
    const html = draw();
    if (!/<textarea|<input(?![^>]*id="sq")/.test(html)) $('#content').innerHTML = html;   // form wale page ko nahi chhedte
  } catch (e) { /* is page ka data abhi nahi aaya */ }
}