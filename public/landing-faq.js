// landing-faq.js: FAQ section. Sirf sawal yahan hain, JAWAB Java socket server se aata hai
// Flow: click -> /api/faq/:number -> server.js (socket client) -> Server.java -> jawab wapas

// Is file ke 2 icons (app.js ke ICONS mein add karte hain)
ICONS.help = '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>';
ICONS.down = '<path d="M6 9l6 6 6-6"/>';

// Naya sawal add karna ho to yahan ek line add karo (Server.java mein jawab bhi add karo)
const FAQS = [
  'How do I create an account?',
  'How do I submit a complaint?',
  'How is staff assigned to my complaint?',
  'How can I track my complaint?',
  'Will I get notifications?',
  'Can I rate the work?',
  'Where can I see hostel notices?',
  'How do staff accounts work?',
  'I forgot my password. What now?',
  'How can I contact the hostel office?'
];

const faqList = document.getElementById('faq-list');

faqList.innerHTML = FAQS.map((q, i) => `
  <div class="faq-item" data-id="${i + 1}">
    <button type="button" class="faq-q">
      <span class="role-ic">${ic('help', 20)}</span>
      <b>${q}</b>
      <span class="faq-arrow">${ic('down', 18)}</span>
    </button>
    <div class="faq-a"></div>
  </div>`).join('');

faqList.addEventListener('click', async (e) => {
  const btn = e.target.closest('.faq-q');
  if (!btn) return;
  const item = btn.parentElement;
  const box = item.querySelector('.faq-a');
  const wasOpen = item.classList.contains('open');

  // Pehle sab band karo, phir yeh wala kholo
  faqList.querySelectorAll('.faq-item').forEach(x => x.classList.remove('open'));
  if (wasOpen) return;
  item.classList.add('open');

  // Jawab ek baar server se aa jaye to dobara nahi mangte
  if (box.textContent) return;
  box.textContent = 'Asking the server...';
  try {
    const r = await fetch('/api/faq/' + item.dataset.id);
    const d = await r.json();
    box.textContent = d.answer || d.error;
  } catch (err) {
    box.textContent = 'Could not reach the server. Please try again.';
  }
});