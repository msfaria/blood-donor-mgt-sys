// Find Donors page
requireLogin();

const filters = document.getElementById('filters');
const results = document.getElementById('results');
const dialog = document.getElementById('request-dialog');
const requestForm = document.getElementById('request-form');
const requestMsg = document.getElementById('request-msg');
let donors = [];

fillSelect(document.getElementById('f-group'), BLOOD_GROUPS, 'Any blood group');
fillSelect(document.getElementById('f-district'), DISTRICTS, 'Any district');
document.getElementById('neededBy').min = localToday(); // local date, so "yesterday" can't be picked before 6 AM

async function search() {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(formData(filters))) if (value) params.set(key, value);
  results.innerHTML = '<tr><td colspan="8" class="empty">Searching...</td></tr>';
  try {
    donors = await api('/donors?' + params);
    render();
  } catch (err) {
    results.innerHTML = `<tr><td colspan="8" class="empty">${esc(err.message)}</td></tr>`;
  }
}

function render() {
  document.getElementById('result-count').textContent = `${donors.length} donor${donors.length === 1 ? '' : 's'} found`;
  if (!donors.length) {
    results.innerHTML = '<tr><td colspan="8" class="empty">No donors match these filters.</td></tr>';
    return;
  }
  results.innerHTML = donors
    .map(
      (d, i) => `
      <tr>
        <td data-label="Name">${esc(d.name)}</td>
        <td data-label="Blood">${bloodBadge(d.bloodGroup)}</td>
        <td data-label="Gender">${esc(d.gender)}</td>
        <td data-label="District">${esc(d.district)}</td>
        <td data-label="Area">${esc(d.area) || '<span class="muted">-</span>'}</td>
        <td data-label="Phone" class="muted">${esc(d.phone)}</td>
        <td data-label="Status">${donorBadge(d.status)}</td>
        <td>${d.status.eligible ? `<button class="btn btn-sm btn-primary" onclick="openRequest(${i})">Request</button>` : ''}</td>
      </tr>`
    )
    .join('');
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
    await withBusy(button, 'Sending...', () => api('/requests', { method: 'POST', body: formData(requestForm) }));
    dialog.close();
    toast('Request sent. Track it under Requests.');
  } catch (err) {
    showMsg(requestMsg, err.message);
  }
});

search();
