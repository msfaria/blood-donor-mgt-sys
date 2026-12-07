const router = require('express').Router();
const Donor = require('../models/Donor');
const BloodRequest = require('../models/BloodRequest');
const { requireAuth } = require('../middleware/auth');
const { BLOOD_GROUPS, eligibilityCutoff, donorStatus, maskPhone, escapeRegex } = require('../utils/helpers');

router.use(requireAuth);

function profileFields(body) {
  return {
    bloodGroup: body.bloodGroup,
    gender: body.gender,
    district: body.district,
    area: body.area || '',
    lastDonationDate: body.lastDonationDate ? new Date(body.lastDonationDate) : null,
  };
}

function validate(fields) {
  if (!BLOOD_GROUPS.includes(fields.bloodGroup)) return 'Choose a valid blood group';
  if (!['Male', 'Female', 'Other'].includes(fields.gender)) return 'Choose a gender';
  if (!fields.district) return 'Choose a district';
  if (fields.lastDonationDate && fields.lastDonationDate > new Date()) return 'Last donation date cannot be in the future';
  return null;
}

// Search donors: ?bloodGroup=&district=&area=&includeUnavailable=true
router.get('/', async (req, res) => {
  const { bloodGroup, district, area, includeUnavailable } = req.query;
  const filter = { isBlocked: false, userId: { $ne: req.user.id } };
  if (bloodGroup) filter.bloodGroup = bloodGroup;
  if (district) filter.district = district;
  if (area) filter.area = { $regex: escapeRegex(area.trim()), $options: 'i' };
  if (includeUnavailable !== 'true') {
    filter.isAvailable = true;
    filter.$or = [{ lastDonationDate: null }, { lastDonationDate: { $lte: eligibilityCutoff() } }];
  }

  const donors = await Donor.find(filter).populate('userId', 'name phone').sort({ createdAt: -1 }).limit(300);
  res.json(
    donors
      .filter((d) => d.userId)
      .map((d) => ({
        _id: d._id,
        name: d.userId.name,
        phone: maskPhone(d.userId.phone), // full number is shown only after a request is accepted
        bloodGroup: d.bloodGroup,
        gender: d.gender,
        district: d.district,
        area: d.area,
        status: donorStatus(d),
      }))
  );
});

// My donor profile
router.get('/me', async (req, res) => {
  const donor = await Donor.findOne({ userId: req.user.id });
  if (!donor) return res.json(null);
  res.json({ ...donor.toObject(), status: donorStatus(donor) });
});

router.post('/me', async (req, res) => {
  if (await Donor.exists({ userId: req.user.id })) return res.status(409).json({ message: 'You already have a donor profile' });
  const fields = profileFields(req.body);
  const error = validate(fields);
  if (error) return res.status(400).json({ message: error });
  const donor = await Donor.create({ ...fields, userId: req.user.id });
  res.status(201).json({ ...donor.toObject(), status: donorStatus(donor) });
});

router.put('/me', async (req, res) => {
  const donor = await Donor.findOne({ userId: req.user.id });
  if (!donor) return res.status(404).json({ message: 'Create your donor profile first' });
  const fields = profileFields(req.body);
  const error = validate(fields);
  if (error) return res.status(400).json({ message: error });
  Object.assign(donor, fields);
  await donor.save();
  res.json({ ...donor.toObject(), status: donorStatus(donor) });
});

router.patch('/me/availability', async (req, res) => {
  const donor = await Donor.findOne({ userId: req.user.id });
  if (!donor) return res.status(404).json({ message: 'Create your donor profile first' });
  donor.isAvailable = Boolean(req.body.isAvailable);
  await donor.save();
  res.json({ ...donor.toObject(), status: donorStatus(donor) });
});

router.delete('/me', async (req, res) => {
  const donor = await Donor.findOneAndDelete({ userId: req.user.id });
  if (!donor) return res.status(404).json({ message: 'No donor profile found' });
  await BloodRequest.deleteMany({ donorId: donor._id });
  res.json({ message: 'Donor profile deleted' });
});

module.exports = router;
