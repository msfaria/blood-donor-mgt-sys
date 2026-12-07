const router = require('express').Router();
const mongoose = require('mongoose');
const BloodRequest = require('../models/BloodRequest');
const Donor = require('../models/Donor');
const { requireAuth } = require('../middleware/auth');
const { donorStatus, maskPhone, today } = require('../utils/helpers');

router.use(requireAuth);

const SHOW_PHONE = ['Accepted', 'Fulfilled'];

// Send a request to a donor
router.post('/', async (req, res) => {
  const { donorId, patientName, units, hospital, neededBy } = req.body;
  if (!mongoose.isValidObjectId(donorId)) return res.status(400).json({ message: 'Invalid donor' });
  if (!patientName || !hospital || !neededBy) return res.status(400).json({ message: 'Fill in all fields' });

  const unitCount = Number(units);
  if (!Number.isInteger(unitCount) || unitCount < 1 || unitCount > 10) return res.status(400).json({ message: 'Units must be 1 to 10' });

  const neededDate = new Date(neededBy);
  if (isNaN(neededDate) || neededDate < today()) return res.status(400).json({ message: 'Needed-by date must be today or later' });

  const donor = await Donor.findById(donorId);
  if (!donor) return res.status(404).json({ message: 'Donor not found' });
  if (String(donor.userId) === req.user.id) return res.status(400).json({ message: 'You cannot send a request to yourself' });
  if (!donorStatus(donor).eligible) return res.status(400).json({ message: 'This donor is not available right now' });

  const open = await BloodRequest.exists({ requesterId: req.user.id, donorId, status: { $in: ['Pending', 'Accepted'] } });
  if (open) return res.status(409).json({ message: 'You already have an open request with this donor' });

  const request = await BloodRequest.create({
    requesterId: req.user.id,
    donorId,
    patientName,
    bloodGroup: donor.bloodGroup, // always matches the donor
    units: unitCount,
    hospital,
    neededBy: neededDate,
  });
  res.status(201).json(request);
});

// Requests I sent
router.get('/sent', async (req, res) => {
  const list = await BloodRequest.find({ requesterId: req.user.id })
    .populate({ path: 'donorId', populate: { path: 'userId', select: 'name phone' } })
    .sort({ createdAt: -1 });
  res.json(
    list.map((r) => {
      const user = r.donorId?.userId;
      return {
        ...r.toObject(),
        donorId: r.donorId?._id,
        donorName: user?.name || '(deleted)',
        donorPhone: user ? (SHOW_PHONE.includes(r.status) ? user.phone : maskPhone(user.phone)) : '',
      };
    })
  );
});

// Requests sent to me (as a donor)
router.get('/received', async (req, res) => {
  const donor = await Donor.findOne({ userId: req.user.id });
  if (!donor) return res.json([]);
  const list = await BloodRequest.find({ donorId: donor._id }).populate('requesterId', 'name phone').sort({ createdAt: -1 });
  res.json(
    list.map((r) => ({
      ...r.toObject(),
      requesterId: r.requesterId?._id,
      requesterName: r.requesterId?.name || '(deleted)',
      requesterPhone: r.requesterId?.phone || '',
    }))
  );
});

// Donor: Pending -> Accepted/Declined. Requester: Accepted -> Fulfilled.
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid request' });
  const request = await BloodRequest.findById(req.params.id);
  if (!request) return res.status(404).json({ message: 'Request not found' });
  const donor = await Donor.findById(request.donorId);

  if (status === 'Accepted' || status === 'Declined') {
    if (!donor || String(donor.userId) !== req.user.id) return res.status(403).json({ message: 'Only the donor can do this' });
    if (request.status !== 'Pending') return res.status(400).json({ message: 'Only pending requests can be answered' });
  } else if (status === 'Fulfilled') {
    if (String(request.requesterId) !== req.user.id) return res.status(403).json({ message: 'Only the requester can do this' });
    if (request.status !== 'Accepted') return res.status(400).json({ message: 'Only accepted requests can be fulfilled' });
    if (donor) {
      donor.lastDonationDate = today(); // donor drops out of search for 90 days
      await donor.save();
    }
  } else {
    return res.status(400).json({ message: 'Invalid status' });
  }

  request.status = status;
  await request.save();
  res.json(request);
});

// Requester cancels a Pending request or removes a Declined one
router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid request' });
  const request = await BloodRequest.findById(req.params.id);
  if (!request) return res.status(404).json({ message: 'Request not found' });
  if (String(request.requesterId) !== req.user.id) return res.status(403).json({ message: 'Only the requester can do this' });
  if (!['Pending', 'Declined'].includes(request.status)) return res.status(400).json({ message: 'Only pending or declined requests can be removed' });
  await request.deleteOne();
  res.json({ message: 'Request removed' });
});

module.exports = router;
