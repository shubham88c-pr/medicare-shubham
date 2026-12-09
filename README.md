# MediCare: Smart Hospital & Pharmacy Management System

A working hospital application for four kinds of users. Patients find doctors and book live slots, doctors run a daily queue
and write prescriptions, pharmacists manage medicine stock and fulfil orders, and an admin watches the whole hospital on a dashboard.
Every screen is driven by a real REST API and a real PostgreSQL database; nothing is hard-coded in the frontend.

Built for the Cancard "MediCare" skill-evaluation task.

![Admin dashboard](docs/screenshots/13-admin-dashboard.png)

## Tech choices

| Layer | Choice | Version used |
|---|---|---|
| Frontend | React + Vite, React Router, Axios, Tailwind CSS, Recharts | React 18.3, Vite 5.4, React Router 7, Tailwind 3.4, Recharts 3 |
| Backend | Node.js + Express, JWT, bcrypt, zod (validation), Helmet, CORS, express-rate-limit | Node 22 (18+ works), Express 5 |
| Database | PostgreSQL through the `pg` driver with parameterised SQL (no ORM) | Developed and tested on PostgreSQL 16 |

Strict three tiers: the browser only talks to the REST API, the API owns every business rule and every permission check,
and PostgreSQL is the single source of truth.

```
React (Vite)  --HTTP/JSON-->  Express: route -> controller -> service -> repository  --SQL-->  PostgreSQL
 no business data              validation, JWT, RBAC, business rules, transactions      constraints, indexes
```

## Run it in about 10 minutes

You need **Node.js 18+**, **PostgreSQL 15+** and **Git**.

**1. Get the code**

```bash
git clone https://github.com/shubham88c-pr/medicare-shubham.git
cd medicare-shubham
```

**2. Create the database from the dump**

```bash
createdb -U postgres medicare
psql -U postgres -d medicare -f database/medicare_dump.sql
```

* If your PostgreSQL does not listen on the default port 5432, add `-p <port>` to both commands (for example `-p 5433`).
* On Windows, if `createdb` / `psql` are "not recognized", add PostgreSQL's `bin` folder (for example `C:\Program Files\PostgreSQL\16\bin`) to your PATH,
  or skip this step: after step 3 you can run `npm run db:reset`, which builds the same database from `schema.sql` and `seed.sql` using only Node.

**3. Start the backend** (port 5000)

```bash
cd backend
cp .env.example .env          # Windows: copy .env.example .env
```

