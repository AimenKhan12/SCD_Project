// staff-sidebar.js: login check, icons, logo, menu click
const me = getUser();
if (!me || !localStorage.getItem('token')) location.href = '/login.html';
// Doosre role wala apne panel par jaye. Role ghalat/khali ho to logout (warna page baar baar reload hota hai)
if (me && (me.role === 'admin' || me.role === 'resident')) location.href = home(me);
else if (me && me.role !== 'staff') logout();

// Icons, logo, naam aur category lagao
document.querySelectorAll('[data-ic]').forEach(el => el.innerHTML = ic(el.dataset.ic));
$('#logo-box').innerHTML = LOGO;
$('#logo-box').onclick = () => showPage('Dashboard');
$('#side-name').textContent = me.name;
const uname = me.username ? '@' + me.username + ' · ' : '';   // naam ke neeche username
$('#side-cat').textContent = uname + (me.category || '') + ' staff';
const topSmall = document.querySelector('.top .who small');
topSmall.textContent = me.username ? '@' + me.username : 'Staff';
topSmall.style.textTransform = 'none';   // username jaisa likha hai waisa dikhe

// Menu par click (showPage staff-pages.js mein hai)
document.querySelectorAll('.side a[data-page]').forEach(a => {
  a.onclick = () => { showPage(a.dataset.page); $('#sd').classList.remove('open'); };
});

// Sidebar mein current page highlight karo
function setActive(name) {
  document.querySelectorAll('.side a[data-page]').forEach(a => a.classList.toggle('on', a.dataset.page === name));
}