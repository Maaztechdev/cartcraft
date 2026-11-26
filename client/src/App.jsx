import { useEffect, useRef, useState } from 'react';
import { api, setToken, hasToken, getRole } from './api.js';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(hasToken());
  const [role, setRole] = useState(getRole());
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({ items: [], subtotal: 0, shipping: 0, total: 0 });
  const [orders, setOrders] = useState([]);
  const [page, setPage] = useState('products');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Keep the key after uncertain failures so a retry cannot create another order.
  const checkoutKey = useRef(null);

  const say = (text) => setMsg(text);

  async function refresh() {
    try {
      const [p, c, o] = await Promise.all([api('GET', '/products'), api('GET', '/cart'), api('GET', '/orders')]);
      setProducts(p); setCart(c); setOrders(o);
    } catch (e) {
      if (e.status === 401) logout();
      else say(e.message);
    }
  }

  useEffect(() => { if (loggedIn) refresh(); }, [loggedIn]);

  function logout() {
    setToken('');
    setRole('customer');
    setLoggedIn(false);
  }

  async function createProduct(product) {
    try {
      await api('POST', '/products', product);
      await refresh();
      say('Product created');
    } catch (e) {
      say(e.message);
    }
  }

  async function addToCart(id) {
    try { await api('POST', '/cart/items', { productId: id, qty: 1 }); await refresh(); say('Added to cart'); }
    catch (e) { say(e.message); }
  }
  async function setQty(id, qty) {
    try {
      if (qty < 1) await api('DELETE', '/cart/items/' + id);
      else await api('PATCH', '/cart/items/' + id, { qty });
      await refresh();
    } catch (e) { say(e.message); }
  }

  async function checkout() {
    if (busy || cart.items.length === 0) return;      // stops double clicks
    setBusy(true);
    if (!checkoutKey.current) checkoutKey.current = crypto.randomUUID();
    try {
      const order = await api('POST', '/checkout', null, { 'Idempotency-Key': checkoutKey.current });
      checkoutKey.current = null;
      say('Order placed. Total: ' + order.total);
      setPage('orders');
    } catch (e) {
      if (e.status && e.status < 500) checkoutKey.current = null;
      say(e.status ? e.message : 'Network problem. Click Checkout again, your order will not be duplicated.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function cancel(id) {
    try { await api('POST', `/orders/${id}/cancel`); say('Order cancelled'); }
    catch (e) { say(e.message); }
    await refresh();
  }

  if (!loggedIn) return <Login onDone={(userRole) => { setRole(userRole); setLoggedIn(true); }} />;

  return (
    <div className="page">
      <header>
        <h1>CartCraft</h1>
        <div className="header-actions">
          <span className="tag">{role}</span>
          <button className="ghost" onClick={logout}>Logout</button>
        </div>
      </header>
      {msg && <div className="msg" role="status">{msg}</div>}

      <nav className="page-nav" aria-label="Shop pages">
        <button className={page === 'products' ? '' : 'ghost'} onClick={() => setPage('products')}>Products</button>
        <button className={page === 'cart' ? '' : 'ghost'} onClick={() => setPage('cart')}>Cart ({cart.items.length})</button>
        <button className={page === 'orders' ? '' : 'ghost'} onClick={() => setPage('orders')}>My orders</button>
      </nav>

      {page === 'products' && role === 'admin' && <ProductForm onCreate={createProduct} />}

      {page === 'products' && <section>
        <h2>Products</h2>
        {products.map((p) => (
          <div className="row" key={p._id}>
            <div>
              <strong>{p.name}</strong>
              <div className="small">Rs {p.price} · {p.stock > 0 ? p.stock + ' in stock' : 'Out of stock'}</div>
            </div>
            <button disabled={p.stock < 1} onClick={() => addToCart(p._id)}>Add to cart</button>
          </div>
        ))}
      </section>}

      {page === 'cart' && <section>
        <h2>Cart</h2>
        {cart.items.length === 0 && <p className="small">Cart is empty</p>}
        {cart.items.map((i) => (
          <div className="row" key={i.product._id}>
            <div>
              <strong>{i.product.name}</strong>
              <div className="small">Rs {i.product.price} each · {i.product.stock} in stock</div>
            </div>
            <div className="qty">
              <button className="ghost" onClick={() => setQty(i.product._id, i.qty - 1)}>-</button>
              <span>{i.qty}</span>
              <button className="ghost" disabled={i.qty >= i.product.stock} onClick={() => setQty(i.product._id, i.qty + 1)}>+</button>
              <button className="ghost" onClick={() => setQty(i.product._id, 0)}>Remove</button>
            </div>
          </div>
        ))}
        <p>Subtotal: Rs {cart.subtotal}</p>
        <p>Shipping: {cart.shipping ? `Rs ${cart.shipping}` : 'Free'}</p>
        <p><strong>Total: Rs {cart.total}</strong></p>
        <button disabled={busy || cart.items.length === 0} onClick={checkout}>
          {busy ? 'Processing...' : 'Checkout'}
        </button>
      </section>}

      {page === 'orders' && <section>
        <h2>My orders</h2>
        {orders.length === 0 && <p className="small">No orders yet</p>}
        {orders.map((o) => (
          <div className="row" key={o._id}>
            <div>
              <strong>Rs {o.total}</strong> <span className={'tag ' + o.status}>{o.status}</span>
              <div className="small">
                Subtotal Rs {o.subtotal} · Shipping {o.shipping ? `Rs ${o.shipping}` : 'Free'} · {o.items.map((i) => `${i.name} x${i.qty}`).join(', ')}
              </div>
            </div>
            {o.status === 'placed' && <button className="ghost" onClick={() => cancel(o._id)}>Cancel</button>}
          </div>
        ))}
      </section>
      }
    </div>
  );
}

function ProductForm({ onCreate }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');

  function submit(e) {
    e.preventDefault();
    onCreate({ name, price: Number(price), stock: Number(stock) });
    setName('');
    setPrice('');
    setStock('');
  }

  return (
    <section>
      <h2>Admin · Create product</h2>
      <form className="product-form" onSubmit={submit}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Product name" required />
        <input type="number" min="0" step="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price" required />
        <input type="number" min="0" step="1" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Stock" required />
        <button type="submit">Create product</button>
      </form>
    </section>
  );
}

function Login({ onDone }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    try {
      const r = await api('POST', '/auth/' + mode, { email, password });
      setToken(r.token, r.role);
      onDone(r.role);
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="page narrow">
      <h1>CartCraft</h1>
      <form onSubmit={submit}>
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input type="password" placeholder="Password (6+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <div className="msg">{error}</div>}
        <button type="submit">{mode === 'login' ? 'Login' : 'Create account'}</button>
        <button type="button" className="ghost" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Need an account? Register' : 'Have an account? Login'}
        </button>
      </form>
    </div>
  );
}