Open `backend/.env` and set `DATABASE_URL` (your postgres password and port) and `JWT_SECRET` (any random string of 32+ characters;
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` makes one). Then:

```bash
npm install
npm run dev
```

Check it: <http://localhost:5000/api/v1/health> should show `"database": "up"`.

**4. Start the frontend** (port 5173), in a second terminal

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. Vite forwards `/api` to the backend, so the frontend needs no configuration.

### Demo logins

| Role | Email | Password | What to try |
|---|---|---|---|
| Patient | `priya@medicare.in` | `patient123` | search a doctor, book a slot, order medicines, book a lab test |
| Doctor | `dr.rao@medicare.in` | `doctor123` | today's queue, mark Complete, write a prescription |
| Pharmacist | `pharma@medicare.in` | `pharma123` | stock, low-stock and expiry alerts, fulfil orders |
| Admin | `admin@medicare.in` | `admin123` | live dashboard, doctor and patient management, CSV export |

These are demo accounts with made-up data. Passwords are stored only as bcrypt hashes. Doctor, pharmacist and admin accounts cannot be
created through public sign-up: they come from the seed data or from the admin screens (Admin > Doctors / Staff).

> **About dates.** The seed data uses dates relative to the day it is loaded ("today's queue", "next Monday"). The dump is a snapshot of one day,
> so a few days later those "today" rows are in the past. `npm run db:reset` (in `backend/`) rebuilds the database with fresh dates and
> `npm run db:dump` rewrites `database/medicare_dump.sql` from it.

### Other commands (in `backend/`)

| Command | What it does |
|---|---|
| `npm test` | Rebuilds the `medicare_test` database and runs all 329 tests |
| `npm run db:reset` | Drops and recreates the schema, then loads `seed.sql` (creates the database if it is missing) |
| `npm run db:dump` | Writes `database/medicare_dump.sql` (needs `pg_dump`) |
| `npm run docs:api` | Regenerates `docs/API.md` and the Postman collection |
| `npm run docs:er` | Regenerates `docs/ER_DIAGRAM.md` from the live schema |

## What it does

**Patient.** Search doctors by name, specialization or symptom ("fever" finds the General Physician), filter by specialization, experience, rating,
fee and availability (today or tomorrow), sort, and page through the results. Open a profile with timings and reviews. Book through a calendar and live
slots and get a confirmation with an appointment ID. Reschedule or cancel from *My appointments*. Read and print prescriptions, order the medicines on a
prescription, keep a cart and track orders. Book lab tests, follow them from Booked to Report Ready and download the report. Rate completed visits.

**Doctor.** A daily queue in slot order with each patient's age, blood group and allergies. Mark visits Completed or No-show, write and edit prescriptions
by searching the medicine list, order lab tests from the same screen, and edit your own fee, specialization and weekly timings.

**Pharmacist.** Add, edit, restock and deactivate medicines. A dashboard shows low-stock (under 10), out-of-stock and expired items, and orders move from
Pending to Delivered.

**Admin.** KPIs, a 7-day appointments bar chart, a patients-by-department donut, a revenue line chart and tables, all computed by the API. Create, edit and
deactivate doctors, patients and staff. See and manage all appointments (including booking for a patient), prescriptions and orders. Search across everything and export CSV.

![Booking](docs/screenshots/04-book-appointment.png)

More screenshots are in [`docs/screenshots`](docs/screenshots).

## The business rules, and where each one is enforced

| # | Rule | Enforced by |
|---|---|---|
| R1 | Two patients cannot book the same doctor, date and slot (HTTP 409). | A **partial unique index** `ux_appointments_doctor_slot (doctor_id, appointment_date, slot_time) WHERE status <> 'CANCELLED'`, plus a service check for a friendly message. A test fires three simultaneous requests at one slot and exactly one wins. |
| R2 | No past times, weekly-off days, times outside the timings or off-grid slots (400). | `slotService` builds slots from the doctor's timings in the clinic's timezone |
| R3 | Completed appointments cannot be cancelled or rescheduled. A patient cannot hold two appointments at the same time. | Service rules and a second partial unique index on `(patient_id, date, slot)` |
| R4 | Stock never goes negative. Ordering more than is left fails with "Only 3 left in stock for X". | One transaction: lock the rows `FOR UPDATE` (in id order, so no deadlocks), check, subtract, insert, or roll everything back. Also `CHECK (stock >= 0)`. |
| R5 | A prescription can only be written for a completed visit that belongs to that doctor. | Service check; the table's composite foreign key makes doctor and patient match the appointment |
| R6 | Patients see only their own data, doctors only their own queue. | Ids always come from the JWT. Other people's records answer 404, so nothing leaks |
| R7 | Unique email, 10-digit Indian phone, password of at least 6 characters. | zod validation, a `UNIQUE` constraint on email, a `CHECK` on phone |
| R8 | Expired medicines cannot be ordered or prescribed; the pharmacist is warned. | Order and prescription services, dashboard alert and badges |
| R9 | A deactivated doctor disappears from search and cannot be booked. | Search and booking queries filter on `is_available` and the account's `is_active` |
| R10 | Every list is paginated; search is case-insensitive and partial. | Repositories (`ILIKE`, `LIMIT/OFFSET`); `%` and `_` typed by users are escaped |

### Edge cases handled

* **Two patients booking the same slot at the same moment:** the database index decides the winner, the loser gets 409 and the screen refreshes its slots.
* **Doctor deactivated after bookings exist:** their appointments stay in history, the admin is told how many upcoming ones are affected, they can no longer be rescheduled, and the doctor's login stops working on the very next request.
* **Deleting a medicine that is in a prescription:** medicines are only soft-deleted (`is_active`), so prescriptions and orders keep their history.
* **Account deletion versus history:** accounts are deactivated, not deleted, for the same reason.
* **Prices change after an order:** orders store the unit price that was paid.
* **A doctor changes timings while bookings exist:** the bookings are kept and the doctor is told how many fall outside the new hours.

## Security

bcrypt password hashes · JWT with an expiry and a pinned algorithm, and the user is reloaded from the database on every request, so deactivation is
immediate · a role check on every protected endpoint (401 for a missing or invalid token, 403 for the wrong role) · public registration can only create
patients · parameterised SQL everywhere · zod validation on every endpoint · Helmet, a CORS allow-list and a 100 KB body limit · rate limiting on login
(failed attempts) and registration · errors never reveal internals · secrets only in `.env`, which is git-ignored (`.env.example` is committed) ·
the CSV export neutralises formula injection.

## Documentation

* [`docs/API.md`](docs/API.md): every endpoint, who may call it, example bodies and errors. It is generated from one spec file, and a test checks the list
  against the real routes and the role table against the running API.
* [`docs/MediCare.postman_collection.json`](docs/MediCare.postman_collection.json): import into Postman, run a "Login as ..." request, then try anything.
* [`docs/ER_DIAGRAM.md`](docs/ER_DIAGRAM.md) (and [`ER_DIAGRAM.png`](docs/ER_DIAGRAM.png)): generated from the live schema.
* [`docs/INTERVIEW_NOTES.md`](docs/INTERVIEW_NOTES.md): why things were built the way they were.
* [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md): the final steps before sending.

## Project layout

```
medicare-shubham/
├── README.md
├── backend/               Express API
│   ├── src/               routes -> controllers -> services -> repositories, middleware, validators, utils
│   ├── scripts/           db:reset, db:dump, documentation generators
│   └── tests/             Jest + Supertest against a real PostgreSQL database
├── frontend/              React app (pages, components, hooks, context)
├── database/
│   ├── schema.sql         tables, constraints, indexes
│   ├── seed.sql           demo data
│   └── medicare_dump.sql  schema + data in one file (restore with one command)
└── docs/                  API reference, Postman collection, ER diagram, screenshots
```

## Seed data

13 users (1 admin, 6 doctors, 5 patients, 1 pharmacist) across 6 specializations · 18 medicines including 2 low-stock, 1 out-of-stock and 1 expired ·
24 appointments with all four statuses · 4 prescriptions with 2 to 3 medicines each · 7 lab tests and 8 lab bookings · 4 orders · 15 reviews.

## Testing

`npm test` in `backend/` runs 329 tests against a real PostgreSQL database that is rebuilt on every run. They cover authentication, every role rule,
the double-booking race, stock races and rollback, transactions that fail halfway, ownership checks, validation, CSV injection, PDF reports and the API
documentation itself.

The screens were also driven in a real browser (Chromium through Playwright) for every flow in the task, including the booking conflict and the
out-of-stock and "Only N left" messages. An automated accessibility scan (axe-core, WCAG 2.1 A and AA) found no violations on the pages of the four roles,
and the layouts were checked at 390 px wide with no horizontal scrolling. Those browser scripts are not part of this repository.

## Limitations

* Payments, SMS and email are simulated or absent. Orders are placed as Pending and a pharmacist marks them Delivered.
* "Forgot password" is an information page. Signed-in users can change their password under Profile.
* Lab reports are a simulated one-page PDF generated on download, not an uploaded file.
* The JWT is kept in `localStorage`, as the task describes. That is simple but readable by injected scripts; a production system would use an httpOnly cookie and refresh tokens.
* `zod` 3.x has a published advisory about memory use on very large arrays. Here it is limited by the 100 KB request cap; moving to zod 4 is a breaking change left for later.
* One clinic and one timezone (`APP_TIMEZONE`). Tested on Linux with PostgreSQL 16 only; there is no CI pipeline.
