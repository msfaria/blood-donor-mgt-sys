// Find Donors page
requireLogin();

const filters = document.getElementById('filters');
const results = document.getElementById('results');
const dialog = document.getElementById('request-dialog');
const requestForm = document.getElementById('request-form');
const requestMsg = document.getElementById('request-msg');
let donors = [];
let requestedIds = new Set(); // donors I already have an open (Pending/Accepted) request with

// The server refuses a second open request to the same donor, so mark those rows "Requested"
async function loadRequested() {
  try {
    const sent = await api('/requests/sent');
    requestedIds = new Set(sent.filter((r) => r.donorId && isOpenRequest(r.status)).map((r) => String(r.donorId)));
  } catch {
    // Not critical: rows then show the Request button as before
  }
}
const requestedReady = loadRequested(); // started once, in parallel with the first search

// New users land here after registering; invite them to become donors if they aren't yet.
// Hidden for good once they close it (remembered in this browser).
const INVITE_KEY = 'hideBecomeDonor';
async function inviteToDonate() {
  if (localStorage.getItem(INVITE_KEY)) return;
  try {
    const me = await api('/donors/me'); // null when there's no donor profile
    if (!me) document.getElementById('become-donor').classList.remove('hidden');
  } catch {
    // Only an invitation: say nothing if it can't be checked
  }
}
document.getElementById('become-donor-close').addEventListener('click', () => {
  localStorage.setItem(INVITE_KEY, '1');
  document.getElementById('become-donor').classList.add('hidden');
});
inviteToDonate();

fillSelect(document.getElementById('f-group'), BLOOD_GROUPS, 'Any blood group');
fillSelect(document.getElementById('f-district'), DISTRICTS, 'Any district');
document.getElementById('neededBy').min = localToday(); // local date, so "yesterday" can't be picked before 6 AM

const searchButton = filters.querySelector('.btn-primary');
let searchSeq = 0; // number of the newest search; responses from older searches are ignored

async function search() {
  const seq = ++searchSeq;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(formData(filters))) if (value) params.set(key, value);
  results.innerHTML = '<tr><td colspan="7" class="empty loading">Searching...</td></tr>';
  searchButton.disabled = true;
  searchButton.textContent = 'Searching...';
  try {
    const list = await api('/donors?' + params);
    await requestedReady;
    if (seq !== searchSeq) return; // a newer search started meanwhile: drop this stale result
    donors = list;
    render();
  } catch (err) {
    if (seq === searchSeq) results.innerHTML = `<tr><td colspan="7" class="empty">${esc(err.message)}</td></tr>`;
  } finally {
    // Only the newest search restores the button (overlapping searches would otherwise fight over it)
    if (seq === searchSeq) {
      searchButton.disabled = false;
      searchButton.textContent = 'Search';
    }
  }
}

// Apply filters as soon as they change; the area box waits until typing pauses
['f-group', 'f-district', 'f-all'].forEach((id) => document.getElementById(id).addEventListener('change', search));
document.getElementById('f-area').addEventListener('input', debounce(search, 300));

// The server returns at most this many donors per search (backend/src/routes/donors.js)
const SEARCH_LIMIT = 300;

function render() {
  const capped = donors.length >= SEARCH_LIMIT;
  document.getElementById('result-count').textContent = capped
    ? `Showing the first ${SEARCH_LIMIT} donors`
    : `${donors.length} donor${donors.length === 1 ? '' : 's'} found`;
  const note = document.getElementById('result-note');
  note.textContent = 'There may be more. Choose a blood group, district or area to narrow the results.';
  note.classList.toggle('hidden', !capped);

  if (!donors.length) {
    results.innerHTML = `<tr><td colspan="7" class="empty">${emptyMessage()}</td></tr>`;
    return;
  }
  results.innerHTML = donors
    .map(
      (d, i) => `
      <tr>
        <td data-label="Name">${esc(d.name)}<div class="muted small">${esc(d.phone)}</div></td>
        <td data-label="Blood">${bloodBadge(d.bloodGroup)}</td>
        <td data-label="Gender">${esc(d.gender)}</td>
        <td data-label="District">${esc(d.district)}</td>
        <td data-label="Area">${esc(d.area) || '<span class="muted">-</span>'}</td>
        <td data-label="Status">${donorBadge(d.status)}</td>
        <td>${actionCell(d, i)}</td>
      </tr>`
    )
    .join('');
}

// Say why nothing matched and offer the next step
function emptyMessage() {
  const f = formData(filters);
  const hasFilters = Boolean(f.bloodGroup || f.district || f.area);
  let text = f.includeUnavailable
    ? 'No donors match these filters.'
    : 'No available donors match these filters. Tick "Also show unavailable donors" to include donors who are resting or switched off.';
  if (hasFilters) text += '<div class="empty-actions"><button type="button" class="btn btn-sm" onclick="clearFilters()">Clear filters</button></div>';
  return text;
}

function clearFilters() {
  filters.reset();
  search();
}

function actionCell(d, i) {
  if (requestedIds.has(String(d._id))) {
    return '<span class="badge st-Pending" title="You already have an open request with this donor. See Requests.">Requested</span>';
  }
  return d.status.eligible ? `<button class="btn btn-sm btn-primary" onclick="openRequest(${i})">Request</button>` : '';
}

function openRequest(index) {
  const donor = donors[index];
  requestForm.reset();
  hideMsg(requestMsg);
  requestForm.donorId.value = donor._id;
  document.getElementById('request-group').value = donor.bloodGroup;
  document.getElementById('request-donor').textContent = `To ${donor.name} (${donor.district}${donor.area ? ', ' + donor.area : ''})`;
  dialog.showModal();
}

filters.addEventListener('submit', (e) => {
  e.preventDefault();
  search();
});

requestForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = requestForm.querySelector('.btn-primary');
  try {
    const body = formData(requestForm);
    await withBusy(button, 'Sending...', () => api('/requests', { method: 'POST', body }));
    dialog.close();
    requestedIds.add(String(body.donorId));
    render(); // that donor's row now shows "Requested"
    toast('Request sent. Track it under Requests.');
  } catch (err) {
    showMsg(requestMsg, err.message);
  }
});

search();
