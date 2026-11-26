# CartCraft

Shopping cart with safe checkout. Node.js + Express + MongoDB (Mongoose) backend, React (Vite) frontend.

Main features: customer/admin JWT roles, a stock-bounded server cart, database-priced checkout, personal shipping, idempotency, and one-time cancellation stock restoration.

## Requirements
- Node.js 18 or newer
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a free MongoDB Atlas URI
- Roll number N is configured as `ROLL_NUMBER_N` (this project uses N = 514)

## Setup

```bash
# 1. backend
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
# open .env and set MONGODB_URI (or MONGO_URI), a long random JWT_SECRET,
# and change the demo account passwords before sharing the app
npm run seed                # creates demo users and replaces the catalog with 6 products
# use this if only the demo accounts need creating/updating:
npm run seed:users          # does not change products
npm start                   # API on http://localhost:5000

# 2. frontend (new terminal)
cd client
npm install
npm run dev                 # open http://localhost:5173
```

Demo logins after seeding:

- Admin: `admin@cartcraft.local` / `CartCraftAdmin123!`
- Customer: `customer@cartcraft.local` / `CartCraftCustomer123!`

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_CUSTOMER_EMAIL`, and
`DEMO_CUSTOMER_PASSWORD` in `.env` to change them. The seed command replaces
the product catalog, so do not run it against data you want to keep.

## Run the concurrency tests
Keep the API running, then in another terminal:

```bash
cd server
npm run test:concurrency
```

It checks stock contention, idempotency, one-time cancellation, server-side prices and shipping, stock-bounded cart quantities, role authorization, order ownership, and all-or-nothing rollback. Expected last line: `ALL TESTS PASSED`.

## API

| Method | Path | Notes |
|--------|------|-------|
| POST | /api/auth/register, /api/auth/login | returns a JWT |
| GET | /api/products | list |
| POST | /api/products | Admin only; `{name, price, stock}` |
| GET | /api/cart | items, subtotal, shipping, and total |
| POST | /api/cart/items | `{productId, qty}` |
| PATCH | /api/cart/items/:productId | `{qty}` |
| DELETE | /api/cart/items/:productId | |
| POST | /api/checkout | header `Idempotency-Key` required |
| GET | /api/orders | my orders |
| GET | /api/orders/:id | owner or Admin |
| POST | /api/orders/:id/cancel | restores stock once |

Shipping uses N=514: the fee is Rs 564 and shipping is free at subtotal Rs 1514 or more. Send `Authorization: Bearer <token>` on protected routes.

## Folder structure
```
server/src/models   Mongoose schemas (Order and CheckoutAttempt idempotency indexes)
server/src/routes   auth, products, cart, checkout, orders
server/tests        concurrency.js
client/src          React app
docs                DECISIONS.md, GIT_PLAN.md, VIVA_NOTES.md
```

## Known limits
Stock rollback uses atomic per-product updates and compensating updates rather than MongoDB transactions (see docs/DECISIONS.md). No payment step is included.
"# cartcraft" 
