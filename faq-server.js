// faq-server.js: Java Server.java ka Node version. SIRF Vercel par chalta hai, kyunke Vercel par Java chalane ki ijazat nahi.
// Protocol bilkul Server.java jaisa hai: "3:" -> FAQ 3 ka jawab, "12:sawal" -> keyword match, "11:" -> exit.
// Yeh asli TCP socket server hai (port 5000), website ka socket client (server.js / chatbot.js) isi se baat karta hai.
// Laptop par yeh file use nahi hoti, wahan asli Server.java chalta hai.

const net = require('net');

const ANSWERS = [
  'Sign up as a Resident with your name, room, email and password. Then log in and click New Complaint.',
  'Choose a category (Electrical, Plumbing, Cleaning or Internet), set the priority, describe the problem and submit.',
  'The staff member with the least open work in that category gets your complaint automatically.',
  'Open My Complaints. Every complaint shows its status: Pending, In Progress or Resolved.',
  'Yes. You get a notification (bell icon) every time your complaint status changes.',
  'Yes. Once a complaint is Resolved, you can rate the work from 1 to 5 stars.',
  'Admin posts notices on the Notice Board. Residents and staff get a notification for every new notice.',
  'Staff accounts are created by the admin. Staff see their assigned complaints and update the status.',
  'Use the Forgot password link on the login page and follow the steps to set a new password.',
  'Use the Contact desk on this page, or visit the hostel office on the ground floor.'
];

// Keywords (Server.java ke KEYWORDS jaise)
const KEYWORDS = [
  ['account', 'sign up', 'signup', 'register', 'registration', 'create', 'join'],
  ['submit', 'complaint', 'report', 'raise', 'problem', 'category', 'priority', 'file'],
  ['assign', 'assigned', 'staff', 'technician', 'worker', 'who', 'handle', 'fix'],
  ['track', 'status', 'progress', 'pending', 'resolved', 'follow', 'check', 'update'],
  ['notification', 'notifications', 'notify', 'alert', 'alerts', 'bell', 'inform', 'updates'],
  ['rate', 'rating', 'ratings', 'star', 'stars', 'review', 'feedback'],
  ['notice', 'notices', 'announcement', 'announcements', 'board', 'news'],
  ['staff account', 'staff login', 'create staff', 'add staff', 'staff member', 'staff work', 'technician login'],
  ['forgot', 'forget', 'password', 'reset', 'recover', 'lost', 'change password'],
  ['contact', 'office', 'phone', 'call', 'email', 'reach', 'address', 'visit', 'timing', 'timings', 'location']
];

// Typed sawal ke liye best FAQ. Kam se kam 2 keywords match hon tabhi jawab, warna NOMATCH
function findAnswer(question) {
  const q = ' ' + question.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  let best = -1, bestScore = 0;
  KEYWORDS.forEach((list, i) => {
    let score = 0;
    list.forEach((k) => { if (q.includes(' ' + k + ' ')) score++; });
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return bestScore >= 2 ? ANSWERS[best] : 'NOMATCH';
}

// Ek request line ka jawab. { response, exit } deta hai. Terminal / Vercel Logs mein Java jaisi lines dikhti hain
function handle(request) {
  console.log('Raw request from client: ' + request);
  const at = request.indexOf(':');
  const head = (at === -1 ? request : request.slice(0, at)).trim();
  const rest = at === -1 ? '' : request.slice(at + 1);

  if (!/^[0-9]+$/.test(head)) {
    const bad = 'Invalid format received. Expected: number:';
    console.log('Error: ' + bad);
    return { response: bad, exit: false };
  }
  const choice = parseInt(head, 10);
  console.log('Parsed -> FAQ number: ' + choice);

  let response, exit = false;
  if (choice >= 1 && choice <= 10) {
    response = ANSWERS[choice - 1];
  } else if (choice === 12) {
    console.log('Chatbot question: ' + rest);
    response = findAnswer(rest);
  } else if (choice === 11) {
    response = 'Goodbye! Connection closing.';
    exit = true;
  } else {
    response = 'Invalid option. Choose 1-10 (11 to exit).';
  }
  console.log('Response sent to client: ' + response);
  return { response, exit };
}

// Socket server chalu karo (port 5000). true = chal gaya, false = nahi chala
function start() {
  return new Promise((resolve) => {
    const server = net.createServer((socket) => {
      console.log('Client connected: ' + socket.remoteAddress);
      let buffer = '';
      socket.setEncoding('utf8');
      socket.on('data', (chunk) => {
        buffer += chunk;
        let at;
        while ((at = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, at).replace(/\r$/, '');
          buffer = buffer.slice(at + 1);
          const out = handle(line);
          socket.write(out.response + '\n');
          if (out.exit) { socket.end(); console.log('Session ended for this client.'); }
        }
      });
      socket.on('error', () => {});
    });
    server.on('error', (e) => { console.log('FAQ socket server error: ' + e.message); resolve(false); });
    server.listen(5000, '127.0.0.1', () => { console.log('FAQ Server started on port 5000'); resolve(true); });
  });
}

module.exports = { start, handle };