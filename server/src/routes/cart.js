const router = require('express').Router();
const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { calculateShipping } = require('../config/pricing');
const { auth, wrap } = require('../middleware/auth');

router.use(auth);

const validQty = (q) => Number.isSafeInteger(q) && q >= 1;

// make sure the user's cart document exists (safe if two requests race)
async function ensureCart(userId) {
  try {
    await Cart.updateOne({ user: userId }, { $setOnInsert: { items: [] } }, { upsert: true });
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
}

router.get('/', wrap(async (req, res) => {
  const cart = await Cart.findOne({ user: req.user.id }).populate('items.product', 'name price stock');
  const items = (cart ? cart.items : []).filter((i) => i.product); // skip deleted products
  const subtotal = items.reduce((s, i) => s + i.product.price * i.qty, 0);
  const shipping = calculateShipping(subtotal);
  res.json({ items, subtotal, shipping, total: subtotal + shipping });
}));

// add item (or increase qty if already in cart)
router.post('/items', wrap(async (req, res) => {
  const { productId, qty } = req.body;
  if (!mongoose.isValidObjectId(productId) || !validQty(qty))
    return res.status(400).json({ message: 'Valid productId and positive whole-number qty required' });
  const product = await Product.findById(productId);
  if (!product)
    return res.status(404).json({ message: 'Product not found' });
  if (qty > product.stock)
    return res.status(409).json({ message: 'Requested quantity exceeds available stock' });

  await ensureCart(req.user.id);
  for (let attempt = 0; attempt < 2; attempt++) {
    const updated = await Cart.updateOne(
      {
        user: req.user.id,
        items: { $elemMatch: { product: productId, qty: { $lte: product.stock - qty } } }
      },
      { $inc: { 'items.$.qty': qty } }
    );
    if (updated.matchedCount) return res.status(201).json({ message: 'Added' });

    const inserted = await Cart.updateOne(
      { user: req.user.id, 'items.product': { $ne: productId } },
      { $push: { items: { product: productId, qty } } }
    );
    if (inserted.modifiedCount) return res.status(201).json({ message: 'Added' });

    const cart = await Cart.findOne({ user: req.user.id });
    const existing = cart.items.find((item) => item.product.equals(productId));
    if (!existing || existing.qty + qty > product.stock) {
      return res.status(409).json({ message: 'Requested quantity exceeds available stock' });
    }
  }
  return res.status(409).json({ message: 'Cart changed; retry the request' });
}));

router.patch('/items/:productId', wrap(async (req, res) => {
  const { qty } = req.body;
  if (!mongoose.isValidObjectId(req.params.productId) || !validQty(qty))
    return res.status(400).json({ message: 'Valid positive whole-number qty required' });
  const product = await Product.findById(req.params.productId);
  if (!product) return res.status(404).json({ message: 'Product not found' });
  if (qty > product.stock) return res.status(409).json({ message: 'Requested quantity exceeds available stock' });
  const r = await Cart.updateOne(
    { user: req.user.id, 'items.product': req.params.productId },
    { $set: { 'items.$.qty': qty } }
  );
  if (r.matchedCount === 0) return res.status(404).json({ message: 'Item not in cart' });
  res.json({ message: 'Updated' });
}));

router.delete('/items/:productId', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.productId))
    return res.status(400).json({ message: 'Invalid productId' });
  await Cart.updateOne({ user: req.user.id }, { $pull: { items: { product: req.params.productId } } });
  res.json({ message: 'Removed' });
}));

module.exports = router;
