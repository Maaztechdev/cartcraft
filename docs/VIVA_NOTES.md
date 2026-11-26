# Viva notes (read these before submitting)

1. **Why is findOneAndUpdate safe but find + save is not?**
   MongoDB runs one update on one document atomically. With find + save, another request can run between the read and the write.
2. **What does the idempotency key do?**
   It identifies one checkout attempt. A unique database record is claimed before stock changes, so parallel retries wait for and return the same result.
3. **What if two requests with the same key run together?**
   Only the request that claims the key can reduce stock. The others wait and replay the completed order.
4. **Why restore stock in the catch block?**
   Checkout is all or nothing. If item 2 fails, item 1's stock must go back.
5. **Why does cancel not add stock twice?**
   The filter has `status: 'placed'`. Only the first request matches and changes it to cancelled.
6. **Weak point?**
   Stock updates across products use compensating updates, not a MongoDB transaction. A server crash during checkout can require stock reconciliation. A replica-set transaction is the production-grade solution.
7. **Why price from the database?**
   The client is not trusted. A user could send price = 1.
8. **How is shipping calculated?**
   With N = 514, shipping is Rs 564 below a Rs 1514 subtotal; it is free at or above Rs 1514. The server owns the calculation.
9. **How does the admin role stay protected?**
   Registration ignores any client-supplied role and always creates a customer. Product creation checks the verified JWT role on the server.
