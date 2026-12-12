// Shared helpers used by every page
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const DISTRICTS = [
  'Bagerhat', 'Bandarban', 'Barguna', 'Barishal', 'Bhola', 'Bogura', 'Brahmanbaria', 'Chandpur', 'Chapai Nawabganj',
  'Chattogram', 'Chuadanga', "Cox's Bazar", 'Cumilla', 'Dhaka', 'Dinajpur', 'Faridpur', 'Feni', 'Gaibandha', 'Gazipur',
  'Gopalganj', 'Habiganj', 'Jamalpur', 'Jashore', 'Jhalokathi', 'Jhenaidah', 'Joypurhat', 'Khagrachhari', 'Khulna',
  'Kishoreganj', 'Kurigram', 'Kushtia', 'Lakshmipur', 'Lalmonirhat', 'Madaripur', 'Magura', 'Manikganj', 'Meherpur',
  'Moulvibazar', 'Munshiganj', 'Mymensingh', 'Naogaon', 'Narail', 'Narayanganj', 'Narsingdi', 'Natore', 'Netrokona',
  'Nilphamari', 'Noakhali', 'Pabna', 'Panchagarh', 'Patuakhali', 'Pirojpur', 'Rajbari', 'Rajshahi', 'Rangamati',
  'Rangpur', 'Satkhira', 'Shariatpur', 'Sherpur', 'Sirajganj', 'Sunamganj', 'Sylhet', 'Tangail', 'Thakurgaon',
];

// ---------- Session ----------
const session = {
  get token() { return localStorage.getItem('token'); },
  get user() { return JSON.parse(localStorage.getItem('user') || 'null'); },
  save(token, user) {
    if (token) localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },
};

function logout() {
  session.clear();
  location.href = 'index.html';
}

// ---------- API ----------
async function api(path, { method = 'GET', body } = {}) {
  callStarted();
  try {
    const res = await fetch(API_BASE_URL + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(session.token && { Authorization: 'Bearer ' + session.token }),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && session.token) {
      // Session expired: go to the login page. Never settle, so the caller shows
      // no error toast in the moment before the page changes.
      session.clear();
      location.href = 'index.html';
      return new Promise(() => {});
    }
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  } catch (err) {
    if (err instanceof TypeError) throw new Error('Cannot reach the server. Please try again in a moment.');
    throw err;
  } finally {
    callFinished();
  }
}

// Free Render servers sleep when idle. If calls have been running for 4 seconds, show a
// banner; hide it only when *every* call has finished. (A per-call timer used to hide it
// as soon as the first of several parallel calls returned, e.g. on the admin page.)
let callsInFlight = 0;
let wakeTimer = null;

function callStarted() {
  callsInFlight++;
  if (callsInFlight === 1) wakeTimer = setTimeout(() => showWakeBanner(true), 4000);
}

function callFinished() {
  callsInFlight--;
  if (callsInFlight === 0) {
    clearTimeout(wakeTimer);
    showWakeBanner(false);
  }
}

function showWakeBanner(show) {
  let el = document.getElementById('wake-banner');
  if (show && !el) {
    el = document.createElement('div');
    el.id = 'wake-banner';
    el.className = 'wake-banner';
    el.setAttribute('role', 'status');
    el.textContent = 'Waking up the server (free hosting) - this can take up to a minute...';
    // Sits right under the nav (in the page flow) instead of covering it
    const nav = document.getElementById('nav');
    if (nav) nav.after(el);
    else document.body.prepend(el);
  } else if (!show && el) {
    el.remove();
  }
}

// ---------- Page setup ----------
// navCount: false skips fetching the pending count (the Requests page passes its own list instead)
function requireLogin({ admin = false, navCount = true } = {}) {
  const user = session.user;
  if (!session.token || !user) {
    location.href = 'index.html';
    throw new Error('Not logged in'); // stop the page script
  }
  if (admin && user.role !== 'admin') {
    location.href = 'search.html';
    throw new Error('Admins only');
  }
  renderNav(user);
  if (navCount) refreshNavBadge();
  return user;
}

// Pending requests received as a donor, shown as a count on the Requests nav link.
// Cached so renderNav() can redraw the nav without fetching again.
let pendingReceived = 0;

