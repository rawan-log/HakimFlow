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
  if (acc.role === 'Doctor') registerDoctorFromAccount(acc);
  localStorage.setItem('hf_accounts', JSON.stringify(list));
  localStorage.removeItem('hf_session');
  localStorage.removeItem('hf_pending');
  localStorage.setItem('hf_registered', JSON.stringify({email: acc.email, role: acc.role}));
  location.href = 'index.html';
};
const page = location.pathname.split('/').pop();
const requiredRole = {'patient-dashboard.html':'Patient','doctor-dashboard.html':'Doctor','admin-dashboard.html':'Admin','booking.html':'Patient','my-appointments.html':'Patient','doctors.html':'Patient','doctor-profile.html':'Patient','cardiology.html':'Patient','dermatology.html':'Patient','pediatrics.html':'Patient','orthopedics.html':'Patient'}[page];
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
      const acc = {name: byId('regName').value.trim(), email, phone: byId('regPhone').value.trim(), role: btn.dataset.role, passwordHash: await passwordHash(byId('regPass').value)};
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
    const inputs = [...form.querySelectorAll('input, select')];
    if (inputs.some(i => !i.value.trim())) return showErr('Please complete all account details.');
    if (byId('fee') && Number(byId('fee').value) < 0) return showErr('Enter a valid consultation fee.');
    acc.details = Object.fromEntries(inputs.map(i => [i.id, i.value.trim()]));
    finishRegistration(acc);
  };
}

