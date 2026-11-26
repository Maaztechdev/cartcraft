// Run with the API already running:  npm run test:concurrency
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const Cart = require('../src/models/Cart');
const CheckoutAttempt = require('../src/models/CheckoutAttempt');
const User = require('../src/models/User');
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

const BASE = process.env.API_URL || 'http://localhost:' + (process.env.PORT || 5000) + '/api';
const N = Number(process.env.ROLL_NUMBER_N || 514);
const run = Date.now();
let failed = 0;
let connected = false;

const check = (name, cond, extra = '') => {
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  (' + extra + ')' : ''));
  if (!cond) failed++;
};

async function call(method, path, token, body, headers = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch (e) { /* empty body */ }
  return { status: res.status, data };
}

async function newUser(tag) {
  const r = await call('POST', '/auth/register', null, { email: `${tag}-${run}@test.com`, password: 'secret123' });
  return r.data.token;
}

const fill = (token, productId, qty) => call('POST', '/cart/items', token, { productId: String(productId), qty });

async function cleanup() {
  if (!connected) return;
  const testUsers = await User.find({ email: { $regex: `-${run}@test\\.com$` } }).select('_id');
  const userIds = testUsers.map((user) => user._id);
  await Promise.all([
    Order.deleteMany({ user: { $in: userIds } }),
    CheckoutAttempt.deleteMany({ user: { $in: userIds } }),
    Cart.deleteMany({ user: { $in: userIds } }),
    User.deleteMany({ _id: { $in: userIds } }),
    Product.deleteMany({ name: { $regex: `^T[1-6].*${run}` } })
  ]);
}

