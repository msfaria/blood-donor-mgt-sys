// Turns raw CSV rows (from the Google Form export) into clean donor records.
// The form changed once, so the sheet has two column layouts:
//  - current form: values sit under the named headers (Name, Address, Contact No, Gender, Blood Group, Willing...)
//  - older form:   values sit in the unnamed columns after the headers, in this order:
//                  Gender, Name, ID, Contact No, Blood Group, Address, Willing
const { BLOOD_GROUPS, normalizePhone } = require('./helpers');

const NO_ADDRESS = ['none', 'n/a', 'na', '-', "don't want to share", 'don’t want to share'];

function findColumn(header, test) {
  return header.findIndex((h) => test(String(h).trim().toLowerCase()));
}

// "2026/11/27 3:28:59 PM GMT+6" -> Date
function parseTimestamp(text) {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2}):(\d{2}) ?(AM|PM)? ?GMT([+-]\d{1,2})?/i.exec(String(text).trim());
  if (!m) return null;
  let hour = Number(m[4]) % 12;
  if (m[7] && m[7].toUpperCase() === 'PM') hour += 12;
  if (!m[7]) hour = Number(m[4]);
  const offset = Number(m[8] || 0);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], hour - offset, +m[5], +m[6]));
}

function cleanGender(value) {
  const v = String(value).trim().toLowerCase();
  if (v === 'male' || v === 'm') return 'Male';
  if (v === 'female' || v === 'f') return 'Female';
  if (v === 'other') return 'Other';
  return null;
}

function parseDonorRows(rows, district) {
  const header = rows[0] || [];
  const col = {
    timestamp: findColumn(header, (h) => h.includes('timestamp')),
    name: findColumn(header, (h) => h === 'name'),
    address: findColumn(header, (h) => h.includes('address')),
    phone: findColumn(header, (h) => h.includes('contact') || h.includes('phone')),
    gender: findColumn(header, (h) => h.includes('gender')),
    bloodGroup: findColumn(header, (h) => h.includes('blood group')),
    willing: findColumn(header, (h) => h.includes('willing')),
  };
  if (col.name < 0 || col.phone < 0 || col.bloodGroup < 0) {
    throw new Error('CSV must have Name, Contact No and Blood Group columns');
  }
  const o = header.filter((h) => String(h).trim()).length; // start of the older-form columns
  const old = { gender: o, name: o + 1, phone: o + 3, bloodGroup: o + 4, address: o + 5, willing: o + 6 };

  const byPhone = new Map();
  const skipped = [];

  rows.slice(1).forEach((raw, i) => {
    const line = i + 2; // line number in the CSV file
    const row = raw.map((c) => String(c ?? '').trim());
    const get = (index) => (index >= 0 ? row[index] || '' : '');
    const usesNamed = [col.name, col.phone, col.bloodGroup, col.gender].some((c) => get(c));
    const map = usesNamed ? col : old;

    const name = get(map.name);
    const rawPhone = get(map.phone);
    const rawGroup = get(map.bloodGroup);
    if (!name && !rawPhone && !rawGroup) return skipped.push({ line, name: '', reason: 'Empty row' });
    if (!name) return skipped.push({ line, name: '', reason: 'Missing name' });

    const bloodGroup = rawGroup.toUpperCase().replace(/\s/g, '').replace('−', '-');
    if (!BLOOD_GROUPS.includes(bloodGroup)) return skipped.push({ line, name, reason: `Invalid blood group "${rawGroup}"` });

    const phone = normalizePhone(rawPhone);
    if (!phone) return skipped.push({ line, name, reason: `Invalid phone "${rawPhone}"` });

    const gender = cleanGender(get(map.gender));
    if (!gender) return skipped.push({ line, name, reason: 'Missing gender' });

    let area = get(map.address);
    if (NO_ADDRESS.includes(area.toLowerCase())) area = '';

    const record = {
      line,
      name,
      phone,
      gender,
      bloodGroup,
      district,
      area,
      isAvailable: get(map.willing).toLowerCase() !== 'no', // blank counts as willing
      registeredAt: parseTimestamp(get(col.timestamp)),
    };

    const previous = byPhone.get(phone);
    if (previous) skipped.push({ line: previous.line, name: previous.name, reason: `Duplicate phone, kept the later row (line ${line})` });
    byPhone.set(phone, record);
  });

  skipped.sort((a, b) => a.line - b.line);
  return { records: [...byPhone.values()], skipped };
}

module.exports = { parseDonorRows, parseTimestamp };