// ===================== DATA LAYER (localStorage demo database) =====================
const read = (key, fallback) => JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SPECIALTIES = ['Cardiology', 'Dermatology', 'Pediatrics', 'Orthopedics'];
const DAY_OPTIONS = {'Sat – Thu': [6,0,1,2,3,4], 'Sun – Thu': [0,1,2,3,4], 'Sun – Wed': [0,1,2,3], 'Mon – Thu': [1,2,3,4], 'Mon – Fri': [1,2,3,4,5]};
const pad = n => String(n).padStart(2, '0');
const toDateStr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayStr = () => toDateStr(new Date());
const addDays = (str, n) => { const d = new Date(str + 'T00:00'); d.setDate(d.getDate() + n); return toDateStr(d); };
const niceDate = str => new Date(str + 'T00:00').toLocaleDateString('en-US', {month: 'short', day: '2-digit', year: 'numeric'});
const initials = name => name.replace(/^Dr\.?\s*/i, '').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const slug = s => s.toLowerCase().replace(/^dr\.?\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'doctor';

const doctors = () => { seedData(); return read('hf_doctors', []); };
const saveDoctors = list => write('hf_doctors', list);
const findDoctor = id => doctors().find(d => d.id === id);
const appointments = () => { seedData(); return read('hf_appointments', []); };
const saveAppointments = list => write('hf_appointments', list);
const notifications = () => read('hf_notifications', []);

const currentUser = () => {
  const session = localStorage.getItem('hf_session');
  return accounts().find(a => session === a.email + ' (' + a.role + ')') || null;
};

const workDays = d => DAY_OPTIONS[d.days] || DAY_OPTIONS['Sat – Thu'];
const worksOn = (d, dateStr) => workDays(d).includes(new Date(dateStr + 'T00:00').getDay());
const fmtTime = mins => { const h = Math.floor(mins / 60), m = mins % 60; return pad(h % 12 || 12) + ':' + pad(m) + ' ' + (h < 12 ? 'AM' : 'PM'); };
const toMins = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const allSlots = d => { const out = []; for (let t = toMins(d.start); t + 30 <= toMins(d.end); t += 30) out.push(fmtTime(t)); return out; };
const slotMins = label => { const [hm, ap] = label.split(' '); let [h, m] = hm.split(':').map(Number); if (ap === 'PM' && h !== 12) h += 12; if (ap === 'AM' && h === 12) h = 0; return h * 60 + m; };

// Conflict check (used by booking, rescheduling and the slot grid).
const slotTaken = (doctorId, date, time, ignoreId) =>
  appointments().some(a => a.id !== ignoreId && a.doctorId === doctorId && a.date === date && a.time === time && a.status === 'Confirmed');

// Slot list for one doctor + date: [{time, booked}], past times of today removed.
const slotsFor = (d, date, ignoreId) => {
  if (!d || !date || !worksOn(d, date)) return [];
  const now = new Date(), nowMins = now.getHours() * 60 + now.getMinutes();
  return allSlots(d)
    .filter(t => date > todayStr() || (date === todayStr() && slotMins(t) > nowMins))
    .map(time => ({time, booked: slotTaken(d.id, date, time, ignoreId)}));
};

const isUpcoming = a => a.status === 'Confirmed' && a.date >= todayStr();
const statusOf = a => a.status === 'Confirmed' && a.date < todayStr() ? 'Completed' : a.status;
const badge = status => '<span class="badge ' + ({Confirmed: 'badge-success', Completed: 'badge-role', Cancelled: 'badge-danger'}[status] || 'badge-role') + '">' + status + '</span>';

// Simulated Email Service (the diagrams' "Email Service" actor).
const sendEmail = (to, subject, body) => {
  const list = notifications();
  list.unshift({to, subject, body, at: new Date().toISOString()});
  write('hf_notifications', list.slice(0, 30));
};

function registerDoctorFromAccount(acc) {
  const d = acc.details || {};
  const list = doctors();   // doctors() seeds the demo data first
  let id = slug(acc.name), n = 2;
  while (list.some(x => x.id === id)) id = slug(acc.name) + '-' + n++;
  const specialty = SPECIALTIES.find(s => s.toLowerCase() === (d.specialty || '').toLowerCase()) || d.specialty || 'Cardiology';
  list.push({id, email: acc.email, name: /^dr\.?\s/i.test(acc.name) ? acc.name : 'Dr. ' + acc.name, specialty,
    fee: Number(d.fee) || 300, exp: 0, days: 'Sat – Thu', start: '09:00', end: '15:00', license: d.license || '',
    bio: 'Specialist in ' + specialty + '. Newly registered doctor at HakimFlow.'});
  saveDoctors(list);
}

function seedData() {
  if (localStorage.getItem('hf_seeded')) return;
  localStorage.setItem('hf_seeded', '1');
  const bio = (s, y) => 'Consultant ' + s.toLowerCase() + ' specialist with ' + y + ' years of experience.';
  const docs = [
    {id: 'omar', name: 'Dr. Omar El-Masry', specialty: 'Cardiology', fee: 450, exp: 14, days: 'Sat – Thu', start: '09:00', end: '15:00', bio: 'Senior Consultant Cardiologist with 14 years of experience in preventive cardiology and echocardiography.'},
    {id: 'habiba', name: 'Dr. Habiba Tarek', specialty: 'Dermatology', fee: 350, exp: 9, days: 'Sun – Wed', start: '09:00', end: '15:00', bio: bio('Dermatology', 9)},
    {id: 'tarek', name: 'Dr. Tarek Kamel', specialty: 'Pediatrics', fee: 300, exp: 18, days: 'Sat – Thu', start: '09:00', end: '15:00', bio: bio('Pediatrics', 18)},
    {id: 'mona', name: 'Dr. Mona Salem', specialty: 'Orthopedics', fee: 400, exp: 11, days: 'Mon – Thu', start: '09:00', end: '15:00', bio: bio('Orthopedics', 11)}
  ];
  write('hf_doctors', docs);
  // A few demo bookings by other patients so slot conflicts can be demonstrated.
  const nextDay = (d, from) => { let x = from; while (!worksOn(d, x)) x = addDays(x, 1); return x; };
  const start = addDays(todayStr(), 1), demo = [];
  const add = (doc, time, name, phone, reason) => demo.push({id: 'seed-' + doc.id + '-' + time.replace(/\W/g, ''), patient: 'demo-' + slug(name) + '@hakimflow.test',
    patientName: name, patientPhone: phone, doctorId: doc.id, date: nextDay(doc, start), time, reason, status: 'Confirmed'});
  add(docs[0], '09:30 AM', 'Mahmoud Nabil', '0100-111-2233', 'Routine ECG check');
  add(docs[0], '10:00 AM', 'Heba Youssef', '0111-444-5566', 'Post-procedure follow-up');
  add(docs[1], '01:00 PM', 'Sara Ahmed', '0100-555-0192', 'Skin rash');
  saveAppointments(demo);
}

// ===================== NAVIGATION (role-aware, with logout) =====================
(function buildNav() {
  const nav = document.querySelector('.nav-links');
  if (!nav || page === 'index.html' || page === '') return;
  const user = currentUser();
  if (!user) return;
  const links = {
    Patient: [['patient-dashboard.html', 'Patient Dashboard'], ['doctors.html', 'Doctors'], ['booking.html', 'Book Appointment'], ['my-appointments.html', 'My Appointments']],
    Doctor: [['doctor-dashboard.html', 'Doctor Dashboard']],
    Admin: [['admin-dashboard.html', 'Admin Dashboard']]
  }[user.role];
  const isActive = href => href === page || (href === 'doctors.html' && ['doctor-profile.html', ...SPECIALTIES.map(s => s.toLowerCase() + '.html')].includes(page));
  nav.innerHTML = links.map(([href, label]) => '<a href="' + href + '"' + (isActive(href) ? ' class="active" aria-current="page"' : '') + '>' + label + '</a>').join('')
    + '<span class="muted small">' + esc(user.name) + '</span>'
    + '<button class="btn btn-outline btn-sm" data-theme-toggle type="button">Light / Dark</button>'
    + '<button class="btn btn-danger-outline btn-sm" id="logoutBtn" type="button">Logout</button>';
  nav.querySelector('[data-theme-toggle]').onclick = () => {
    const dark = document.body.classList.toggle('dark-mode');
    localStorage.setItem('hf_dark', dark ? '1' : '0');
  };
  byId('logoutBtn').onclick = () => { localStorage.removeItem('hf_session'); location.href = 'index.html'; };
})();

const notify = (box, type, text) => { box.className = 'alert alert-' + type; box.textContent = text; };

// ===================== DOCTOR CARDS (doctors list + specialty pages) =====================
const doctorCard = d => '<article class="card"><div class="row mb"><div class="avatar">' + esc(initials(d.name)) + '</div><div><h3>' + esc(d.name)
  + '</h3><span class="badge badge-role">' + esc(d.specialty) + '</span></div></div><p class="muted small">'
  + (d.exp ? d.exp + ' yrs experience' : 'New doctor') + ' · Fee: ' + d.fee + ' EGP · ' + esc(d.days)
  + '</p><div class="row"><a class="btn btn-outline btn-sm" href="doctor-profile.html?id=' + encodeURIComponent(d.id) + '">View Profile</a>'
  + '<a class="btn btn-primary btn-sm" href="booking.html?doctor=' + encodeURIComponent(d.id) + '">Book</a></div></article>';

if (byId('doctorGrid')) {
  const grid = byId('doctorGrid'), spec = grid.dataset.specialty;
  const list = doctors().filter(d => !spec || d.specialty === spec);
  grid.innerHTML = list.length ? list.map(doctorCard).join('') : '<p class="muted">No doctors available in this specialty yet.</p>';
}

// ===================== DOCTOR PROFILE (doctor-profile.html?id=...) =====================
if (byId('profileBox')) {
  const d = findDoctor(new URLSearchParams(location.search).get('id'));
  if (!d) byId('profileBox').innerHTML = '<section class="card"><h2>Doctor not found</h2><a class="btn btn-primary btn-sm" href="doctors.html">Back to doctors</a></section>';
  else {
    byId('backLink').href = SPECIALTIES.includes(d.specialty) ? d.specialty.toLowerCase() + '.html' : 'doctors.html';
    byId('backLink').textContent = '← Back to ' + d.specialty;
    byId('pAvatar').textContent = initials(d.name);
    byId('pName').textContent = d.name;
    byId('pSpec').textContent = d.specialty;
    byId('pExp').textContent = d.exp ? d.exp + ' years of experience' : 'New doctor';
    byId('pBio').textContent = d.bio;
    byId('pFee').textContent = d.fee + ' EGP';
    byId('pDays').textContent = d.days;
    byId('pHours').textContent = fmtTime(toMins(d.start)) + ' – ' + fmtTime(toMins(d.end));
    byId('pBookTitle').textContent = 'Book with ' + d.name;
    byId('pBookBtn').href = 'booking.html?doctor=' + encodeURIComponent(d.id);
    const date = byId('pDate');
    let day = todayStr(); for (let i = 0; i < 14 && !worksOn(d, day); i++) day = addDays(day, 1);
    date.min = todayStr(); date.value = day;
    const draw = () => {
      const slots = slotsFor(d, date.value);
      byId('pSlotsTitle').textContent = 'Appointment slots (' + (date.value ? niceDate(date.value) : '—') + ')';
      byId('pSlots').innerHTML = slots.length ? slots.map(s => '<tr><td>' + s.time + '</td><td><span class="badge '
        + (s.booked ? 'badge-danger">Booked' : 'badge-success">Available') + '</span></td><td>'
        + (s.booked ? 'Unavailable' : '<a class="btn btn-primary btn-sm" href="booking.html?doctor=' + encodeURIComponent(d.id) + '&date=' + date.value + '&slot=' + encodeURIComponent(s.time) + '">Book slot</a>')
        + '</td></tr>').join('') : '<tr><td colspan="3" class="muted">No slots on this date (' + esc(d.name) + ' works ' + esc(d.days) + ').</td></tr>';
    };
    date.onchange = draw; draw();
  }
}

// ===================== BOOKING / RESCHEDULING =====================
if (byId('bookForm')) {
  const params = new URLSearchParams(location.search);
  const user = currentUser() || {};
  const doc = byId('doc'), date = byId('date'), msgBox = byId('msgBox'), slotBox = byId('slotBox'), reason = byId('reason');
  const rescheduleId = params.get('reschedule');
  const editing = rescheduleId ? appointments().find(a => a.id === rescheduleId && a.patient === user.email && isUpcoming(a)) : null;
  doc.innerHTML = '<option value="">Select a doctor</option>' + doctors().map(d => '<option value="' + esc(d.id) + '">' + esc(d.name) + ' — ' + esc(d.specialty) + ' (' + d.fee + ' EGP)</option>').join('');
  date.min = todayStr();
  let slot = params.get('slot') || '';
  if (editing) {
    byId('pageTitle').textContent = 'Reschedule appointment';
    byId('pageSub').textContent = 'Choose a new date and time. The current slot is released once you confirm.';
    byId('confirmBtn').textContent = 'Confirm new time';
    doc.value = editing.doctorId; doc.disabled = true; reason.value = editing.reason || '';
    date.value = editing.date; slot = '';
  } else {
    if (params.get('doctor') && findDoctor(params.get('doctor'))) doc.value = params.get('doctor');
    if (params.get('date')) date.value = params.get('date');
  }
  const drawSlots = () => {
    const d = findDoctor(doc.value);
    if (!d) { slotBox.innerHTML = '<p class="muted small">Choose a doctor first.</p>'; return; }
    if (!date.value) { slotBox.innerHTML = '<p class="muted small">Choose a date to see available slots.</p>'; return; }
    if (date.value < todayStr()) { slotBox.innerHTML = '<p class="muted small">Please choose today or a future date.</p>'; return; }
    if (!worksOn(d, date.value)) { slotBox.innerHTML = '<p class="muted small">' + esc(d.name) + ' does not work on this day (works ' + esc(d.days) + ').</p>'; return; }
    const slots = slotsFor(d, date.value, editing && editing.id);
    if (!slots.length) { slotBox.innerHTML = '<p class="muted small">No more slots today.</p>'; return; }
    if (!slots.some(s => s.time === slot && !s.booked)) slot = '';
    slotBox.innerHTML = '<div class="slots">' + slots.map(s => '<button type="button" class="slot' + (s.booked ? ' booked' : '') + (s.time === slot ? ' selected' : '')
      + '"' + (s.booked ? ' data-booked="1"' : '') + '>' + s.time + '</button>').join('') + '</div>';
    slotBox.querySelectorAll('.slot').forEach(b => b.onclick = () => {
      if (b.dataset.booked) return notify(msgBox, 'error', b.textContent + ' is already booked. Please choose another slot.');
      msgBox.className = 'alert hidden'; slot = b.textContent;
      slotBox.querySelectorAll('.slot').forEach(s => s.classList.remove('selected')); b.classList.add('selected');
    });
  };
  doc.onchange = date.onchange = () => { msgBox.className = 'alert hidden'; drawSlots(); };
  drawSlots();
  const last = localStorage.getItem('hakimflow_last_booking');
  if (last) byId('lastBookingInfo').textContent = 'Last booking: ' + last;

  byId('bookForm').onsubmit = e => {
    e.preventDefault();
    const d = findDoctor(doc.value);
    if (!d) return notify(msgBox, 'error', 'Please choose a doctor.');
    if (!date.value) return notify(msgBox, 'error', 'Please choose a date.');
    if (date.value < todayStr()) return notify(msgBox, 'error', 'Please choose today or a future date.');
    if (!worksOn(d, date.value)) return notify(msgBox, 'error', d.name + ' does not work on this day.');
    if (!slot) return notify(msgBox, 'error', 'Please choose an available time slot.');
    // Conflict check before saving (activity/sequence diagram: isSlotFree).
    if (slotTaken(d.id, date.value, slot, editing && editing.id)) {
      slot = ''; drawSlots();
      return notify(msgBox, 'error', 'Slot conflict: that time was just taken. Please choose another slot.');
    }
    const list = appointments();
    const summary = d.name + ' on ' + niceDate(date.value) + ' at ' + slot;
    if (editing) {
      const a = list.find(x => x.id === editing.id);
      a.date = date.value; a.time = slot; a.reason = reason.value.trim();
      saveAppointments(list);
      sendEmail(user.email, 'Appointment rescheduled', 'Your appointment is now ' + summary + '.');
      localStorage.setItem('hakimflow_last_booking', summary);
      notify(msgBox, 'success', '✓ Rescheduled: ' + summary + '. A confirmation email was sent to ' + user.email + '.');
      byId('confirmBtn').disabled = true;
      setTimeout(() => location.href = 'my-appointments.html', 1500);
      return;
    }
    list.push({id: 'a' + Date.now(), patient: user.email, patientName: user.name, patientPhone: user.phone || '', doctorId: d.id,
      date: date.value, time: slot, reason: reason.value.trim(), status: 'Confirmed'});
    saveAppointments(list);
    sendEmail(user.email, 'Appointment confirmed', 'You are booked with ' + summary + '.');
    localStorage.setItem('hakimflow_last_booking', summary);
    byId('lastBookingInfo').textContent = 'Last booking: ' + summary;
    notify(msgBox, 'success', '✓ Booked: ' + summary + '. A confirmation email was sent to ' + user.email + '.');
    slot = ''; reason.value = ''; drawSlots();
  };
}

// ===================== PATIENT: appointments tables + dashboard =====================
const patientApptRow = (a, withSpecialty, withStatus) => {
  const d = findDoctor(a.doctorId) || {name: 'Unknown doctor', specialty: '—'};
  const actions = isUpcoming(a)
    ? '<a class="btn btn-outline btn-sm" href="booking.html?reschedule=' + esc(a.id) + '">Reschedule</a> <button class="btn btn-danger-outline btn-sm" data-cancel="' + esc(a.id) + '" type="button">Cancel</button>' : '';
  return '<tr><td>' + esc(d.name) + (withSpecialty ? '' : '<br><span class="muted small">' + esc(d.specialty) + '</span>') + '</td>'
    + (withSpecialty ? '<td>' + esc(d.specialty) + '</td>' : '') + '<td>' + niceDate(a.date) + '</td><td>' + a.time + '</td>'
    + (withStatus ? '<td>' + badge(statusOf(a)) + '</td>' : '') + (actions !== null && withStatus !== 'none' ? '<td>' + actions + '</td>' : '') + '</tr>';
};
const byDateTime = (a, b) => (a.date + String(slotMins(a.time)).padStart(4, '0')).localeCompare(b.date + String(slotMins(b.time)).padStart(4, '0'));
const empty = (cols, text) => '<tr><td colspan="' + cols + '" class="muted">' + text + '</td></tr>';

function renderPatientViews() {
  const user = currentUser(); if (!user) return;
  const mine = appointments().filter(a => a.patient === user.email).sort(byDateTime);
  const upcoming = mine.filter(isUpcoming), history = mine.filter(a => !isUpcoming(a)).reverse();
  if (byId('upcomingBody')) {
    const full = !!byId('historyBody');   // my-appointments.html has a Specialty + Status column set
    byId('upcomingBody').innerHTML = upcoming.length ? upcoming.map(a => patientApptRow(a, full, full)).join('') : empty(full ? 6 : 4, 'No upcoming appointments. <a href="booking.html">Book one now</a>.');
  }
  if (byId('historyBody')) byId('historyBody').innerHTML = history.length
    ? history.map(a => { const d = findDoctor(a.doctorId) || {name: 'Unknown doctor', specialty: '—'};
        return '<tr><td>' + esc(d.name) + '</td><td>' + esc(d.specialty) + '</td><td>' + niceDate(a.date) + '</td><td>' + a.time + '</td><td>' + badge(statusOf(a)) + '</td></tr>'; }).join('')
    : empty(5, 'No previous or cancelled appointments yet.');
  if (byId('statUpcoming')) {
    byId('statUpcoming').textContent = upcoming.length;
    byId('statCompleted').textContent = mine.filter(a => statusOf(a) === 'Completed').length;
    byId('statSpecialties').textContent = new Set(doctors().map(d => d.specialty)).size;
    byId('welcome').textContent = 'Welcome back, ' + user.name;
    const mails = notifications().filter(n => n.to === user.email).slice(0, 3);
    byId('mailList').innerHTML = mails.length ? mails.map(n => '<li><strong>' + esc(n.subject) + '</strong><br><span class="muted small">' + esc(n.body) + '</span></li>').join('') : '<li class="muted small">No notifications yet.</li>';
  }
}
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-cancel]');
  if (!btn) return;
  if (!confirm('Cancel this appointment? The time slot will be released.')) return;
  const list = appointments(), a = list.find(x => x.id === btn.dataset.cancel);
  if (!a) return;
  a.status = 'Cancelled'; saveAppointments(list);
  const d = findDoctor(a.doctorId);
  sendEmail(a.patient, 'Appointment cancelled', 'Your appointment with ' + (d ? d.name : 'the doctor') + ' on ' + niceDate(a.date) + ' at ' + a.time + ' was cancelled.');
  renderPatientViews(); if (typeof renderAdminViews === 'function') renderAdminViews();
});
if (byId('upcomingBody')) renderPatientViews();

