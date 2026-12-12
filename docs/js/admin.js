// Admin dashboard: stats, donors, requests, CSV import
requireLogin({ admin: true });

let donors = [];
let requests = [];

fillSelect(document.getElementById('d-group'), BLOOD_GROUPS, 'Any blood group');
fillSelect(document.getElementById('r-status'), ['Pending', 'Accepted', 'Declined', 'Fulfilled'], 'Any status');
fillSelect(document.getElementById('import-district'), DISTRICTS);
document.getElementById('import-district').value = 'Chattogram';

initTabs((name) => {
  ['donors', 'requests', 'import'].forEach((n) => document.getElementById('tab-' + n).classList.toggle('hidden', n !== name));
  // An old import result shouldn't still be there when you come back to import another file
  if (name !== 'import') document.getElementById('import-result').innerHTML = '';
});

// ----- Stats -----
const STAT_VALUES = ['s-donors', 's-available', 's-pending'];

async function loadStats() {
  let s;
  try {
    s = await api('/admin/stats');
  } catch (err) {
    // Show a clear failed state instead of leaving the cards on "..."
    STAT_VALUES.forEach((id) => (document.getElementById(id).textContent = '—'));
    ['s-users', 's-requests'].forEach((id) => (document.getElementById(id).textContent = 'Could not load'));
    throw err; // loadAll() shows the error toast
  }
  STAT_VALUES.forEach((id) => document.getElementById(id).classList.remove('muted'));
  document.getElementById('s-donors').textContent = s.totalDonors;
  document.getElementById('s-users').textContent = `${s.totalUsers} registered users`;
  document.getElementById('s-available').textContent = s.availableDonors;
  document.getElementById('s-pending').textContent = s.pendingRequests;
  document.getElementById('s-requests').textContent =
    `${s.totalRequests} total · ${s.requestsByStatus.Accepted} accepted · ${s.requestsByStatus.Fulfilled} fulfilled`;

  const max = Math.max(1, ...s.byBloodGroup.map((g) => g.total));
  document.getElementById('group-table').innerHTML = s.byBloodGroup
    .map(
      (g) => `
      <tr>
        <td>${bloodBadge(g.group)}</td>
        <td>
          <div class="bar-track" title="${g.group}: ${g.total} donors, ${g.available} available" aria-hidden="true">
            ${
              g.total
                ? `<div class="bar" style="width:${(g.total / max) * 100}%">
                     <div class="bar-available" style="width:${(g.available / g.total) * 100}%"></div>
                   </div>`
                : ''
            }
          </div>
        </td>
        <td>${g.total}</td>
        <td>${g.available}</td>
      </tr>`
    )
    .join('');
}

// ----- Donors -----
async function loadDonors() {
  donors = await api('/admin/donors');
  renderDonors();
}

// Long lists (e.g. after a big CSV import) are drawn 100 rows at a time
const PAGE_SIZE = 100;
let donorLimit = PAGE_SIZE;

function filteredDonors() {
  const text = document.getElementById('d-search').value.trim().toLowerCase();
  const group = document.getElementById('d-group').value;
  const status = document.getElementById('d-status').value;
  return donors.filter(
    (d) =>
      (!group || d.bloodGroup === group) &&
      (!status || d.status.code === status) &&
      (!text || [d.name, d.phone, d.area, d.district].join(' ').toLowerCase().includes(text))
  );
}

