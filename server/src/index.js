require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

if (!mongoUri || !process.env.JWT_SECRET) {
  console.error('Set MONGODB_URI (or MONGO_URI) and JWT_SECRET in server/.env (see .env.example)');
  process.exit(1);
}

mongoose.connect(mongoUri).then(async () => {
  await require('./models/Order').init();   // make sure the unique index exists
  await require('./models/Cart').init();
  await require('./models/CheckoutAttempt').init();
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log('API running on http://localhost:' + port));
}).catch((e) => { console.error('DB connection failed:', e.message); process.exit(1); });