// ===================== DOCTOR DASHBOARD =====================
if (byId('scheduleBody')) {
  const user = currentUser();
  const d = doctors().find(x => x.email === (user && user.email));
  const dateInput = byId('schedDate');
  dateInput.value = todayStr();
  const draw = () => {
    if (!d) { byId('docInfo').textContent = 'No doctor profile is linked to this account.'; byId('scheduleBody').innerHTML = empty(5, 'No schedule available.'); return; }
    byId('docInfo').textContent = d.name + ' · ' + d.specialty + ' · ' + (dateInput.value ? niceDate(dateInput.value) : '');
    if (!dateInput.value) return;
    if (!worksOn(d, dateInput.value)) { byId('scheduleBody').innerHTML = empty(5, 'Not a working day (you work ' + esc(d.days) + ').'); return; }
    const booked = appointments().filter(a => a.doctorId === d.id && a.date === dateInput.value && a.status === 'Confirmed');
    byId('scheduleBody').innerHTML = allSlots(d).map(t => {
      const a = booked.find(x => x.time === t);
      return a ? '<tr><td>' + t + '</td><td>' + esc(a.patientName) + '</td><td>' + esc(a.patientPhone || '—') + '</td><td>' + esc(a.reason || '—') + '</td><td>' + badge(statusOf(a)) + '</td></tr>'
        : '<tr><td>' + t + '</td><td>—</td><td>—</td><td class="muted">Open time slot</td><td><span class="badge badge-warn">Available</span></td></tr>';
    }).join('');
  };
  dateInput.onchange = draw; draw();
}