function showNavCount() {
  const count = document.getElementById('nav-count');
  if (!count) return;
  count.textContent = pendingReceived || '';
  count.title = `${pendingReceived} pending request${pendingReceived === 1 ? '' : 's'}`;
  count.classList.toggle('hidden', !pendingReceived);
}

// Update the count: pass an already-loaded list of received requests, or omit it to fetch one
async function refreshNavBadge(received) {
  try {
    const list = received || (await api('/requests/received'));
    pendingReceived = list.filter((r) => r.status === 'Pending').length;
    showNavCount();
  } catch {
    // Only a convenience: never show an error for it
  }
}

function renderNav(user) {
  const links = [
    ['search.html', 'Find Donors'],
    ['profile.html', 'My Profile'],
    ['requests.html', 'Requests'],
  ];
  if (user.role === 'admin') links.push(['admin.html', 'Admin Dashboard']);
  const page = location.pathname.split('/').pop() || 'index.html';

  document.getElementById('nav').innerHTML = `
    <div class="nav-inner">
      <a class="brand" href="search.html"><span class="drop"></span>Blood Donor</a>
      <nav class="nav-links">
        ${links
          .map(([href, label]) => {
            const count = href === 'requests.html' ? ' <span id="nav-count" class="badge nav-count hidden"></span>' : '';
            return `<a href="${href}" class="${page === href ? 'active' : ''}">${label}${count}</a>`;
          })
          .join('')}
      </nav>
      <div class="nav-user">
        <span>${esc(user.name)}${user.role === 'admin' ? ' (admin)' : ''}</span>
        <button class="btn btn-sm" onclick="logout()">Log out</button>
      </div>
    </div>`;
  showNavCount();
}

// ---------- Small UI helpers ----------
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// For date-only fields (needed by, last donation): stored as UTC midnight, so format in UTC
function fmtDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// For real timestamps (createdAt): show the day it was in the user's own time zone
function fmtLocalDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// yyyy-mm-dd for <input type="date">
function isoDate(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

// Today's date in the user's own time zone, as yyyy-mm-dd
// (toISOString() alone gives the UTC date, which is yesterday before 6 AM in Bangladesh)
function localToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function fillSelect(select, options, placeholder) {
  select.innerHTML =
    (placeholder !== undefined ? `<option value="">${esc(placeholder)}</option>` : '') +
    options.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
}

function bloodBadge(group) {
  return `<span class="badge bg-badge">${esc(group)}</span>`;
}

// One clear name per donor status code. The server's own labels ("Unavailable" for resting,
// "Not available" for switched off) are too alike to tell apart, so the page names them itself.
const DONOR_STATUS_LABELS = {
  available: 'Available',
  resting: 'Resting',
  off: 'Switched off',
  blocked: 'Blocked',
};

// Donor availability badge (status code comes from the API)
function donorBadge(status) {
  let text = DONOR_STATUS_LABELS[status.code] || status.label;
  if (status.code === 'resting') text += ` until ${fmtDate(status.eligibleFrom)}`;
  return `<span class="badge st-${status.code}">${esc(text)}</span>`;
}

function requestBadge(status) {
  return `<span class="badge st-${status}">${esc(status)}</span>`;
}

// A request still waiting for blood (not declined or fulfilled yet)
function isOpenRequest(status) {
  return status === 'Pending' || status === 'Accepted';
}

// "Needed by" date, plus an Overdue / Today / Tomorrow badge while the request is open
function neededByCell(date, status) {
  if (!date || !isOpenRequest(status)) return fmtDate(date);
  // Both sides are plain yyyy-mm-dd dates, so the difference is a whole number of days
  const days = Math.round((Date.parse(isoDate(date)) - Date.parse(localToday())) / 86400000);
  let badge = '';
  if (days < 0) badge = '<span class="badge st-blocked">Overdue</span>';
  else if (days === 0) badge = '<span class="badge st-blocked">Today</span>';
  else if (days === 1) badge = '<span class="badge st-Pending">Tomorrow</span>';
  return fmtDate(date) + (badge ? ' ' + badge : '');
}

function showMsg(el, text, type = 'error') {
  clearTimeout(el.hideTimer); // a new message replaces any pending auto-hide
  el.className = `msg msg-${type}`;
  // Screen readers announce errors right away, other messages politely
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.textContent = text;
  el.classList.remove('hidden');
  // Success messages ("Account saved") go away after 4 seconds, or as soon as the user edits the
  // form again, so they don't sit there looking current. Errors stay until dealt with.
  if (type === 'success') {
    el.hideTimer = setTimeout(() => hideMsg(el), 4000);
    el.closest('.card')?.querySelector('form')?.addEventListener('input', () => hideMsg(el), { once: true });
  }
}

// Wire up the page's .tab buttons: marks the chosen tab active + aria-selected,
// supports Left/Right arrow keys, and calls onSelect(name) with its data-tab value
function initTabs(onSelect) {
  const tabs = [...document.querySelectorAll('.tab')];
  const select = (tab) => {
    tabs.forEach((t) => {
      t.classList.toggle('active', t === tab);
      t.setAttribute('aria-selected', String(t === tab));
    });
    onSelect(tab.dataset.tab);
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      next.focus();
      select(next);
    });
  });
}