(async () => {
  if (!mongoUri) throw new Error('Set MONGODB_URI (or MONGO_URI) in server/.env');
  await mongoose.connect(mongoUri);
  connected = true;

  // ---- TEST 1: 20 users fight for 5 units. Exactly 5 must win. ----
  const p1 = await Product.create({ name: 'T1-' + run, price: 100, stock: 5 });
  const users = await Promise.all(Array.from({ length: 20 }, (_, i) => newUser('t1u' + i)));
  await Promise.all(users.map((t) => fill(t, p1._id, 1)));
  const results = await Promise.all(users.map((t, i) =>
    call('POST', '/checkout', t, null, { 'Idempotency-Key': `t1-${run}-${i}-xxxxxxxx` })));
  const ok = results.filter((r) => r.status === 201).length;
  const sold = results.filter((r) => r.status === 409).length;
  const after1 = await Product.findById(p1._id);
  check('Test 1: exactly 5 of 20 orders succeed', ok === 5, `ok=${ok}, rejected=${sold}`);
  check('Test 1: stock ends at 0 (never negative)', after1.stock === 0, `stock=${after1.stock}`);

  // ---- TEST 2: same Idempotency-Key sent 10 times at once -> ONE order, stock cut once ----
  const p2 = await Product.create({ name: 'T2-' + run, price: 200, stock: 10 });
  const u2 = await newUser('t2');
  await fill(u2, p2._id, 2);
  const key = `t2-${run}-same-key`;
  const r2 = await Promise.all(Array.from({ length: 10 }, () =>
    call('POST', '/checkout', u2, null, { 'Idempotency-Key': key })));
  const orders2 = await Order.countDocuments({ idempotencyKey: key });
  const ids = new Set(r2.filter((r) => r.data && r.data._id).map((r) => r.data._id));
  const after2 = await Product.findById(p2._id);
  check('Test 2: only 1 order created for 10 identical requests', orders2 === 1, `orders=${orders2}`);
  check('Test 2: every response points to the same order', ids.size === 1 && r2.every((r) => [200, 201].includes(r.status)));
  check('Test 2: stock reduced once (10 - 2 = 8)', after2.stock === 8, `stock=${after2.stock}`);

  // ---- TEST 3: cancel pressed 5 times at once -> stock restored exactly once ----
  const p3 = await Product.create({ name: 'T3-' + run, price: 300, stock: 3 });
  const u3 = await newUser('t3');
  await fill(u3, p3._id, 3);
  const o3 = await call('POST', '/checkout', u3, null, { 'Idempotency-Key': `t3-${run}-order-key` });
  const mid = await Product.findById(p3._id);
  const c3 = await Promise.all(Array.from({ length: 5 }, () => call('POST', `/orders/${o3.data._id}/cancel`, u3)));
  const after3 = await Product.findById(p3._id);
  check('Test 3: stock was 0 after checkout', mid.stock === 0, `stock=${mid.stock}`);
  check('Test 3: exactly 1 cancel succeeds', c3.filter((r) => r.status === 200).length === 1);
  check('Test 3: stock back to 3 (not 15)', after3.stock === 3, `stock=${after3.stock}`);

  // ---- TEST 4: client cannot set the price ----
  const p4 = await Product.create({ name: 'T4-' + run, price: 500, stock: 5 });
  const u4 = await newUser('t4');
  await call('POST', '/cart/items', u4, { productId: String(p4._id), qty: 1, price: 1 });
  const o4 = await call('POST', '/checkout', u4, null, { 'Idempotency-Key': `t4-${run}-price-key` });
  check('Test 4: subtotal uses DB price 500, not 1', o4.data && o4.data.subtotal === 500, `subtotal=${o4.data && o4.data.subtotal}`);
  check('Test 4: personal shipping rule applied', o4.data && o4.data.shipping === 50 + N && o4.data.total === 500 + 50 + N);

  // ---- TEST 5: all or nothing ----
  const pa = await Product.create({ name: 'T5a-' + run, price: 10, stock: 5 });
  const pb = await Product.create({ name: 'T5b-' + run, price: 10, stock: 1 });
  const u5 = await newUser('t5');
  await fill(u5, pa._id, 2);
  await fill(u5, pb._id, 1);
  await Product.updateOne({ _id: pb._id }, { stock: 0 });   // second item becomes unavailable
  const r5 = await call('POST', '/checkout', u5, null, { 'Idempotency-Key': `t5-${run}-aon-key` });
  const a5 = await Product.findById(pa._id);
  check('Test 5: checkout rejected (409)', r5.status === 409, `status=${r5.status}`);
  check('Test 5: first item stock restored to 5', a5.stock === 5, `stock=${a5.stock}`);

  // ---- TEST 6: threshold shipping, roles, stock-bounded cart, and order access ----
  const thresholdProduct = await Product.create({ name: 'T6-threshold-' + run, price: 1000 + N, stock: 1 });
  const escalation = await call('POST', '/auth/register', null, {
    email: `t6-${run}@test.com`,
    password: 'secret123',
    role: 'admin'
  });
  const customerToken = escalation.data && escalation.data.token;
  const adminEmail = `admin-${run}@test.com`;
  const adminPassword = `test-admin-${run}`;
  await User.create({ email: adminEmail, password: await bcrypt.hash(adminPassword, 10), role: 'admin' });
  const adminLogin = await call('POST', '/auth/login', null, { email: adminEmail, password: adminPassword });
  const adminToken = adminLogin.data && adminLogin.data.token;

  const deniedProductCreate = await call('POST', '/products', customerToken, { name: 'Forbidden', price: 1, stock: 1 });
  const createdProduct = await call('POST', '/products', adminToken, { name: 'T6-admin-' + run, price: 50, stock: 2 });
  check('Test 6: customers cannot create products', deniedProductCreate.status === 403);
  check('Test 6: admin can create products', createdProduct.status === 201);
  check('Test 6: registration cannot assign admin role', escalation.data && escalation.data.role === 'customer');

  const tooMuch = await fill(customerToken, thresholdProduct._id, 2);
  await fill(customerToken, thresholdProduct._id, 1);
  const thresholdOrder = await call('POST', '/checkout', customerToken, null, { 'Idempotency-Key': `t6-${run}-threshold-key` });
  check('Test 6: cart rejects quantity above stock', tooMuch.status === 409);
  check('Test 6: free shipping starts at 1000 + N', thresholdOrder.data && thresholdOrder.data.subtotal === 1000 + N
    && thresholdOrder.data.shipping === 0 && thresholdOrder.data.total === 1000 + N);

  const thresholdOrderId = thresholdOrder.data && thresholdOrder.data._id;
  const ownOrder = thresholdOrderId ? await call('GET', `/orders/${thresholdOrderId}`, customerToken) : { status: 0 };
  const hiddenOrder = thresholdOrderId ? await call('GET', `/orders/${thresholdOrderId}`, users[0]) : { status: 0 };
  const adminOrder = thresholdOrderId ? await call('GET', `/orders/${thresholdOrderId}`, adminToken) : { status: 0 };
  check('Test 6: customer can fetch own order', ownOrder.status === 200);
  check('Test 6: another customer cannot fetch order', hiddenOrder.status === 404);
  check('Test 6: admin can fetch any order', adminOrder.status === 200);

  await cleanup();
  connected = false;
  console.log(failed === 0 ? '\nALL TESTS PASSED' : `\n${failed} CHECK(S) FAILED`);
  await mongoose.disconnect();
  process.exit(failed === 0 ? 0 : 1);
})().catch(async (e) => {
  console.error(e);
  try { await cleanup(); } catch (cleanupError) { console.error('Test cleanup failed:', cleanupError.message); }
  process.exit(1);
});