// ===================== ADMIN DASHBOARD =====================
function renderAdminViews() {
  if (!byId('adminDoctors')) return;
  const apps = appointments();
  byId('adminDoctors').innerHTML = doctors().map(d => '<tr><td>' + esc(d.name) + '</td><td>' + esc(d.specialty) + '</td><td>' + d.fee + ' EGP</td><td>'
    + '<button class="btn btn-outline btn-sm" data-edit-doc="' + esc(d.id) + '" type="button">Edit</button> <button class="btn btn-danger-outline btn-sm" data-del-doc="' + esc(d.id) + '" type="button">Delete</button></td></tr>').join('') || empty(4, 'No doctors yet.');
  const patients = accounts().filter(a => a.role === 'Patient');
  byId('adminPatients').innerHTML = patients.map(p => '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.email) + '</td><td>' + esc(p.phone || '—') + '</td><td><button class="btn btn-danger-outline btn-sm" data-del-patient="' + esc(p.email) + '" type="button">Delete</button></td></tr>').join('') || empty(4, 'No registered patients yet.');
  byId('adminAppts').innerHTML = apps.slice().sort(byDateTime).map(a => { const d = findDoctor(a.doctorId);
    return '<tr><td>' + esc(a.patientName) + '</td><td>' + esc(d ? d.name : 'Deleted doctor') + '</td><td>' + niceDate(a.date) + '</td><td>' + a.time + '</td><td>' + badge(statusOf(a)) + '</td><td>'
      + (isUpcoming(a) ? '<button class="btn btn-outline btn-sm" data-cancel="' + esc(a.id) + '" type="button">Cancel</button> ' : '')
      + '<button class="btn btn-danger-outline btn-sm" data-del-appt="' + esc(a.id) + '" type="button">Delete</button></td></tr>'; }).join('') || empty(6, 'No appointments.');
}
if (byId('adminDoctors')) {
  const form = byId('doctorForm'), msg = byId('adminMsg');
  byId('dSpec').innerHTML = SPECIALTIES.map(s => '<option>' + s + '</option>').join('');
  byId('dDays').innerHTML = Object.keys(DAY_OPTIONS).map(s => '<option>' + s + '</option>').join('');
  let editId = null;
  const resetForm = () => { form.reset(); editId = null; byId('saveBtn').textContent = 'Save doctor'; byId('cancelEdit').classList.add('hidden'); };
  byId('cancelEdit').onclick = resetForm;
  form.onsubmit = e => {
    e.preventDefault();
    const name = byId('dName').value.trim(), fee = Number(byId('dFee').value), start = byId('dStart').value, end = byId('dEnd').value;
    if (name.length < 3) return notify(msg, 'error', 'Enter the doctor name.');
    if (!byId('dFee').value || fee <= 0) return notify(msg, 'error', 'Enter a valid consultation fee.');
    if (!start || !end || toMins(end) - toMins(start) < 30) return notify(msg, 'error', 'Working hours must span at least 30 minutes.');
    const list = doctors();
    const data = {name: /^dr\.?\s/i.test(name) ? name : 'Dr. ' + name, specialty: byId('dSpec').value, fee, exp: Number(byId('dExp').value) || 0, days: byId('dDays').value, start, end};
    if (editId) {
      Object.assign(list.find(d => d.id === editId), data); notify(msg, 'success', 'Doctor updated.');
    } else {
      let id = slug(name), n = 2; while (list.some(d => d.id === id)) id = slug(name) + '-' + n++;
      list.push({id, ...data, bio: 'Specialist in ' + data.specialty + '.'}); notify(msg, 'success', 'Doctor added.');
    }
    saveDoctors(list); resetForm(); renderAdminViews();
  };
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.editDoc) {
      const d = findDoctor(t.dataset.editDoc); editId = d.id;
      byId('dName').value = d.name; byId('dSpec').value = d.specialty; byId('dFee').value = d.fee; byId('dExp').value = d.exp || '';
      byId('dDays').value = d.days; byId('dStart').value = d.start; byId('dEnd').value = d.end;
      byId('saveBtn').textContent = 'Update doctor'; byId('cancelEdit').classList.remove('hidden'); form.scrollIntoView({behavior: 'smooth'});
    }
    if (t.dataset.delDoc) {
      if (!confirm('Delete this doctor? Their upcoming appointments will be cancelled.')) return;
      const id = t.dataset.delDoc, d = findDoctor(id), apps = appointments();
      apps.filter(a => a.doctorId === id && isUpcoming(a)).forEach(a => { a.status = 'Cancelled'; sendEmail(a.patient, 'Appointment cancelled', 'Your appointment with ' + d.name + ' on ' + niceDate(a.date) + ' was cancelled by the clinic.'); });
      saveAppointments(apps); saveDoctors(doctors().filter(x => x.id !== id)); notify(msg, 'success', 'Doctor deleted.'); renderAdminViews();
    }
    if (t.dataset.delPatient) {
      if (!confirm('Delete this patient and their appointments?')) return;
      const email = t.dataset.delPatient;
      write('hf_accounts', accounts().filter(a => a.email !== email)); saveAppointments(appointments().filter(a => a.patient !== email));
      notify(msg, 'success', 'Patient deleted.'); renderAdminViews();
    }
    if (t.dataset.delAppt) {
      if (!confirm('Delete this appointment record?')) return;
      saveAppointments(appointments().filter(a => a.id !== t.dataset.delAppt)); notify(msg, 'success', 'Appointment deleted.'); renderAdminViews();
    }
  });
  renderAdminViews();
}
