# Nepal Ride Security Specification (Phase 0 TDD)

## Data Invariants
1. **Customer Ownership (`users/{uid}`)**: A signed-in user may only create, read, and update their own `users/{uid}` document. `role` is immutable and locked to `"customer"`. `isActive` and `createdAt` cannot be modified by the customer after creation.
2. **Ride Request Integrity (`rides/{rideId}`)**: Customers may create rides only with `customerId == request.auth.uid`, `driverId == null`, `agreedFareNPR == null`, and server timestamps `createdAt == request.time`, `updatedAt == request.time`. Immediate rides require `status == "searching"` and `scheduledAt == null`; scheduled rides require `status == "scheduled"` and a future timestamp `scheduledAt > request.time`.
3. **Ride Lifecycle & Pricing Guard**: Customers can read (`get`/`list`) only rides where `customerId == request.auth.uid`. Customers can update a ride ONLY to: (a) cancel while `"searching"` or `"scheduled"`, (b) activate a `"scheduled"` ride to `"searching"`, (c) reschedule a `"scheduled"` ride to a new future timestamp `scheduledAt > request.time`, or (d) submit a one-time `driverRating` (1-5), `reviewComment` (<=500 chars), and `tipAmountNPR` (0-50,000) when `status == "completed"` and `driverRating` has not yet been set. Customers cannot assign `driverId`, change `agreedFareNPR`, or transition to `"accepted"`, `"driver_arriving"`, `"in_progress"`, or `"completed"`. Cancelled rides and already-rated completed rides are permanently locked.
4. **Driver Data Isolation (`drivers/{uid}`)**: Managed exclusively by Driver App / Admin Dashboard. Customers have `allow list: if false` and `allow write: if false`; `get` requires authentication and valid ID.
5. **E2EE Chat Master Gate (`rides/{rideId}/messages/{messageId}`)**: Reading or creating encrypted messages requires fetching the parent `/rides/{rideId}` document and confirming the caller is `customerId` (or `driverId`), and creation is only allowed once the ride is matched (`driverId != null`) and active (`accepted`, `driver_arriving`, `in_progress`).

## Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Privilege Escalation on Signup**: `POST /users/{uid}` with `role: "admin"` or `role: "driver"`.
2. **Profile Role Tampering**: `PATCH /users/{uid}` changing `role` from `"customer"` to `"admin"`.
3. **Cross-User Profile Read**: Signed-in user A reading `users/{userB_uid}`.
4. **Ride Forgery**: Creating `rides/{rideId}` with `customerId` set to another user's UID.
5. **Self-Assigned Driver**: Creating `rides/{rideId}` with `driverId: "fake-driver-1"` or `status: "accepted"`.
6. **Fare Manipulation on Create**: Creating `rides/{rideId}` with `agreedFareNPR: 1` instead of `null`.
7. **Past Scheduled Time Injection**: Creating or rescheduling `rides/{rideId}` with `status: "scheduled"` and `scheduledAt <= request.time` or `scheduledAt: null`.
8. **Cancelling After Trip Starts**: Customer updating `rides/{rideId}` from `"in_progress"` to `"cancelled"`.
9. **Shadow Field Injection**: Updating `users/{uid}` or `rides/{rideId}` with an extra ghost key `isAdmin: true`.
10. **Unscoped Ride List Query**: Querying `collection(db, "rides")` without `where("customerId", "==", uid)`.
11. **Driver Collection Scraping / Write**: Listing `collection(db, "drivers")` or writing to `drivers/{uid}` from the Customer App.
12. **Chat Injection on Unowned or Searching Ride**: Creating `rides/{rideId}/messages/{msgId}` on another customer's ride or while `status in ["searching", "scheduled"]` and `driverId == null`.
