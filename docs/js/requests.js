// Requests page: received (donor side) and sent (requester side)
requireLogin();

const receivedBody = document.getElementById('received');
const sentBody = document.getElementById('sent');

document.querySelectorAll('.tab').forEach((tab) =>
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
    document.getElementById('tab-received').classList.toggle('hidden', tab.dataset.tab !== 'received');
    document.getElementById('tab-sent').classList.toggle('hidden', tab.dataset.tab !== 'sent');
  })
);

function commonCells(r) {
  return `
    <td>${fmtDate(r.createdAt)}</td>
    <td>${esc(r.patientName)}</td>
    <td>${bloodBadge(r.bloodGroup)}</td>
    <td>${r.units}</td>
    <td>${esc(r.hospital)}</td>
    <td>${fmtDate(r.neededBy)}</td>`;
}

function person(name, phone) {
  return `${esc(name)}<div class="muted small">${esc(phone)}</div>`;
}

async function loadReceived() {
  try {
    const list = await api('/requests/received');
    receivedBody.innerHTML = list.length
      ? list
          .map(
            (r) => `
        <tr>
          ${commonCells(r)}
          <td>${person(r.requesterName, r.requesterPhone)}</td>
          <td>${requestBadge(r.status)}</td>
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
    const list = await api('/requests/sent');
    sentBody.innerHTML = list.length
      ? list
          .map((r) => {
            let action = '';
            if (r.status === 'Accepted') action = `<button class="btn btn-sm btn-primary" onclick="setStatus(this,'${r._id}','Fulfilled')">Mark fulfilled</button>`;
            if (r.status === 'Pending') action = `<button class="btn btn-sm btn-danger" onclick="removeRequest(this,'${r._id}','Cancel this request?')">Cancel</button>`;
            if (r.status === 'Declined') action = `<button class="btn btn-sm" onclick="removeRequest(this,'${r._id}','Remove this declined request?')">Remove</button>`;
            return `
        <tr>
          ${commonCells(r)}
          <td>${person(r.donorName, r.donorPhone)}</td>
          <td>${requestBadge(r.status)}</td>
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
    await withBusy(button, BUSY_LABELS[status], () => api(`/requests/${id}/status`, { method: 'PATCH', body: { status } }));
    toast(`Request ${status.toLowerCase()}`);
    loadReceived();
    loadSent();
  } catch (err) {
    toast(err.message, true);
  }
}

async function removeRequest(button, id, question) {
  if (!confirm(question)) return;
  try {
    await withBusy(button, 'Removing...', () => api(`/requests/${id}`, { method: 'DELETE' }));
    toast('Request removed');
    loadSent();
  } catch (err) {
    toast(err.message, true);
  }
}

loadReceived();
loadSent();
