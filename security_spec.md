# Firestore Security Specification — Peaceful Cafe & Stay (With Admin Kitchen Queue)

## 1. Data Invariants
1. **Strict Guest Ownership:** Every `/users/{userId}` document and `/users/{userId}/orders/{orderId}` bill document belongs exclusively to `request.auth.uid == userId` (with admin override for settling bills).
2. **Verified Admin RBAC:** Admin privileges require `request.auth.token.email_verified == true` AND either the bootstrapped owner email or a trusted `/admins/{uid}` document. Users can never self-assign admin roles.
3. **Master Gate Relational Sync:** Both `/users/{userId}/orders/{orderId}` and `/kitchenOrders/{orderId}` require the submitting user's `/users/{uid}` profile document to exist on create.
4. **No Shadow Fields:** All 4 collections (`users`, `users/orders`, `kitchenOrders`, `admins`) enforce strict `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.
5. **Immutability & Temporal Integrity:** `uid`, `orderId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must strictly equal `request.time`.
6. **Terminal State Locking:** Once a `CafeOrder` has `status == 'settled'` or a `KitchenOrder` has `kitchenStatus == 'settled'`, further updates are blocked (except owner admin correction if ever needed — locked cleanly to terminal `'settled'`).
7. **Zero Costly List Lookups:** `allow list` never uses `get()` or `exists()`. List access on `kitchenOrders` allows only the bootstrapped verified admin token OR the user's own orders (`resource.data.uid == request.auth.uid`).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read:** `GET /kitchenOrders/ord_1` with `auth == null`.
2. **Guest Scraping Kitchen Queue:** `LIST /kitchenOrders` as a non-admin guest without filtering by their own `uid`.
3. **Unverified Admin Email Spoof:** `LIST /kitchenOrders` where email matches owner but `email_verified == false`.
4. **Self-Assigned Admin Role:** `CREATE /admins/{myUid}` by a regular guest user.
5. **Guest Mutating Kitchen Status:** `UPDATE /kitchenOrders/ord_1` by a regular guest trying to mark `kitchenStatus: 'served'`.
6. **Shadow Field Injection on Kitchen Order:** `CREATE /kitchenOrders/ord_2` with extra field `discount: 999`.
7. **Identity Spoofing on Kitchen Order:** `CREATE /kitchenOrders/ord_3` as `alice` with `{ uid: 'bob', ... }`.
8. **Orphaned Kitchen Order Write:** `CREATE /kitchenOrders/ord_4` when `/users/{uid}` does not exist.
9. **ID Poisoning:** `CREATE /kitchenOrders/bad..id!#$` or > 128 char document ID.
10. **Client-Forged Timestamp:** `CREATE /kitchenOrders/ord_5` with client-supplied `createdAt` != `request.time`.
11. **Value Poisoning / Unbounded Items:** `CREATE /kitchenOrders/ord_6` with 31 items or `totalAmount: -50`.
12. **Terminal State Mutation:** `UPDATE /kitchenOrders/ord_1` when `kitchenStatus == 'settled'` attempting to edit `items` or `totalAmount`.
