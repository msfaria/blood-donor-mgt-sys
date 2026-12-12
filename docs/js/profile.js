// My Profile page: donor profile (create/update/delete, availability) + account
requireLogin();

const donorForm = document.getElementById('donor-form');
const donorMsg = document.getElementById('donor-msg');
const toggle = document.getElementById('available-toggle');
let donor = null;

fillSelect(donorForm.bloodGroup, BLOOD_GROUPS, 'Choose...');
fillSelect(donorForm.gender, ['Male', 'Female', 'Other'], 'Choose...');
fillSelect(donorForm.district, DISTRICTS, 'Choose...');
donorForm.lastDonationDate.max = new Date().toISOString().slice(0, 10);
initPasswordToggles();

function showDonor() {
  const has = Boolean(donor);
  document.getElementById('no-profile').classList.toggle('hidden', has);
  document.getElementById('donor-status').classList.toggle('hidden', !has);
  document.getElementById('donor-delete').classList.toggle('hidden', !has);
  document.getElementById('donor-submit').textContent = has ? 'Save changes' : 'Register as donor';
  if (!has) return;

  donorForm.bloodGroup.value = donor.bloodGroup;
  donorForm.gender.value = donor.gender;
  donorForm.district.value = donor.district;
  donorForm.area.value = donor.area || '';
  donorForm.lastDonationDate.value = isoDate(donor.lastDonationDate);
  toggle.checked = donor.isAvailable;
  toggle.disabled = donor.isBlocked;

  document.getElementById('status-badge').innerHTML = donorBadge(donor.status);
  const notes = {
    available: 'You appear in donor search.',
    off: 'You switched availability off, so you are hidden from search.',
    resting: `You donated in the last 90 days. You will appear in search again from ${fmtDate(donor.status.eligibleFrom)}.`,
    blocked: 'Your donor profile was blocked by the admin. Please contact the admin.',
  };
  document.getElementById('status-note').textContent = notes[donor.status.code];
}

// The forms stay disabled until their data has loaded. Otherwise a slow (sleeping) server
// shows an existing donor an empty "Register as donor" form, and submitting it fails.
async function loadDonor() {
  try {
    donor = await api('/donors/me');
    showDonor();
    document.getElementById('donor-fields').disabled = false;
  } catch (err) {
    // Stay disabled: we don't know whether a profile exists, so saving could go wrong
    showMsg(donorMsg, `${err.message} Reload the page to try again.`);
  } finally {
    document.getElementById('donor-loading').classList.add('hidden');
  }
}

donorForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideMsg(donorMsg);
  try {
    // showDonor() runs after withBusy so its "Save changes" label is not reverted
    donor = await withBusy(document.getElementById('donor-submit'), 'Saving...', () =>
      api('/donors/me', { method: donor ? 'PUT' : 'POST', body: formData(donorForm) })
    );
    showDonor();
    toast('Donor profile saved');
  } catch (err) {
    showMsg(donorMsg, err.message);
  }
});

toggle.addEventListener('change', async () => {
  const wanted = toggle.checked;
  // Locked while saving: quick repeated clicks could finish out of order and leave
  // the switch showing a different value from the one actually saved
  toggle.disabled = true;
  try {
    donor = await api('/donors/me/availability', { method: 'PATCH', body: { isAvailable: wanted } });
    showDonor();
    toast(wanted ? 'You are available' : 'You are now unavailable');
  } catch (err) {
    toggle.checked = !wanted;
    toast(err.message, true);
  } finally {
    toggle.disabled = Boolean(donor?.isBlocked); // blocked donors can't change it at all
  }
});

document.getElementById('donor-delete').addEventListener('click', async (e) => {
  if (!confirm('Delete your donor profile? Requests sent to you will also be removed.')) return;
  try {
    await withBusy(e.currentTarget, 'Deleting...', () => api('/donors/me', { method: 'DELETE' }));
    donor = null;
    donorForm.reset();
    showDonor();
    refreshNavBadge(); // requests sent to this donor were removed too
    toast('Donor profile deleted');
  } catch (err) {
    toast(err.message, true);
  }
});

// ----- Account -----
const accountForm = document.getElementById('account-form');
const accountMsg = document.getElementById('account-msg');

async function loadAccount() {
  try {
    const user = await api('/auth/me');
    accountForm.name.value = user.name;
    accountForm.phone.value = user.phone;
    accountForm.email.value = user.email || '';
    document.getElementById('account-fields').disabled = false;
  } catch (err) {
    showMsg(accountMsg, `${err.message} Reload the page to try again.`);
  } finally {
    document.getElementById('account-loading').classList.add('hidden');
  }
}

accountForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const user = await withBusy(accountForm.querySelector('.btn'), 'Saving...', () =>
      api('/auth/me', { method: 'PUT', body: formData(accountForm) })
    );
    session.save(null, user);
    renderNav(user);
    showMsg(accountMsg, 'Account saved', 'success');
  } catch (err) {
    showMsg(accountMsg, err.message);
  }
});

const passwordForm = document.getElementById('password-form');
const passwordMsg = document.getElementById('password-msg');
passwordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await withBusy(passwordForm.querySelector('.btn'), 'Changing...', () =>
      api('/auth/password', { method: 'PATCH', body: formData(passwordForm) })
    );
    passwordForm.reset();
    showMsg(passwordMsg, 'Password changed', 'success');
  } catch (err) {
    showMsg(passwordMsg, err.message);
  }
});

loadDonor();
loadAccount();
