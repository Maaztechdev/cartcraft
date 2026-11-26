const mongoose = require('mongoose');
const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: [{
    _id: false,
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    name: String,
    price: Number,   // price copied from DB at checkout time
    qty: Number
  }],
  subtotal: { type: Number, required: true, min: 0 },
  shipping: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['placed', 'cancelled'], default: 'placed' },
  idempotencyKey: { type: String, required: true }
}, { timestamps: true });

// One order per (user, key). This is what makes a retried checkout safe.
orderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });
module.exports = mongoose.model('Order', orderSchema);
