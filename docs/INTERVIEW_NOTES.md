# Interview notes: why MediCare is built the way it is

Short answers to the questions an interviewer is most likely to ask, with the file to open for each.

## The five flows to demo (the task's "protect these" list)

1. **Login by role.** Four demo accounts; the role card, the JWT and the redirect to the right dashboard.
2. **Search, then book without double-booking.** Search "fever", open a profile, pick a date and a live slot, confirm. Then try to book the same slot as another patient.
3. **Doctor completes a visit, writes a prescription.**
4. **Patient orders medicines and stock drops.** Then order more than is left, to see "Only N left".
5. **Admin dashboard shows live counts.** Change something in the app, reload, and the numbers change.

## Architecture

**Why route > controller > service > repository?** Routes declare the URL and who may call it. Controllers turn HTTP into a function call. Services hold the business rules.
Repositories hold all SQL. A rule such as "cannot cancel a completed appointment" lives in exactly one place (`backend/src/services/appointmentService.js`).

**Why no ORM?** To show I can write and reason about SQL: partial unique indexes, `SELECT ... FOR UPDATE`, composite foreign keys. Every value goes in through `$1, $2`
parameters; the only string building is fixed SQL fragments (for example the list of `WHERE` conditions), never user input.

**Why is the frontend free of business data?** Prices, stock, slots, fees and counts all come from the API. The cart stores only medicine ids and quantities and re-reads price
and stock every time it is shown. The one hard-coded list is the demo accounts on the login screen, which the task allows.

## Double-booking (rule R1), the most important one

*Files: `database/schema.sql` (index `ux_appointments_doctor_slot`), `appointmentService.create`.*

* The service first checks the slot to give a friendly message, but **two requests can pass that check at the same instant**.
* So the real protection is the database: a *partial* unique index on `(doctor_id, appointment_date, slot_time) WHERE status <> 'CANCELLED'`.
  Only one INSERT can win; the other raises error 23505, which the service turns into HTTP 409.
* It is *partial* so that a cancelled appointment frees its slot again.
* A test (`appointments.test.js`, "R1 under a real race") sends three requests at once and expects exactly one 201 and two 409.
* A second index on `(patient_id, date, slot_time)` stops one patient holding two active appointments at the same time (R3).

## Pharmacy stock (rule R4)

*File: `backend/src/services/orderService.js`.*

* One transaction: lock the medicine rows with `FOR UPDATE`, check each line against the **locked, current** numbers (exists, active, not expired, enough stock),
  subtract, insert the order and its lines. Any failure rolls everything back.
* Rows are locked **in id order**. Two carts with the same medicines in opposite orders would otherwise wait on each other forever (a deadlock). A test runs six such carts at once.
* `CHECK (stock >= 0)` and `UPDATE ... WHERE stock >= qty` are two more safety nets behind the application check.
* The price comes from the database, never from the request. The order stores `unit_price`, so later price changes do not rewrite history.
* "Only 3 left" fails the whole order instead of silently capping the quantity. The task allowed either; failing is clearer and safer.

## Security and RBAC

* **Where is RBAC enforced?** In the backend, on every protected route: `authenticate` then `requireRole(...)`. Hiding a button in React is only convenience.
* **401 vs 403:** no or invalid token is 401; a valid token with the wrong role is 403.
* **Why 404 for someone else's record?** A 403 would confirm the record exists. Patient and doctor ids are never read from the request; they are looked up from the JWT's user id.
* **Why reload the user from the database on each request?** So deactivating an account takes effect immediately, even for a token that has not expired. A test covers it.
* **Why bcrypt?** Deliberately slow and salted. The seed hashes are bcrypt, never plain text.
* **JWT in localStorage?** It is what the task describes and it is simple, but injected JavaScript can read it. For production: an httpOnly, SameSite cookie with refresh tokens.
* **SQL injection?** Parameterised queries throughout. A test sends `'; DROP TABLE doctors; --` as a search and nothing happens. `%` and `_` in a search are escaped.
* **Public registration creating an admin?** Register always creates a PATIENT; extra fields such as `role` are ignored. A test tries it.
* **Rate limiting:** login counts only *failed* attempts (so switching between demo roles never locks anyone out), registration counts every attempt.

## Time and dates

The clinic has one timezone (`APP_TIMEZONE`). Dates travel as `YYYY-MM-DD` strings, never as JavaScript `Date` objects built from local time, because that is how
"off by one day" bugs appear. The database session timezone is pinned to the same zone so `CURRENT_DATE` agrees with the application. The frontend asks `GET /meta`
for the timezone, so "today" on a date picker agrees with the server even if the visitor's device is set differently.

## Prescriptions

A prescription belongs to exactly one appointment (`UNIQUE(appointment_id)`). A composite foreign key `(appointment_id, doctor_id, patient_id)` makes it impossible,
even by a bug, for a prescription to name a different doctor or patient than its appointment. It can only be written for a COMPLETED visit of the doctor's own patient,
and creating or editing it is one transaction.

## Testing: what I can honestly claim

* 329 backend tests against a real PostgreSQL database, rebuilt before each run. Races are tested with real concurrent requests, not mocks.
* A test compares `docs/api-spec.js` with the app's real routes and calls every protected endpoint with every role to check the documented 401/403 matrix.
* The screens were driven in a real browser for each flow, an accessibility scan found no violations, and the pages fit a 390 px screen.
* Not tested: other operating systems, PostgreSQL versions other than 16, many concurrent users, a deployed environment.

## Things I would improve (say these before they ask)

* httpOnly cookies and refresh tokens; a global rate limiter; a tuned Content-Security-Policy.
* Real email for password reset and reminders; real payments.
* Upload real lab reports instead of generating a simulated PDF.
* Keep the cart on the server so it follows the user across devices.
* Upgrade `zod` to v4 (a published advisory; limited here by the 100 KB request cap).
* A CI pipeline running the tests on every push.

## Files worth reading before the interview (in this order)

1. `database/schema.sql`: the constraints and indexes.
2. `backend/src/services/slotService.js`: how slots are built (pure functions, easy to explain).
3. `backend/src/services/appointmentService.js`: booking, 409 handling, cancel, reschedule.
4. `backend/src/services/orderService.js`: the stock transaction.
5. `backend/src/middleware/auth.js` and `errorHandler.js`.
6. `backend/tests/appointments.test.js` and `pharmacy.test.js`: the race tests.
7. `frontend/src/pages/BookAppointment.jsx`: how the screen handles a 409.