function hideMsg(el) {
  el.classList.add('hidden');
}

function toast(text, isError = false) {
  // One shared container so several toasts stack instead of overlapping,
  // and screen readers announce each one (aria-live)
  let stack = document.getElementById('toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toast-stack';
    stack.className = 'toast-stack';
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  if (isError) el.setAttribute('role', 'alert'); // errors are announced immediately
  el.textContent = text;
  stack.appendChild(el);
  // Fade out, then remove (the fallback timer covers reduced motion, where the animation is skipped)
  setTimeout(() => {
    el.classList.add('leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400);
  }, 3000);
}

// After a table is redrawn, the button that was clicked no longer exists, so keyboard focus
// falls back to the top of the page. Put it back near where it was: the first button in the
// same row (rows carry data-id), or else the table's container.
function restoreFocus(container, rowId) {
  const active = document.activeElement;
  // Focus wasn't lost: still on an element that exists and is visible (hidden ones have no offsetParent)
  if (active && active !== document.body && active.isConnected && active.offsetParent !== null) return;
  const row = rowId && container.querySelector(`tr[data-id="${rowId}"]`);
  const target = row?.querySelector('button:not(:disabled)') || container;
  if (target === container && !container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

// Run fn only after calls have stopped for `ms` milliseconds (e.g. while the user is typing)
function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// Read a <form> into a plain object
function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

// Add a Show/Hide button inside every password field on the page
function initPasswordToggles() {
  document.querySelectorAll('input[type="password"]').forEach((input) => {
    const wrap = document.createElement('div');
    wrap.className = 'pw-wrap';
    input.before(wrap);
    wrap.append(input);

    const button = document.createElement('button');
    button.type = 'button'; // never submits the form
    button.className = 'pw-toggle';
    const update = (visible) => {
      input.type = visible ? 'text' : 'password';
      button.textContent = visible ? 'Hide' : 'Show';
      button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    };
    update(false);
    button.addEventListener('click', () => {
      update(input.type === 'password');
      input.focus();
    });
    input.form?.addEventListener('reset', () => update(false)); // hide again after form.reset()
    wrap.append(button);
  });
}

// Disable a button and show a busy label while `fn` runs (prevents double submits).
// Keep only the API call inside `fn`, so code that changes the label afterwards is not overwritten.
// The button keeps its width so neighbouring buttons don't jump: if the busy label doesn't fit,
// it shows a spinner instead (the busy label is still given to screen readers).
async function withBusy(button, busyLabel, fn) {
  const label = button.textContent;
  const width = button.getBoundingClientRect().width;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  if (width) button.style.width = `${width}px`; // 0 when the button isn't visible: nothing to lock
  button.textContent = busyLabel;
  if (button.scrollWidth > button.clientWidth) {
    button.textContent = label;
    button.classList.add('is-busy');
    button.setAttribute('aria-label', busyLabel);
  }
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.removeAttribute('aria-label');
    button.classList.remove('is-busy');
    button.style.width = '';
    button.textContent = label;
  }
}
