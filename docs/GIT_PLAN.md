# Git commit plan (commit about every 20 minutes, push after each one)

```bash
git init
git branch -M main
git remote add origin <your-repo-url>
```

| # | Message | What is in it |
|---|---------|---------------|
| 1 | `chore: project setup` | .gitignore, server/package.json, .env.example |
| 2 | `feat(db): models for user, product, cart, order` | server/src/models/* (unique order and checkout-attempt indexes) |
| 3 | `feat(auth): register, login, jwt middleware` | routes/auth.js, middleware/auth.js |
| 4 | `feat(cart): add, update, remove items with atomic updates` | routes/cart.js, routes/products.js, seed.js |
| 5 | `feat(orders): atomic checkout with idempotency key` | routes/checkout.js, routes/orders.js, app.js, index.js |
| 6 | `feat(orders): cancel order, restore stock once` | cancel route |
| 7 | `test: concurrency script (oversell, duplicate key, double cancel)` | tests/concurrency.js |
| 8 | `feat(client): login, products, cart` | client/ setup, App.jsx, api.js |
| 9 | `feat(client): checkout with idempotency key, orders, cancel` | checkout and orders UI |
| 10 | `docs: README and decision log` | README.md, docs/ |

Use real commits as you finish each part. Do not make one big commit at the end.
