const mongoose = require('mongoose');

const checkoutAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  key: { type: String, required: true },
  state: { type: String, enum: ['processing', 'succeeded', 'failed'], default: 'processing' },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  failureStatus: Number,
  failureMessage: String
}, { timestamps: true });

checkoutAttemptSchema.index({ user: 1, key: 1 }, { unique: true });
module.exports = mongoose.model('CheckoutAttempt', checkoutAttemptSchema);
