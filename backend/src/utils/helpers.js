const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const REST_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

// Midnight (UTC) of today
function today() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// Donors who last donated on/before this date may donate again
function eligibilityCutoff() {
  return new Date(today().getTime() - REST_DAYS * DAY_MS);
}

// Computed status of a donor profile (never stored)
function donorStatus(donor) {
  if (donor.isBlocked) return { code: 'blocked', label: 'Blocked', eligible: false };
  if (donor.lastDonationDate && donor.lastDonationDate > eligibilityCutoff()) {
    const from = new Date(donor.lastDonationDate.getTime() + REST_DAYS * DAY_MS);
    return { code: 'resting', label: 'Unavailable', eligibleFrom: from, eligible: false };
  }
  if (!donor.isAvailable) return { code: 'off', label: 'Not available', eligible: false };
  return { code: 'available', label: 'Available', eligible: true };
}

// "01712345678" -> "017******78"
function maskPhone(phone) {
  if (!phone) return '';
  return phone.slice(0, 3) + '*'.repeat(Math.max(phone.length - 5, 0)) + phone.slice(-2);
}

// Accepts "+8801712345678", "01712-345678", etc. Returns "01712345678" or null.
function normalizePhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('880')) digits = digits.slice(2);
  return /^01\d{9}$/.test(digits) ? digits : null;
}

function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { BLOOD_GROUPS, REST_DAYS, today, eligibilityCutoff, donorStatus, maskPhone, normalizePhone, escapeRegex };
