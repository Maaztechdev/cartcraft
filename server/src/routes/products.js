const router = require('express').Router();
const Product = require('../models/Product');
const { auth, requireRole, wrap } = require('../middleware/auth');

router.get('/', wrap(async (req, res) => {
  res.json(await Product.find().sort({ name: 1 }));
}));

router.post('/', auth, requireRole('admin'), wrap(async (req, res) => {
  const { name, price, stock } = req.body;
  if (typeof name !== 'string' || !name.trim()
      || !Number.isSafeInteger(price) || price < 0
      || !Number.isSafeInteger(stock) || stock < 0) {
    return res.status(400).json({ message: 'Name, whole-number price, and whole-number stock are required' });
  }
  const product = await Product.create({ name: name.trim(), price, stock });
  res.status(201).json(product);
}));

module.exports = router;