function renderDonors() {
  const list = filteredDonors();
  const shown = list.slice(0, donorLimit);
  const filtered = list.length !== donors.length;
  document.getElementById('d-count').textContent =
    `Showing ${shown.length} of ${list.length} ${filtered ? 'matching ' : ''}donors` +
    (filtered ? ` (${donors.length} in total)` : '');
  const more = document.getElementById('d-more');
  more.textContent = `Show ${Math.min(PAGE_SIZE, list.length - shown.length)} more`;
  more.classList.toggle('hidden', shown.length >= list.length);

  document.getElementById('donor-table').innerHTML = shown.length
    ? shown
        .map(
          (d) => `
      <tr data-id="${d._id}">
        <td data-label="Name">${esc(d.name)}${d.email ? `<div class="muted small">${esc(d.email)}</div>` : ''}</td>
        <td data-label="Phone">${esc(d.phone)}</td>
        <td data-label="Blood">${bloodBadge(d.bloodGroup)}</td>
        <td data-label="Gender">${esc(d.gender)}</td>
        <td data-label="Location">${esc(d.district)}${d.area ? `<div class="muted small">${esc(d.area)}</div>` : ''}</td>
        <td data-label="Last donation">${fmtDate(d.lastDonationDate)}</td>
        <td data-label="Status">${donorBadge(d.status)}</td>
        <td><div class="actions">
          <button class="btn btn-sm" onclick="toggleBlock(this, '${d._id}', ${!d.isBlocked})">${d.isBlocked ? 'Unblock' : 'Block'}</button>
          <button class="btn btn-sm btn-danger" onclick="deleteDonor(this, '${d._id}')">Delete</button>
        </div></td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="8" class="empty">No donors found.</td></tr>';
}

// A new filter starts again from the first page. (Reloads after Block/Delete keep the current page.)
function onDonorFilter() {
  donorLimit = PAGE_SIZE;
  renderDonors();
}
// Dropdowns apply at once; the search box waits until typing pauses instead of filtering on every key
['d-group', 'd-status'].forEach((id) => document.getElementById(id).addEventListener('input', onDonorFilter));
document.getElementById('d-search').addEventListener('input', debounce(onDonorFilter, 200));

document.getElementById('d-more').addEventListener('click', () => {
  donorLimit += PAGE_SIZE;
  renderDonors();
  restoreFocus(donorTableBox); // the button hides itself on the last page
});

async function toggleBlock(button, id, block) {
  try {
    const res = await withBusy(button, block ? 'Blocking...' : 'Unblocking...', () =>
      api(`/admin/donors/${id}/block`, { method: 'PATCH', body: { isBlocked: block } })
    );
    toast(res.message);
    await reload(loadStats, loadDonors); // requests are unaffected
    restoreFocus(donorTableBox, id); // onto the same row's new Unblock / Block button
  } catch (err) {
    toast(err.message, true);
  }
}

async function deleteDonor(button, id) {
  if (!confirm('Delete this donor profile and its requests? The user account stays.')) return;
  try {
    await withBusy(button, 'Deleting...', () => api(`/admin/donors/${id}`, { method: 'DELETE' }));
    toast('Donor deleted');
    await loadAll(); // the donor's requests were deleted too
    restoreFocus(donorTableBox);
  } catch (err) {
    toast(err.message, true);
  }
}

// ----- Requests -----
async function loadRequests() {
  requests = await api('/admin/requests');
  renderRequests();
}

function renderRequests() {
  const status = document.getElementById('r-status').value;
  const list = requests.filter((r) => !status || r.status === status);
  document.getElementById('request-table').innerHTML = list.length
    ? list
        .map(
          (r) => `
      <tr data-id="${r._id}">
        <td data-label="Requested">${fmtLocalDate(r.createdAt)}</td>
        <td data-label="Patient">${esc(r.patientName)}</td>
        <td data-label="Blood">${bloodBadge(r.bloodGroup)}</td>
        <td data-label="Units">${r.units}</td>
        <td data-label="Hospital">${esc(r.hospital)}</td>
        <td data-label="Needed by">${neededByCell(r.neededBy, r.status)}</td>
        <td data-label="Requester">${esc(r.requesterName)}<div class="muted small">${esc(r.requesterPhone)}</div></td>
        <td data-label="Donor">${esc(r.donorName)}<div class="muted small">${esc(r.donorPhone)}</div></td>
        <td data-label="Status">${requestBadge(r.status)}</td>
        <td><button class="btn btn-sm btn-danger" onclick="deleteRequest(this, '${r._id}')">Delete</button></td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="10" class="empty">No requests found.</td></tr>';
}

document.getElementById('r-status').addEventListener('input', renderRequests);

async function deleteRequest(button, id) {
  if (!confirm('Delete this request?')) return;
  try {
    await withBusy(button, 'Deleting...', () => api(`/admin/requests/${id}`, { method: 'DELETE' }));
    toast('Request deleted');
    await reload(loadStats, loadRequests); // donors are unaffected
    restoreFocus(requestTableBox);
  } catch (err) {
    toast(err.message, true);
  }
}

// ----- CSV import -----
// Minimal CSV parser (handles quoted fields, commas and line breaks inside quotes)
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((cell) => cell.trim()));
}

document.getElementById('import-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = document.getElementById('csv-file').files[0];
  const result = document.getElementById('import-result');
  const button = e.target.querySelector('button');
  result.innerHTML = '<p class="muted">Importing...</p>';
  try {
    const r = await withBusy(button, 'Importing...', async () => {
      const rows = parseCSV(await file.text());
      const district = document.getElementById('import-district').value;
      return api('/admin/import', { method: 'POST', body: { rows, district } });
    });
    result.innerHTML = `
      <div class="msg msg-success" role="status">Import finished: ${r.created} added, ${r.updated} updated, ${r.skipped.length} rows skipped.</div>
      ${
        r.skipped.length
          ? `<h3>Skipped rows</h3>
             <div class="table-wrap"><table class="compact">
               <thead><tr><th>CSV line</th><th>Name</th><th>Reason</th></tr></thead>
               <tbody>${r.skipped.map((s) => `<tr><td>${s.line}</td><td>${esc(s.name) || '-'}</td><td>${esc(s.reason)}</td></tr>`).join('')}</tbody>
             </table></div>
             <p class="muted small">Fix these rows in the CSV and import again. Already imported donors will just be updated.</p>`
          : ''
      }`;
    // Clear the chosen file so the same file isn't imported twice by accident.
    // (Not form.reset(): that would also change the district back to the first one in the list.)
    document.getElementById('csv-file').value = '';
    loadAll();
  } catch (err) {
    result.innerHTML = `<div class="msg msg-error" role="alert">${esc(err.message)}</div>`;
  }
});

// Containers that get keyboard focus back after their table is redrawn
const donorTableBox = document.getElementById('donor-table').closest('.table-scroll');
const requestTableBox = document.getElementById('request-table').closest('.table-scroll');

// Reload only the given parts of the dashboard (each loader fetches and draws one part),
// so an action doesn't refetch everything
function reload(...loaders) {
  return Promise.all(loaders.map((load) => load())).catch((err) => {
    toast(err.message, true);
    // Don't leave tables stuck on "Loading..." if a call failed
    document.querySelectorAll('td.empty.loading').forEach((td) => {
      td.classList.remove('loading');
      td.textContent = 'Could not load data. Try Refresh.';
    });
  });
}

function loadAll() {
  return reload(loadStats, loadDonors, loadRequests);
}

loadAll();
