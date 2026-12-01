// Shared theme (existing logic, now used on every page).
if (localStorage.getItem('hf_dark') === '1') document.body.classList.add('dark-mode');
document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
  btn.onclick = () => {
    const dark = document.body.classList.toggle('dark-mode');
    localStorage.setItem('hf_dark', dark ? '1' : '0');
  };
});
const byId = id => document.getElementById(id);
const showErr = t => { const msg = byId('authMsg'); msg.className = 'alert alert-error'; msg.textContent = t; };
const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const dashboard = role => role.toLowerCase() + '-dashboard.html';
// Local demonstration accounts (not production authentication).
const accounts = () => JSON.parse(localStorage.getItem('hf_accounts') || '[]');
const normalize = email => email.trim().toLowerCase();
const passwordHash = async password => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password))), b => b.toString(16).padStart(2, '0')).join('');
const finishRegistration = acc => {
  const list = accounts();
  if (list.some(a => a.email === acc.email)) return showErr('This email is already registered. Please log in.');
  list.push(acc);
  localStorage.setItem('hf_accounts', JSON.stringify(list));
  localStorage.removeItem('hf_session');
  localStorage.removeItem('hf_pending');
  localStorage.setItem('hf_registered', JSON.stringify({email: acc.email, role: acc.role}));
  location.href = 'index.html';
};
const page = location.pathname.split('/').pop();
const requiredRole = {'patient-dashboard.html':'Patient','doctor-dashboard.html':'Doctor','admin-dashboard.html':'Admin','booking.html':'Patient','my-appointments.html':'Patient'}[page];
if (requiredRole) {
  const session = localStorage.getItem('hf_session');
  if (!accounts().some(a => a.role === requiredRole && session === a.email + ' (' + a.role + ')')) location.replace('index.html');
}
if (byId('loginForm')) {
  const registered = JSON.parse(localStorage.getItem('hf_registered') || 'null');
  localStorage.removeItem('hf_registered');
  if (registered) {
    byId('loginEmail').value = registered.email;
    byId('loginRole').value = registered.role;
    byId('signupBox').open = false;
    byId('authMsg').className = 'alert alert-success';
    byId('authMsg').textContent = 'Account created successfully. Please log in.';
  }
  if (!accounts().length) {
    byId('storageStatus').textContent = 'Create an account before logging in.';
    byId('storageStatus').classList.remove('hidden');
  }
  byId('loginForm').onsubmit = async e => {
    e.preventDefault();
    const email = normalize(byId('loginEmail').value);
    if (!emailOk(email)) return showErr('Enter a valid email address.');
    const acc = accounts().find(a => a.email === email);
    if (!acc) return showErr('No account found. Please sign up first.');
    if (acc.role !== byId('loginRole').value) return showErr('Select your registered account role.');
    if (acc.passwordHash !== await passwordHash(byId('loginPass').value)) return showErr('Incorrect password.');
    localStorage.setItem('hf_session', acc.email + ' (' + acc.role + ')');
    location.href = dashboard(acc.role);
  };
  const openSignup = () => {
    byId('signupBox').open = true;
    byId('signupBox').scrollIntoView({behavior: 'smooth', block: 'center'});
  };
  if (location.hash === '#signup') openSignup();
  document.querySelectorAll('a[href$="#signup"]').forEach(link => {
    link.onclick = e => { e.preventDefault(); openSignup(); };
  });
  byId('signupForm').onsubmit = e => e.preventDefault();
  document.querySelectorAll('#signupForm [data-role]').forEach(btn => {
    btn.onclick = async () => {
      if (byId('regName').value.trim().length < 2) return showErr('Enter your full name.');
      const email = normalize(byId('regEmail').value);
      if (!emailOk(email)) return showErr('Enter a valid email address.');
      if (accounts().some(a => a.email === email)) return showErr('This email is already registered. Please log in.');
      if (byId('regPhone').value.trim().length < 7) return showErr('Enter a valid phone number.');
      if (byId('regPass').value.length < 6) return showErr('Password must be at least 6 characters.');
      const acc = {name: byId('regName').value.trim(), email, role: btn.dataset.role, passwordHash: await passwordHash(byId('regPass').value)};
      if (acc.role !== 'Patient') {
        localStorage.setItem('hf_pending', JSON.stringify(acc));
        location.href = acc.role.toLowerCase() + '-signup.html';
      } else finishRegistration(acc);
    };
  });
}
if (byId('detailsForm')) {
  const form = byId('detailsForm');
  const acc = JSON.parse(localStorage.getItem('hf_pending') || 'null');
  if (!acc || acc.role !== form.dataset.role || !acc.passwordHash) location.replace('index.html');
  else form.onsubmit = e => {
    e.preventDefault();
    const inputs = [...form.querySelectorAll('input')];
    if (inputs.some(i => !i.value.trim())) return showErr('Please complete all account details.');
    if (byId('fee') && Number(byId('fee').value) < 0) return showErr('Enter a valid consultation fee.');
    acc.details = Object.fromEntries(inputs.map(i => [i.id, i.value.trim()]));
    finishRegistration(acc);
  };
}
if (byId('bookForm')) {
  const doc = byId('doc'), date = byId('date'), msgBox = byId('msgBox'), lastBookingInfo = byId('lastBookingInfo');
  const selectedDoctor = new URLSearchParams(location.search).get('doctor');
  if ([...doc.options].some(o => o.value === selectedDoctor)) doc.value = selectedDoctor;
  const last = localStorage.getItem('hakimflow_last_booking');
  if (last) lastBookingInfo.textContent = 'Last booking: ' + last;
  let slot = '';
  document.querySelectorAll('.slot').forEach(b => b.onclick = () => {
    if (b.dataset.booked) { msgBox.className = 'alert alert-error'; msgBox.textContent = '10:00 AM is already booked.'; return; }
    msgBox.className = 'alert hidden';
    document.querySelectorAll('.slot').forEach(s => s.classList.remove('selected'));
    b.classList.add('selected'); slot = b.textContent;
  });
  byId('bookForm').onsubmit = e => {
    e.preventDefault();
    const error = t => { msgBox.className = 'alert alert-error'; msgBox.textContent = t; };
    if (!doc.value) return error('Please choose a doctor.');
    if (!date.value) return error('Please choose a date.');
    if (!slot) return error('Please choose an available time slot.');
    const summary = doc.selectedOptions[0].textContent.split('—')[0].trim() + ' on ' + date.value + ' at ' + slot;
    localStorage.setItem('hakimflow_last_booking', summary);
    lastBookingInfo.textContent = 'Last booking: ' + summary;
    msgBox.className = 'alert alert-success'; msgBox.textContent = '✓ Booked: ' + summary;
  };
}
