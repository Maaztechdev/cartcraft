require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Product = require('./models/Product');
const User = require('./models/User');
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

(async () => {
  if (!mongoUri) throw new Error('Set MONGODB_URI (or MONGO_URI) in server/.env');
  await mongoose.connect(mongoUri);
  await User.updateMany({ role: 'user' }, { $set: { role: 'customer' } });

  const demoUsers = [
    {
      email: process.env.ADMIN_EMAIL || 'admin@cartcraft.local',
      password: process.env.ADMIN_PASSWORD || 'CartCraftAdmin123!',
      role: 'admin'
    },
    {
      email: process.env.DEMO_CUSTOMER_EMAIL || 'customer@cartcraft.local',
      password: process.env.DEMO_CUSTOMER_PASSWORD || 'CartCraftCustomer123!',
      role: 'customer'
    }
  ];
  for (const demo of demoUsers) {
    const password = await bcrypt.hash(demo.password, 10);
    await User.updateOne(
      { email: demo.email.toLowerCase() },
      { $set: { password, role: demo.role }, $setOnInsert: { email: demo.email } },
      { upsert: true }
    );
  }

  if (process.argv.includes('--users-only')) {
    console.log('Seeded demo admin/customer users without changing products');
    await mongoose.disconnect();
    return;
  }

  // This is a demo reset: it intentionally replaces the entire product catalog.
  await Product.deleteMany({});
  await Product.insertMany([
    { name: 'Wireless Mouse', price: 1500, stock: 25 },
    { name: 'Mechanical Keyboard', price: 6500, stock: 10 },
    { name: 'USB-C Hub', price: 3200, stock: 15 },
    { name: 'Laptop Stand', price: 2800, stock: 8 },
    { name: 'Webcam HD', price: 4500, stock: 5 },
    { name: 'Limited Edition Headset', price: 9000, stock: 3 }
  ]);
  console.log('Seeded 6 products and demo admin/customer users');
  await mongoose.disconnect();
})();
