require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const connectDB = require('./db');
const User = require('./models/User');

const app = express();
app.use(cors()); // demo: allow any origin (GitHub Pages -> Render)
app.use(express.json({ limit: '2mb' }));

app.get('/', (req, res) => res.send('Blood Donor API is running. Try /api/health'));
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/donors', require('./routes/donors'));
app.use('/api/requests', require('./routes/requests'));
app.use('/api/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).json({ message: 'Not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors)[0].message });
  if (err.code === 11000) return res.status(409).json({ message: 'This record already exists' });
  res.status(500).json({ message: 'Server error' });
});

// Creates the admin account from environment variables (no terminal needed)
async function ensureAdmin() {
  const { ADMIN_PHONE, ADMIN_PASSWORD, ADMIN_NAME, ADMIN_EMAIL } = process.env;
  if (!ADMIN_PHONE || !ADMIN_PASSWORD) return console.warn('ADMIN_PHONE / ADMIN_PASSWORD not set: no admin account created');
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const email = ADMIN_EMAIL ? ADMIN_EMAIL.toLowerCase() : undefined;
  await User.findOneAndUpdate(
    { phone: ADMIN_PHONE },
    { $set: { name: ADMIN_NAME || 'Admin', role: 'admin', passwordHash, ...(email && { email }) } },
    { upsert: true, runValidators: true }
  );
  console.log(`Admin account ready (${ADMIN_PHONE})`);
}

const PORT = process.env.PORT || 5000;
connectDB(process.env.MONGODB_URI)
  .then(ensureAdmin)
  .then(() => app.listen(PORT, () => console.log(`API listening on port ${PORT}`)))
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });

module.exports = app;
