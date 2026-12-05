const mongoose = require('mongoose');
const { BLOOD_GROUPS } = require('../utils/helpers');

const STATUSES = ['Pending', 'Accepted', 'Declined', 'Fulfilled'];

const requestSchema = new mongoose.Schema(
  {
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Donor', required: true, index: true },
    patientName: { type: String, required: true, trim: true },
    bloodGroup: { type: String, enum: BLOOD_GROUPS, required: true },
    units: { type: Number, required: true, min: 1, max: 10 },
    hospital: { type: String, required: true, trim: true },
    neededBy: { type: Date, required: true },
    status: { type: String, enum: STATUSES, default: 'Pending' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BloodRequest', requestSchema, 'bloodrequests');
module.exports.STATUSES = STATUSES;
