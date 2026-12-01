/* 1. THEME LOGIC */

// Apply the saved theme when the page loads.
function initTheme() {
    if (localStorage.getItem('hf_dark') === '1') {
        document.body.classList.add('dark-mode');
    }
}

// Switch between light mode and dark mode.
function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-mode');

    localStorage.setItem('hf_dark', isDark ? '1' : '0');
}

// Connect the theme buttons on the current page.
function setupThemeButtons() {
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
        button.onclick = toggleTheme;
    });
}


/* 2. GENERAL HELPER FUNCTIONS */

// Get an HTML element using its ID.
function byId(id) {
    return document.getElementById(id);
}

// Display an error message on pages that contain the authentication message.
function showErr(message) {
    const msg = byId('authMsg');

    if (msg) {
        msg.className = 'alert alert-error';
        msg.textContent = message;
    }
}

// Check whether an email address has a valid basic format.
function emailOk(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

// Return the dashboard page for the selected account role.
function dashboard(role) {
    return role.toLowerCase() + '-dashboard.html';
}

// Get all registered accounts from local storage.
function accounts() {
    return JSON.parse(localStorage.getItem('hf_accounts') || '[]');
}

// Remove extra spaces and make an email lowercase.
function normalize(email) {
    return email.trim().toLowerCase();
}

// Convert a password into a SHA-256 hash for this local demonstration.
async function passwordHash(password) {
    const data = new TextEncoder().encode(password);
    const hash = await crypto.subtle.digest('SHA-256', data);

    return Array.from(new Uint8Array(hash))
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('');
}


/* 3. REGISTRATION LOGIC */

// Save a new account and prepare the user to log in.
function finishRegistration(account) {
    const list = accounts();

    if (list.some(savedAccount => savedAccount.email === account.email)) {
        showErr('This email is already registered. Please log in.');
        return;
    }

    list.push(account);

    localStorage.setItem('hf_accounts', JSON.stringify(list));

    sessionStorage.removeItem('hf_session');
    sessionStorage.removeItem('hf_pending');

    sessionStorage.setItem(
        'hf_registered',
        JSON.stringify({
            email: account.email,
            role: account.role
        })
    );

    location.href = 'index.html';
}

// Handle the additional information required for doctor and admin accounts.
function setupDetailsForm() {
    const form = byId('detailsForm');

    if (!form) {
        return;
    }

    const account = JSON.parse(sessionStorage.getItem('hf_pending') || 'null');

    if (!account || account.role !== form.dataset.role || !account.passwordHash) {
        location.replace('index.html');
        return;
    }

    form.onsubmit = event => {
        event.preventDefault();

        const inputs = [...form.querySelectorAll('input')];

        if (inputs.some(input => !input.value.trim())) {
            showErr('Please complete all account details.');
            return;
        }

        if (byId('fee') && Number(byId('fee').value) < 0) {
            showErr('Enter a valid consultation fee.');
            return;
        }

        account.details = Object.fromEntries(
            inputs.map(input => [input.id, input.value.trim()])
        );

        finishRegistration(account);
    };
}


/* 4. LOGIN LOGIC */

// Check the account information and open the correct dashboard.
function setupLoginForm() {
    const loginForm = byId('loginForm');

    if (!loginForm) {
        return;
    }

    const registered = JSON.parse(sessionStorage.getItem('hf_registered') || 'null');

    sessionStorage.removeItem('hf_registered');

    if (registered) {
        byId('loginEmail').value = registered.email;
        byId('loginRole').value = registered.role;
        byId('signupBox').open = false;

        byId('authMsg').className = 'alert alert-success';
        byId('authMsg').textContent = 'Account created successfully. Please log in.';
    }

    byId('storageStatus').textContent = 'Create an account before logging in.';

    loginForm.onsubmit = async event => {
        event.preventDefault();

        const email = normalize(byId('loginEmail').value);

        if (!emailOk(email)) {
            showErr('Enter a valid email address.');
            return;
        }

        const account = accounts().find(savedAccount => savedAccount.email === email);

        if (!account) {
            showErr('No account found. Please sign up first.');
            return;
        }

        if (account.role !== byId('loginRole').value) {
            showErr('Select your registered account role.');
            return;
        }

        const enteredPassword = await passwordHash(byId('loginPass').value);

        if (account.passwordHash !== enteredPassword) {
            showErr('Incorrect password.');
            return;
        }

        sessionStorage.setItem(
            'hf_session',
            account.email + ' (' + account.role + ')'
        );

        location.href = dashboard(account.role);
    };
}


/* 5. SIGN UP LOGIC */

// Handle the sign-up buttons for patients, doctors, and admins.
function setupSignupForm() {
    const signupForm = byId('signupForm');

    if (!signupForm) {
        return;
    }

    signupForm.onsubmit = event => event.preventDefault();

    document.querySelectorAll('#signupForm [data-role]').forEach(button => {
        button.onclick = async () => {
            if (byId('regName').value.trim().length < 2) {
                showErr('Enter your full name.');
                return;
            }

            const email = normalize(byId('regEmail').value);

            if (!emailOk(email)) {
                showErr('Enter a valid email address.');
                return;
            }

            if (accounts().some(account => account.email === email)) {
                showErr('This email is already registered. Please log in.');
                return;
            }

            if (byId('regPhone').value.trim().length < 7) {
                showErr('Enter a valid phone number.');
                return;
            }

            if (byId('regPass').value.length < 6) {
                showErr('Password must be at least 6 characters.');
                return;
            }

            const account = {
                name: byId('regName').value.trim(),
                email: email,
                role: button.dataset.role,
                passwordHash: await passwordHash(byId('regPass').value)
            };

            if (account.role !== 'Patient') {
                sessionStorage.setItem('hf_pending', JSON.stringify(account));

                location.href = account.role.toLowerCase() + '-signup.html';
            } else {
                finishRegistration(account);
            }
        };
    });
}


/* 6. PAGE ACCESS CONTROL */

// Make sure protected pages are opened by the correct account role.
function checkPageAccess() {
    const page = location.pathname.split('/').pop();

    const requiredRole = {
        'patient-dashboard.html': 'Patient',
        'doctor-dashboard.html': 'Doctor',
        'admin-dashboard.html': 'Admin',
        'booking.html': 'Patient',
        'my-appointments.html': 'Patient'
    }[page];

    if (!requiredRole) {
        return;
    }

    const session = sessionStorage.getItem('hf_session');

    const hasAccess = accounts().some(account => {
        return account.role === requiredRole &&
            session === account.email + ' (' + account.role + ')';
    });

    if (!hasAccess) {
        location.replace('index.html');
    }
}


/* 7. APPOINTMENT BOOKING LOGIC */

// Set up the doctor, date, and available time slots on the booking page.
function setupBookingForm() {
    const bookForm = byId('bookForm');

    if (!bookForm) {
        return;
    }

    const doctor = byId('doc');
    const date = byId('date');
    const msgBox = byId('msgBox');
    const lastBookingInfo = byId('lastBookingInfo');

    const selectedDoctor = new URLSearchParams(location.search).get('doctor');

    if ([...doctor.options].some(option => option.value === selectedDoctor)) {
        doctor.value = selectedDoctor;
    }

    const lastBooking = sessionStorage.getItem('hakimflow_last_booking') ||
        localStorage.getItem('hakimflow_last_booking');

    if (lastBooking) {
        lastBookingInfo.textContent = 'Last booking: ' + lastBooking;
    }

    let selectedSlot = '';

    // Allow the user to select an available time slot.
    document.querySelectorAll('.slot').forEach(button => {
        button.onclick = () => {
            if (button.dataset.booked) {
                msgBox.className = 'alert alert-error';
                msgBox.textContent = '10:00 AM is already booked.';
                return;
            }

            msgBox.className = 'alert hidden';

            document.querySelectorAll('.slot').forEach(slot => {
                slot.classList.remove('selected');
            });

            button.classList.add('selected');
            selectedSlot = button.textContent;
        };
    });

    // Validate the booking form and save the appointment summary.
    bookForm.onsubmit = event => {
        event.preventDefault();

        function showBookingError(message) {
            msgBox.className = 'alert alert-error';
            msgBox.textContent = message;
        }

        if (!doctor.value) {
            showBookingError('Please choose a doctor.');
            return;
        }

        if (!date.value) {
            showBookingError('Please choose a date.');
            return;
        }

        if (!selectedSlot) {
            showBookingError('Please choose an available time slot.');
            return;
        }

        const doctorName = doctor.selectedOptions[0].textContent
            .split('—')[0]
            .trim();

        const summary = doctorName + ' on ' + date.value + ' at ' + selectedSlot;

        localStorage.setItem('hakimflow_last_booking', summary);
        sessionStorage.setItem('hakimflow_last_booking', summary);

        lastBookingInfo.textContent = 'Last booking: ' + summary;

        msgBox.className = 'alert alert-success';
        msgBox.textContent = '✓ Booked: ' + summary;
    };
}


/* 8. INITIALIZE THE WEBSITE */

// Run the shared setup functions after the HTML page has loaded.
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    setupThemeButtons();

    checkPageAccess();

    setupLoginForm();
    setupSignupForm();
    setupDetailsForm();

    setupBookingForm();
});
