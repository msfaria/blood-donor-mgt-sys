const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { normalizePhone } = require('../utils/helpers');

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function cleanEmail(email) {
  const value = String(email || '').trim().toLowerCase();
  return value || undefined;
}

// Register: name + phone + password required, email optional
router.post('/register', async (req, res) => {
  const { name, password } = req.body;
  const phone = normalizePhone(req.body.phone);
  const email = cleanEmail(req.body.email);
  if (!name || !password) return res.status(400).json({ message: 'Name and password are required' });
  if (!phone) return res.status(400).json({ message: 'Enter a valid phone number (01XXXXXXXXX)' });
  if (password.length < 4) return res.status(400).json({ message: 'Password must be at least 4 characters' });

  if (await User.exists({ phone })) return res.status(409).json({ message: 'This phone number is already registered' });
  if (email && (await User.exists({ email }))) return res.status(409).json({ message: 'This email is already registered' });

  const user = await User.create({ name, phone, email, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json({ token: signToken(user), user: user.toPublic() });
});

// Login with phone OR email
router.post('/login', async (req, res) => {
  const { identifier = '', password = '' } = req.body;
  const query = identifier.includes('@')
    ? { email: identifier.trim().toLowerCase() }
    : { phone: normalizePhone(identifier) || '-' };
  const user = await User.findOne(query);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: 'Wrong phone/email or password' });
  }
  res.json({ token: signToken(user), user: user.toPublic() });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: 'Account not found' });
  res.json(user.toPublic());
});

// Update own account details
router.put('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: 'Account not found' });
  const phone = normalizePhone(req.body.phone);
  const email = cleanEmail(req.body.email);
  if (!req.body.name) return res.status(400).json({ message: 'Name is required' });
  if (!phone) return res.status(400).json({ message: 'Enter a valid phone number (01XXXXXXXXX)' });
  if (await User.exists({ phone, _id: { $ne: user._id } })) return res.status(409).json({ message: 'Phone number already in use' });
  if (email && (await User.exists({ email, _id: { $ne: user._id } }))) return res.status(409).json({ message: 'Email already in use' });

  user.name = req.body.name;
  user.phone = phone;
  user.email = email;
  await user.save();
  res.json(user.toPublic());
});

router.patch('/password', requireAuth, async (req, res) => {
  const { currentPassword = '', newPassword = '' } = req.body;
  const user = await User.findById(req.user.id);
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    return res.status(400).json({ message: 'Current password is wrong' });
  }
  if (newPassword.length < 4) return res.status(400).json({ message: 'New password must be at least 4 characters' });
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: 'Password changed' });
});

module.exports = router;
