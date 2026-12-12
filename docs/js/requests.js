// Requests page: received (donor side) and sent (requester side)
requireLogin({ navCount: false }); // loadReceived() updates the nav count from its own list

const receivedBody = document.getElementById('received');
const sentBody = document.getElementById('sent');

initTabs((name) =>
  ['received', 'sent'].forEach((n) => document.getElementById('tab-' + n).classList.toggle('hidden', n !== name))
);

function commonCells(r) {
  return `
    <td data-label="Requested">${fmtLocalDate(r.createdAt)}</td>
    <td data-label="Patient">${esc(r.patientName)}</td>
    <td data-label="Blood">${bloodBadge(r.bloodGroup)}</td>
    <td data-label="Units">${r.units}</td>
    <td data-label="Hospital">${esc(r.hospital)}</td>
    <td data-label="Needed by">${neededByCell(r.neededBy, r.status)}</td>`;
}

// Open requests first, the most urgent "Needed by" at the top; the rest keep the server's order
function byUrgency(list) {
  return [...list].sort((a, b) => {
    const openA = isOpenRequest(a.status);
    const openB = isOpenRequest(b.status);
    if (openA !== openB) return openA ? -1 : 1;
    return openA ? new Date(a.neededBy) - new Date(b.neededBy) : 0;
  });
}

// Number of requests shown on each tab, so you can see the other tab's count without opening it
function showTabCount(id, count) {
  const el = document.getElementById(id);
  el.textContent = count;
  el.classList.toggle('hidden', count === 0);
}

function person(name, phone) {
  return `${esc(name)}<div class="muted small">${esc(phone)}</div>`;
}

async function loadReceived() {
  try {
    const list = byUrgency(await api('/requests/received'));
    refreshNavBadge(list); // runs on page load and again after every Accept / Decline
    showTabCount('count-received', list.length);
    receivedBody.innerHTML = list.length
      ? list
          .map(
            (r) => `
        <tr data-id="${r._id}">
          ${commonCells(r)}
          <td data-label="Requester">${person(r.requesterName, r.requesterPhone)}</td>
          <td data-label="Status">${requestBadge(r.status)}</td>
          <td>${
            r.status === 'Pending'
              ? `<div class="actions">
                   <button class="btn btn-sm btn-primary" onclick="setStatus(this,'${r._id}','Accepted')">Accept</button>
                   <button class="btn btn-sm" onclick="setStatus(this,'${r._id}','Declined')">Decline</button>
                 </div>`
              : ''
          }</td>
        </tr>`
          )
          .join('')
      : '<tr><td colspan="9" class="empty">No requests received yet.</td></tr>';
  } catch (err) {
    receivedBody.innerHTML = `<tr><td colspan="9" class="empty">${esc(err.message)}</td></tr>`;
  }
}

async function loadSent() {
  try {
    const list = byUrgency(await api('/requests/sent'));
    showTabCount('count-sent', list.length);
    sentBody.innerHTML = list.length
      ? list
          .map((r) => {
            let action = '';
            if (r.status === 'Accepted') action = `<button class="btn btn-sm btn-primary" onclick="setStatus(this,'${r._id}','Fulfilled')">Mark fulfilled</button>`;
            if (r.status === 'Pending') action = `<button class="btn btn-sm btn-danger" onclick="removeRequest(this,'${r._id}','Cancel this request?')">Cancel</button>`;
            if (r.status === 'Declined') action = `<button class="btn btn-sm" onclick="removeRequest(this,'${r._id}','Remove this declined request?')">Remove</button>`;
            return `
        <tr data-id="${r._id}">
          ${commonCells(r)}
          <td data-label="Donor">${person(r.donorName, r.donorPhone)}</td>
          <td data-label="Status">${requestBadge(r.status)}</td>
          <td>${action}</td>
        </tr>`;
          })
          .join('')
      : '<tr><td colspan="9" class="empty">You have not sent any requests. Use Find Donors to send one.</td></tr>';
  } catch (err) {
    sentBody.innerHTML = `<tr><td colspan="9" class="empty">${esc(err.message)}</td></tr>`;
  }
}

const BUSY_LABELS = { Accepted: 'Accepting...', Declined: 'Declining...', Fulfilled: 'Saving...' };

async function setStatus(button, id, status) {
  if (status === 'Fulfilled' && !confirm("Mark as fulfilled? The donor's last donation date will be set to today.")) return;
  try {
    const box = button.closest('.table-wrap');
    await withBusy(button, BUSY_LABELS[status], () => api(`/requests/${id}/status`, { method: 'PATCH', body: { status } }));
    toast(`Request ${status.toLowerCase()}`);
    // Accept / Decline only change the Received list; Mark fulfilled only changes the Sent list
    await (status === 'Fulfilled' ? loadSent() : loadReceived());
    restoreFocus(box, id);
  } catch (err) {
    toast(err.message, true);
  }
}

async function removeRequest(button, id, question) {
  if (!confirm(question)) return;
  try {
    const box = button.closest('.table-wrap');
    await withBusy(button, 'Removing...', () => api(`/requests/${id}`, { method: 'DELETE' }));
    toast('Request removed');
    await loadSent();
    restoreFocus(box);
  } catch (err) {
    toast(err.message, true);
  }
}

loadReceived();
loadSent();
