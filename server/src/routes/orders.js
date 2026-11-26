const router = require('express').Router();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { auth, wrap } = require('../middleware/auth');

router.use(auth);

// give back stock that was taken (rollback / cancel)
async function restoreStock(lines) {
  for (const l of lines) {
    await Product.updateOne({ _id: l.product }, { $inc: { stock: l.qty } });
  }
}

router.get('/', wrap(async (req, res) => {
  res.json(await Order.find({ user: req.user.id }).sort({ createdAt: -1 }));
}));

router.get('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(400).json({ message: 'Invalid order id' });
  const filter = { _id: req.params.id };
  if (req.user.role !== 'admin') filter.user = req.user.id;
  const order = await Order.findOne(filter);
  if (!order) return res.status(404).json({ message: 'Order not found' });
  res.json(order);
}));

/* ---------- CANCEL ----------
   The status change is one atomic query (placed -> cancelled).
   Only the first request can match, so stock is added back exactly once. */
router.post('/:id/cancel', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(400).json({ message: 'Invalid order id' });
  const filter = { _id: req.params.id, status: 'placed' };
  if (req.user.role !== 'admin') filter.user = req.user.id;   // users cancel only their own orders

  const order = await Order.findOneAndUpdate(filter, { status: 'cancelled' }, { new: true });
  if (!order) return res.status(409).json({ message: 'Order not found or already cancelled' });

  await restoreStock(order.items);
  res.json(order);
}));

module.exports = router;
