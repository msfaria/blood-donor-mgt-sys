const router = require('express').Router();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Donor = require('../models/Donor');
const BloodRequest = require('../models/BloodRequest');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { BLOOD_GROUPS, donorStatus, eligibilityCutoff } = require('../utils/helpers');
const { parseDonorRows } = require('../utils/importDonors');

router.use(requireAuth, requireAdmin);

const eligibleFilter = () => ({
  isBlocked: false,
  isAvailable: true,
  $or: [{ lastDonationDate: null }, { lastDonationDate: { $lte: eligibilityCutoff() } }],
});

router.get('/stats', async (req, res) => {
  const [totals, available, requestCounts, totalUsers] = await Promise.all([
    Donor.aggregate([{ $group: { _id: '$bloodGroup', count: { $sum: 1 } } }]),
    Donor.aggregate([{ $match: eligibleFilter() }, { $group: { _id: '$bloodGroup', count: { $sum: 1 } } }]),
    BloodRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.countDocuments(),
  ]);
  const lookup = (list, key) => list.find((x) => x._id === key)?.count || 0;
  const byBloodGroup = BLOOD_GROUPS.map((group) => ({ group, total: lookup(totals, group), available: lookup(available, group) }));
  const requestsByStatus = Object.fromEntries(BloodRequest.STATUSES.map((s) => [s, lookup(requestCounts, s)]));

  res.json({
    totalUsers,
    totalDonors: byBloodGroup.reduce((sum, g) => sum + g.total, 0),
    availableDonors: byBloodGroup.reduce((sum, g) => sum + g.available, 0),
    pendingRequests: requestsByStatus.Pending,
    totalRequests: Object.values(requestsByStatus).reduce((a, b) => a + b, 0),
    byBloodGroup,
    requestsByStatus,
  });
});

router.get('/donors', async (req, res) => {
  const donors = await Donor.find().populate('userId', 'name phone email').sort({ createdAt: -1 });
  res.json(
    donors.map((d) => ({
      _id: d._id,
      name: d.userId?.name || '(deleted user)',
      phone: d.userId?.phone || '',
      email: d.userId?.email || '',
      bloodGroup: d.bloodGroup,
      gender: d.gender,
      district: d.district,
      area: d.area,
      lastDonationDate: d.lastDonationDate,
      isAvailable: d.isAvailable,
      isBlocked: d.isBlocked,
      createdAt: d.createdAt,
      status: donorStatus(d),
    }))
  );
});

router.patch('/donors/:id/block', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid donor' });
  const donor = await Donor.findByIdAndUpdate(req.params.id, { isBlocked: Boolean(req.body.isBlocked) }, { new: true });
  if (!donor) return res.status(404).json({ message: 'Donor not found' });
  res.json({ message: donor.isBlocked ? 'Donor blocked' : 'Donor unblocked' });
});

router.delete('/donors/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid donor' });
  const donor = await Donor.findByIdAndDelete(req.params.id);
  if (!donor) return res.status(404).json({ message: 'Donor not found' });
  await BloodRequest.deleteMany({ donorId: donor._id });
  res.json({ message: 'Donor profile deleted' });
});

router.get('/requests', async (req, res) => {
  const list = await BloodRequest.find()
    .populate('requesterId', 'name phone')
    .populate({ path: 'donorId', populate: { path: 'userId', select: 'name phone' } })
    .sort({ createdAt: -1 });
  res.json(
    list.map((r) => ({
      _id: r._id,
      patientName: r.patientName,
      bloodGroup: r.bloodGroup,
      units: r.units,
      hospital: r.hospital,
      neededBy: r.neededBy,
      status: r.status,
      createdAt: r.createdAt,
      requesterName: r.requesterId?.name || '(deleted)',
      requesterPhone: r.requesterId?.phone || '',
      donorName: r.donorId?.userId?.name || '(deleted)',
      donorPhone: r.donorId?.userId?.phone || '',
    }))
  );
});

router.delete('/requests/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid request' });
  const request = await BloodRequest.findByIdAndDelete(req.params.id);
  if (!request) return res.status(404).json({ message: 'Request not found' });
  res.json({ message: 'Request deleted' });
});

// Import donors from the CSV export. Body: { rows: string[][], district }
// Matches people by phone, so importing the same file again updates instead of duplicating.
router.post('/import', async (req, res) => {
  const { rows, district } = req.body;
  if (!Array.isArray(rows) || rows.length < 2) return res.status(400).json({ message: 'The CSV has no data rows' });
  if (!district) return res.status(400).json({ message: 'Choose a district' });

  let parsed;
  try {
    parsed = parseDonorRows(rows, district);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }

  const defaultHash = await bcrypt.hash(process.env.IMPORT_DEFAULT_PASSWORD || 'donor123', 10);
  let created = 0;
  let updated = 0;

  for (const r of parsed.records) {
    const registeredAt = r.registeredAt || new Date();
    let user = await User.findOne({ phone: r.phone });
    if (user) {
      user.name = r.name;
      await user.save();
    } else {
      user = new User({ name: r.name, phone: r.phone, passwordHash: defaultHash, createdAt: registeredAt });
      await user.save({ timestamps: false });
    }

    const donor = await Donor.findOne({ userId: user._id });
    if (donor) {
      // Only profile details are refreshed; availability, block and last donation stay as they are in the app
      Object.assign(donor, { bloodGroup: r.bloodGroup, gender: r.gender, district: r.district, area: r.area });
      await donor.save();
      updated++;
    } else {
      const fresh = new Donor({
        userId: user._id,
        bloodGroup: r.bloodGroup,
        gender: r.gender,
        district: r.district,
        area: r.area,
        isAvailable: r.isAvailable,
        createdAt: registeredAt,
        updatedAt: registeredAt,
      });
      await fresh.save({ timestamps: false });
      created++;
    }
  }

  res.json({ created, updated, skipped: parsed.skipped });
});

module.exports = router;
