# Decision Log

**Atomic stock update.** Checkout reduces stock with `findOneAndUpdate({stock: {$gte: qty}}, {$inc: {stock: -qty}})`. The check and the reduce happen in one database step, so two buyers of the last unit cannot both win. A read-then-save version oversells.

**Idempotency key.** Before touching stock, checkout creates a unique `(user, key)` attempt. Concurrent requests wait for that attempt and replay its order or failure; they do not reserve stock independently. Orders also have a unique `(user, key)` index as a final duplicate-order guard.

**No transactions.** A local MongoDB is usually not a replica set, so I used per-item atomic updates plus manual rollback. Trade-off: if the server crashes mid-checkout, stock can stay reduced. Production should use transactions.

**Server-side price.** Price is read from the database, so the client cannot send a fake price.

**Personal shipping.** `ROLL_NUMBER_N` defaults to 514. The server calculates a Rs 564 fee below a Rs 1514 subtotal and free shipping at or above that threshold. Cart and order responses use the same pricing helper.

**Roles.** Public registration always creates a customer; clients cannot choose their role. The seed script creates a demo admin and customer, and product creation is restricted by server-side role middleware.

**Cancel once.** Cancel changes status placed to cancelled atomically, then restores stock. Only the first request matches.
