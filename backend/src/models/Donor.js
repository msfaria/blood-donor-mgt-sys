const mongoose = require('mongoose');
const { BLOOD_GROUPS } = require('../utils/helpers');

const donorSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    bloodGroup: { type: String, enum: BLOOD_GROUPS, required: true },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
    district: { type: String, required: true, trim: true },
    area: { type: String, trim: true, default: '' },
    lastDonationDate: { type: Date, default: null },
    isAvailable: { type: Boolean, default: true },
    isBlocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

donorSchema.index({ bloodGroup: 1, district: 1 });

module.exports = mongoose.model('Donor', donorSchema);
