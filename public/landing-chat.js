// landing-chat.js: chatbot (floating button + chat window), sirf landing page par
// FAQ button click  -> /api/faq/:number  (Java socket server, pehle jaisa)
// Khud likha sawal  -> /api/chat         (Java keyword match, phir AI)
// Kuch bhi ho, jawab hamesha dikhta hai.

// Is file ke icons (app.js ke ICONS mein add karte hain)
ICONS.chat = '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>';
ICONS.close = '<path d="M18 6L6 18M6 6l12 12"/>';

// Naya common sawal add karna ho to yahan ek line add karo: [Java FAQ number, 'sawal']
const CHAT_QUESTIONS = [
  [1, 'How do I create an account?'],
  [2, 'How do I submit a complaint?'],
  [3, 'How is staff assigned to my complaint?'],
  [4, 'How can I track my complaint?'],
  [5, 'Will I get notifications?'],
  [6, 'Can I rate the work?'],
  [10, 'How can I contact the hostel office?']
];
const CHAT_FALLBACK = 'I can help with creating an account, submitting and tracking complaints, notifications, ratings, notices and contacting the hostel office. Please try again in a moment.';

// ---- Chat ka HTML banao ----
document.body.insertAdjacentHTML('beforeend', `
  <button class="chat-fab" id="chat-fab" type="button" aria-label="Open chat">
    <span class="fab-open">${ic('chat', 23)}</span><span class="fab-close">${ic('close', 21)}</span>
  </button>
  <section class="chat-win" id="chat-win" aria-label="HostelCare Support chat">
    <div class="chat-head">
      <span class="chat-av">${ic('chat', 22)}</span>
      <div><b>HostelCare Support</b><small><i></i> Online, replies instantly</small></div>
      <button class="chat-x" id="chat-x" type="button" aria-label="Close chat">${ic('close', 16)}</button>
    </div>
    <div class="chat-body" id="chat-body"></div>
    <div class="chat-foot">
      <button class="chat-more" id="chat-more" type="button">Show common questions</button>
      <div class="chat-row">
        <input id="chat-input" type="text" maxlength="300" placeholder="Type your question..." autocomplete="off">
        <button class="chat-send" id="chat-send" type="button" aria-label="Send">${ic('send', 18)}</button>
      </div>
    </div>
  </section>`);

const chatFab = document.getElementById('chat-fab');
const chatWin = document.getElementById('chat-win');
const chatBody = document.getElementById('chat-body');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');
let chatBusy = false;

// ---- Chat ke helpers ----
function addMsg(text, who) {
  const div = document.createElement('div');
  div.className = 'msg ' + who;
  div.textContent = text;            // textContent: koi HTML nahi chalta, safe
  chatBody.appendChild(div);
  chatBody.scrollTop = chatBody.scrollHeight;
}

function showQuestions() {
  const box = document.createElement('div');
  box.className = 'chat-qs';
  box.innerHTML = '<p>Common questions</p>' + CHAT_QUESTIONS.map(q => `<button type="button" class="chat-q" data-id="${q[0]}">${q[1]}</button>`).join('');
  chatBody.appendChild(box);
  chatBody.scrollTop = chatBody.scrollHeight;
}

function showTyping() {
  const t = document.createElement('div');
  t.className = 'typing';
  t.innerHTML = '<i></i><i></i><i></i>';
  chatBody.appendChild(t);
  chatBody.scrollTop = chatBody.scrollHeight;
  return t;
}

// Server ko sawal bhejo: POST /api/chat. Hamesha text wapas deta hai
async function askChat(text) {
  const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: text }) });
  const d = await r.json();
  return d.answer || d.error || CHAT_FALLBACK;
}

// Ek sawal ka poora kaam: sawal dikhao -> typing -> jawab dikhao
async function ask(text, faqId) {
  if (chatBusy) return;
  chatBusy = true;
  chatSend.disabled = true;
  if (text) addMsg(text, 'me');
  const typing = showTyping();
  const wait = new Promise(ok => setTimeout(ok, 600));   // thoda typing effect
  let answer;
  try {
    if (faqId) {
      // FAQ button: Java socket route. Java band ho to koi jawab nahi, offline message
      const r = await fetch('/api/faq/' + faqId);
      const d = await r.json();
      answer = d.answer || d.error;       // Java band ho to "FAQ server is offline..." dikhta hai
    } else {
      answer = await askChat(text);
    }
  } catch (e) {
    answer = CHAT_FALLBACK;
  }
  await wait;
  typing.remove();
  addMsg(answer, 'bot');
  chatBusy = false;
  chatSend.disabled = false;
  chatInput.focus();
}

function sendTyped() {
  const text = chatInput.value.trim();
  chatInput.value = '';
  ask(text);                          // khali ho to bhi server ko jata hai, wahan test case fail dikhata hai
}

// ---- Events ----
function toggleChat(open) {
  const show = open === undefined ? !chatWin.classList.contains('open') : open;
  chatWin.classList.toggle('open', show);
  chatFab.classList.toggle('open', show);
  // Pehli baar kholne par sabse upar se shuru (greeting aur common questions pehle dikhein)
  if (show && !chatBody.querySelector('.msg.me')) chatBody.scrollTo({ top: 0, behavior: 'instant' });
  if (show) setTimeout(() => chatInput.focus(), 300);
}
chatFab.addEventListener('click', () => toggleChat());
document.getElementById('chat-x').addEventListener('click', () => toggleChat(false));
chatSend.addEventListener('click', sendTyped);
chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendTyped(); });
document.getElementById('chat-more').addEventListener('click', showQuestions);
chatBody.addEventListener('click', (e) => {
  const b = e.target.closest('.chat-q');
  if (b) ask(b.textContent, b.dataset.id);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleChat(false); });

// ---- Pehla message ----
addMsg('Hi! I am HostelCare Support. Pick a common question below or type your own.', 'bot');
showQuestions();