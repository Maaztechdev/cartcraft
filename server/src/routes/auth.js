const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { wrap } = require('../middleware/auth');

const customerRole = (u) => u.role === 'admin' ? 'admin' : 'customer';
const sign = (u) => jwt.sign({ id: u._id, role: customerRole(u) }, process.env.JWT_SECRET, { expiresIn: '1d' });
const emailOk = (e) => typeof e === 'string' && /^\S+@\S+\.\S+$/.test(e);

router.post('/register', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!emailOk(email) || typeof password !== 'string' || password.length < 6)
    return res.status(400).json({ message: 'Valid email and password (6+ chars) required' });
  try {
    const user = await User.create({ email, password: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: sign(user), email: user.email, role: customerRole(user) });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ message: 'Email already registered' });
    throw e;
  }
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  const user = typeof email === 'string' ? await User.findOne({ email: email.toLowerCase() }) : null;
  if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.password)))
    return res.status(401).json({ message: 'Wrong email or password' });
  res.json({ token: sign(user), email: user.email, role: customerRole(user) });
}));

module.exports = router;
