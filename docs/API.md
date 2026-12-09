# MediCare API reference

Base URL: `http://localhost:5000/api/v1` · 56 endpoints · JSON unless stated.

> Generated from [`api-spec.js`](./api-spec.js) by `npm run docs:api`. The test suite (`backend/tests/docs.test.js`)
> checks this list against the real routes and checks the role rules below against the running API, so it cannot drift.
> A ready-to-import Postman collection is in [`MediCare.postman_collection.json`](./MediCare.postman_collection.json).

## Conventions

**Authentication.** `POST /auth/login` returns a JWT. Send it as `Authorization: Bearer <token>` on every protected call.
There is no logout endpoint: tokens are stateless and expire (`JWT_EXPIRES_IN`), so "logout" is the client discarding the token.
A user who is deactivated is rejected on their very next request.

**Status codes.** `200` ok · `201` created · `204` no content · `400` validation or business rule · `401` missing/invalid/expired token ·
`403` signed in but role not allowed · `404` not found (also used for other people's records, so nothing leaks) · `409` conflict (slot taken, duplicate, wrong state) · `429` too many login attempts · `500` unexpected.

**Errors** always have the same shape:

```json
{
  "message": "Only 3 left in stock for Cetirizine 10mg",
  "status": 400,
  "timestamp": "2026-12-08T09:30:00.000Z",
  "errors": [{ "field": "items.0.quantity", "message": "Only 3 left in stock for Cetirizine 10mg" }]
}
```

`errors` (field-level detail) is present for validation and stock problems.

**Pagination.** List endpoints take `page` (from 1) and `limit` and return `{ data: [...], pagination: { page, limit, total, totalPages } }`.

**Dates and times.** Dates are `YYYY-MM-DD`, times are `HH:MM` (24 hour) in the clinic's timezone (`GET /meta`). Money is in rupees.

**Search** is case-insensitive and partial; `%` and `_` typed by a user are treated as plain characters.

## Who can call what

| Endpoint | Public | Patient | Doctor | Pharmacist | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| `GET /health` | ✓ |  |  |  |  |
| `GET /meta` | ✓ |  |  |  |  |
| `POST /auth/register` | ✓ |  |  |  |  |
| `POST /auth/login` | ✓ |  |  |  |  |
| `GET /auth/me` |  | ✓ | ✓ | ✓ | ✓ |
| `PATCH /auth/password` |  | ✓ | ✓ | ✓ | ✓ |
| `GET /profile` |  | ✓ | ✓ | ✓ | ✓ |
| `PUT /profile` |  | ✓ | ✓ | ✓ | ✓ |
| `GET /doctors` |  | ✓ |  |  | ✓ |
| `GET /doctors/specializations` |  | ✓ |  |  | ✓ |
| `GET /doctors/:id` |  | ✓ |  |  | ✓ |
| `GET /doctors/:id/slots` |  | ✓ |  |  | ✓ |
| `GET /doctors/:id/availability` |  | ✓ |  |  | ✓ |
| `POST /appointments` |  | ✓ |  |  | ✓ |
| `GET /appointments/mine` |  | ✓ |  |  |  |
| `GET /appointments` |  |  | ✓ |  | ✓ |
| `GET /appointments/queue` |  |  | ✓ |  |  |
| `GET /appointments/stats` |  |  | ✓ |  |  |
| `GET /appointments/:id` |  | ✓ | ✓ |  | ✓ |
| `PATCH /appointments/:id/cancel` |  | ✓ |  |  | ✓ |
| `PATCH /appointments/:id/reschedule` |  | ✓ |  |  | ✓ |
| `PATCH /appointments/:id/status` |  |  | ✓ |  | ✓ |
| `POST /prescriptions` |  |  | ✓ |  |  |
| `PUT /prescriptions/:id` |  |  | ✓ |  |  |
| `GET /prescriptions` |  | ✓ | ✓ |  | ✓ |
| `GET /prescriptions/:id` |  | ✓ | ✓ |  | ✓ |
| `GET /medicines` |  | ✓ | ✓ | ✓ | ✓ |
| `GET /medicines/categories` |  | ✓ | ✓ | ✓ | ✓ |
| `POST /medicines` |  |  |  | ✓ | ✓ |
| `PUT /medicines/:id` |  |  |  | ✓ | ✓ |
| `DELETE /medicines/:id` |  |  |  | ✓ | ✓ |
| `POST /medicines/:id/restock` |  |  |  | ✓ | ✓ |
| `POST /orders` |  | ✓ |  |  |  |
| `GET /orders/mine` |  | ✓ |  |  |  |
| `GET /orders/:id` |  | ✓ |  | ✓ | ✓ |
| `PATCH /orders/:id/cancel` |  | ✓ |  | ✓ | ✓ |
| `GET /pharmacy/dashboard` |  |  |  | ✓ | ✓ |
| `GET /pharmacy/orders` |  |  |  | ✓ | ✓ |
| `PATCH /pharmacy/orders/:id/fulfil` |  |  |  | ✓ | ✓ |
| `GET /lab-tests` |  | ✓ | ✓ | ✓ | ✓ |
| `POST /lab-bookings` |  | ✓ | ✓ |  |  |
| `GET /lab-bookings` |  | ✓ | ✓ |  | ✓ |
| `PATCH /lab-bookings/:id/status` |  |  |  |  | ✓ |
| `GET /lab-bookings/:id/report` |  | ✓ | ✓ |  | ✓ |
| `POST /reviews` |  | ✓ |  |  |  |
| `GET /patients/me/dashboard` |  | ✓ |  |  |  |
| `GET /admin/dashboard` |  |  |  |  | ✓ |
| `GET /admin/users` |  |  |  |  | ✓ |
| `POST /admin/doctors` |  |  |  |  | ✓ |
| `PUT /admin/doctors/:id` |  |  |  |  | ✓ |
| `POST /admin/patients` |  |  |  |  | ✓ |
| `PUT /admin/patients/:id` |  |  |  |  | ✓ |
| `POST /admin/staff` |  |  |  |  | ✓ |
| `PATCH /admin/users/:id/status` |  |  |  |  | ✓ |
| `GET /admin/search` |  |  |  |  | ✓ |
| `GET /admin/export/:type` |  |  |  |  | ✓ |

## System

### `GET /health`

**Who:** Public (no token)

Liveness check. Also reports whether the database answers.

**Success:** `200 { status, database }`

### `GET /meta`

**Who:** Public (no token)

The clinic's timezone and current date/time, so date pickers agree with the server's "today".

**Success:** `200 { timezone, today, time }`

## Auth

### `POST /auth/register`

**Who:** Public (no token)

Public registration. Always creates a **PATIENT**; a `role` in the body is ignored.

**Request body**

```json
{
  "name": "Ravi Kumar",
  "email": "ravi@example.com",
  "phone": "9876543210",
  "password": "ravi1234"
}
```

**Success:** `201 { user, token }`

**Errors:** 400 validation, 409 email already registered

### `POST /auth/login`

**Who:** Public (no token)

Sign in. `role` is optional: the role card chosen on the login screen, checked after the password.

**Request body**

```json
{
  "email": "priya@medicare.in",
  "password": "patient123",
  "role": "PATIENT"
}
```

**Success:** `200 { user, token }` (JWT with id, email, role)

**Errors:** 400 validation, 401 wrong email or password, 403 deactivated account or wrong role card, 429 too many attempts

### `GET /auth/me`

**Who:** Any signed-in user

The signed-in user (reloaded from the database on every request).

**Success:** `200 { user }`

### `PATCH /auth/password`

**Who:** Any signed-in user

Change your own password.

**Request body**

```json
{
  "currentPassword": "patient123",
  "newPassword": "patient456"
}
```

**Success:** `200 { message }`

**Errors:** 400 validation or wrong current password

### `GET /profile`

**Who:** Any signed-in user

Your account plus your patient or doctor profile.

**Success:** `200 { user }`

### `PUT /profile`

**Who:** Any signed-in user

Edit your own profile. Patients: health details. Doctors: specialization, fee, bio, timings. Pharmacists and admins: name and phone only. Role, email and status cannot be changed here.

**Request body**

```json
{
  "name": "Priya Patel",
  "phone": "9811122233",
  "age": 29,
  "gender": "FEMALE",
  "bloodGroup": "B+",
  "allergies": "Penicillin",
  "address": "Delhi",
  "emergencyContact": "9822233344"
}
```

**Success:** `200 { user, appointmentsOutsideNewTimings? }` (the count is returned for doctors who change timings)

**Errors:** 400 validation

## Doctors

### `GET /doctors`

**Who:** Patient, Admin

Search doctors. Deactivated doctors never appear.

`q` matches name, specialization or a symptom ("fever" finds the General Physician). Case-insensitive, partial.

**Query parameters**

| Name | Example |
|---|---|
| `q` | `fever` |
| `specialization` | `Cardiologist` |
| `minExperience` | `5` |
| `minRating` | `4` |
| `minFee` | `300` |
| `maxFee` | `900` |
| `availability` | `today | tomorrow` |
| `sort` | `rating | fee_asc | fee_desc | experience` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data: [doctor + nextAvailable], pagination }`

### `GET /doctors/specializations`

**Who:** Patient, Admin

Specializations that have at least one bookable doctor (for the filter chips).

**Success:** `200 { data: [{ name, doctors }] }`

### `GET /doctors/:id`

**Who:** Patient, Admin

Doctor profile with timings, weekly off days, next slot and recent reviews.

**Success:** `200` doctor object

**Errors:** 404 unknown or deactivated doctor

### `GET /doctors/:id/slots`

**Who:** Patient, Admin

Live slots for one date. Each slot is `AVAILABLE`, `BOOKED` or `PAST`. A day off returns `dayOff: true` and no slots.

**Query parameters**

| Name | Example |
|---|---|
| `date` | `2026-12-15` |

**Success:** `200 { doctorId, date, dayOff, slotMinutes, slots: [{ time, status }] }`

**Errors:** 400 past date, date more than 60 days ahead or malformed; 404 doctor

### `GET /doctors/:id/availability`

**Who:** Patient, Admin

Per-day summary for the booking calendar.

**Query parameters**

| Name | Example |
|---|---|
| `from` | `2026-12-08` |
| `days` | `30` |

**Success:** `200 { doctorId, days: [{ date, working, freeSlots }] }`

## Appointments

### `POST /appointments`

**Who:** Patient, Admin

Book a slot. A patient books for themselves (any `patientId` is ignored). An admin must send `patientId`.

**Request body**

```json
{
  "doctorId": 1,
  "date": "2026-12-15",
  "time": "10:00",
  "reason": "Chest pain since 2 days"
}
```

**Success:** `201 { appointment }`

**Errors:** 400 past, off-day or invalid slot; 404 doctor unavailable; **409 slot already booked** or the patient already has an appointment at that time

### `GET /appointments/mine`

**Who:** Patient

Your appointments. `view`: upcoming (confirmed and in the future), past, all.

**Query parameters**

| Name | Example |
|---|---|
| `view` | `upcoming | past | all` |
| `status` | `CONFIRMED` |
| `q` | `search` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data, pagination }`

### `GET /appointments`

**Who:** Doctor, Admin

Doctor: your own appointments. Admin: all appointments, optionally for one `doctorId`.

**Query parameters**

| Name | Example |
|---|---|
| `view` | `all` |
| `status` | `COMPLETED` |
| `doctorId` | `1` |
| `date` | `2026-12-08` |
| `q` | `search` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data, pagination }`

### `GET /appointments/queue`

**Who:** Doctor

The doctor's queue for a day (default today), in slot order, with a summary.

**Query parameters**

| Name | Example |
|---|---|
| `date` | `2026-12-08` |

**Success:** `200 { date, summary, data }`

### `GET /appointments/stats`

**Who:** Doctor

Numbers for the doctor's dashboard cards.

**Success:** `200 { todayTotal, todayPending, todayCompleted, nextSevenDays, patientsSeen, rating, reviewCount }`

### `GET /appointments/:id`

**Who:** Patient, Doctor, Admin

One appointment. Someone else's appointment looks like it does not exist.

**Success:** `200 { appointment }`

**Errors:** 404

### `PATCH /appointments/:id/cancel`

**Who:** Patient, Admin

Cancel a future confirmed appointment and release the slot.

**Success:** `200 { appointment }`

**Errors:** 400 completed, cancelled, missed or already past; 404

### `PATCH /appointments/:id/reschedule`

**Who:** Patient, Admin

Move a future confirmed appointment to another valid free slot of the same doctor.

**Request body**

```json
{
  "date": "2026-12-16",
  "time": "11:00"
}
```

**Success:** `200 { appointment }`

**Errors:** 400 invalid slot or same slot; 404; 409 slot taken

### `PATCH /appointments/:id/status`

**Who:** Doctor, Admin

Mark a visit COMPLETED or NO_SHOW. Doctors: own patients only. Only CONFIRMED visits that are not on a later day.

**Request body**

```json
{
  "status": "COMPLETED"
}
```

**Success:** `200 { appointment }`

**Errors:** 400 wrong state or future day; 404

## Prescriptions

### `POST /prescriptions`

**Who:** Doctor

Write the prescription for a COMPLETED visit of your own patient. One per visit.

**Request body**

```json
{
  "appointmentId": 4,
  "notes": "Drink warm water.",
  "items": [
    {
      "medicineId": 1,
      "dose": "1 tab",
      "frequency": "Twice daily",
      "duration": "5 days",
      "quantity": 10
    }
  ]
}
```

**Success:** `201 { prescription }`

**Errors:** 400 validation, visit not completed, expired or inactive medicine; 404 not your appointment; 409 already has a prescription

### `PUT /prescriptions/:id`

**Who:** Doctor

Replace advice and medicines of your own prescription (all or nothing).

**Request body**

```json
{
  "notes": "Updated advice",
  "items": [
    {
      "medicineId": 1,
      "dose": "1 tab",
      "frequency": "Once daily",
      "duration": "3 days",
      "quantity": 3
    }
  ]
}
```

**Success:** `200 { prescription }`

**Errors:** 400; 404

### `GET /prescriptions`

**Who:** Patient, Doctor, Admin

Patient: own. Doctor: ones you wrote. Admin: all (read only).

**Query parameters**

| Name | Example |
|---|---|
| `q` | `medicine, patient or doctor` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data, pagination }`

### `GET /prescriptions/:id`

**Who:** Patient, Doctor, Admin

Full prescription with medicines, doses, prices and whether each can be ordered.

**Success:** `200 { prescription }`

**Errors:** 404

## Pharmacy

### `GET /medicines`

**Who:** Any signed-in user

The medicine master list with live stock status (`IN_STOCK`, `LOW_STOCK` under 10, `OUT_OF_STOCK`) and expiry flags. Deactivated medicines are hidden except for pharmacists/admins who pass `includeInactive=true`.

**Query parameters**

| Name | Example |
|---|---|
| `q` | `para` |
| `category` | `Analgesic` |
| `stock` | `in | low | out | expired` |
| `ids` | `1,2,3` |
| `includeInactive` | `true` |
| `page` | `1` |
| `limit` | `12` |

**Success:** `200 { data, pagination }`

### `GET /medicines/categories`

**Who:** Any signed-in user

Distinct categories of active medicines.

**Success:** `200 { data: [string] }`

### `POST /medicines`

**Who:** Pharmacist, Admin

Add a medicine.

**Request body**

```json
{
  "name": "Cough Syrup 100ml",
  "category": "Cough & Cold",
  "description": "For dry cough",
  "price": 85.5,
  "stock": 30,
  "expiryDate": "2030-01-01"
}
```

**Success:** `201 { medicine }`

**Errors:** 400 validation (negative price/stock, past expiry); 409 duplicate name

### `PUT /medicines/:id`

**Who:** Pharmacist, Admin

Edit a medicine, or reactivate it with `isActive: true`.

**Request body**

```json
{
  "name": "Cough Syrup 100ml",
  "category": "Cough & Cold",
  "description": "",
  "price": 90,
  "stock": 25,
  "expiryDate": "2030-01-01",
  "isActive": true
}
```

**Success:** `200 { medicine }`

**Errors:** 400; 404; 409

### `DELETE /medicines/:id`

**Who:** Pharmacist, Admin

Soft delete (deactivate). History keeps pointing at the row.

**Success:** `204`

**Errors:** 404

### `POST /medicines/:id/restock`

**Who:** Pharmacist, Admin

Add units to the stock atomically.

**Request body**

```json
{
  "quantity": 25
}
```

**Success:** `200 { medicine }`

**Errors:** 400; 404

### `POST /orders`

**Who:** Patient

Place an order. One transaction locks the medicine rows, checks stock and expiry, subtracts stock and writes the order. Prices come from the database.

**Request body**

```json
{
  "items": [
    {
      "medicineId": 1,
      "quantity": 2
    },
    {
      "medicineId": 6,
      "quantity": 1
    }
  ],
  "prescriptionId": 1
}
```

**Success:** `201 { order }`

**Errors:** **400 `Only 3 left in stock for X`**, `X is out of stock`, `X has expired and cannot be ordered` (nothing is changed); 404 prescription not yours

### `GET /orders/mine`

**Who:** Patient

Your orders.

**Query parameters**

| Name | Example |
|---|---|
| `status` | `PENDING | DELIVERED | CANCELLED` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data, pagination }`

### `GET /orders/:id`

**Who:** Patient, Pharmacist, Admin

One order with its lines. Patients: own only.

**Success:** `200 { order }`

**Errors:** 404

### `PATCH /orders/:id/cancel`

**Who:** Patient, Pharmacist, Admin

Cancel a PENDING order and return the stock (once).

**Success:** `200 { order }`

**Errors:** 400 delivered or already cancelled; 404

### `GET /pharmacy/dashboard`

**Who:** Pharmacist, Admin

Pharmacist dashboard: counts, low-stock and expired alerts, pending orders.

**Success:** `200 { kpis, stockAlerts, expiredMedicines, pendingOrders }`

### `GET /pharmacy/orders`

**Who:** Pharmacist, Admin

All orders. Search by patient name or order number.

**Query parameters**

| Name | Example |
|---|---|
| `status` | `PENDING` |
| `q` | `priya or #2` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data, pagination }`

### `PATCH /pharmacy/orders/:id/fulfil`

**Who:** Pharmacist, Admin

Pending to Delivered.

**Success:** `200 { order }`

**Errors:** 404; 409 not pending

## Lab

### `GET /lab-tests`

**Who:** Any signed-in user

The lab test catalogue.

**Query parameters**

| Name | Example |
|---|---|
| `q` | `thyroid` |
| `page` | `1` |
| `limit` | `20` |

**Success:** `200 { data, pagination }`

### `POST /lab-bookings`

**Who:** Patient, Doctor

Patient: book for yourself. Doctor: order for the patient of one of your own visits (`appointmentId` required).

**Request body**

```json
{
  "labTestId": 1,
  "bookingDate": "2026-12-09"
}
```

**Success:** `201 { booking }`

**Errors:** 400 past/too-far date, missing visit; 404 test or visit; 409 same test already booked that day

### `GET /lab-bookings`

**Who:** Patient, Doctor, Admin

Patient: own. Doctor: tests you ordered. Admin: all.

**Query parameters**

| Name | Example |
|---|---|
| `status` | `BOOKED | SAMPLE_COLLECTED | REPORT_READY` |
| `q` | `test or patient` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data, pagination }`

### `PATCH /lab-bookings/:id/status`

**Who:** Admin

Move a booking forward one step: BOOKED, then SAMPLE_COLLECTED, then REPORT_READY.

**Request body**

```json
{
  "status": "SAMPLE_COLLECTED"
}
```

**Success:** `200 { booking }`

**Errors:** 400 step skipped or repeated; 404

### `GET /lab-bookings/:id/report`

**Who:** Patient, Doctor, Admin

Download the (simulated) report as a PDF once the booking is REPORT_READY.

**Success:** `200 application/pdf`

**Errors:** 404; 409 report not ready

### `POST /reviews`

**Who:** Patient

Review a COMPLETED visit once. The doctor's rating is recomputed from the real reviews.

**Request body**

```json
{
  "appointmentId": 5,
  "rating": 5,
  "comment": "Clear explanation"
}
```

**Success:** `201 { review }`

**Errors:** 400 visit not completed or rating outside 1 to 5; 404; 409 already reviewed

### `GET /patients/me/dashboard`

**Who:** Patient

Patient dashboard: KPIs, next appointment, recent visits and notifications (all derived from real data).

**Success:** `200 { kpis, nextAppointment, recentVisits, notifications }`

## Admin

### `GET /admin/dashboard`

**Who:** Admin

KPIs, chart data (7-day appointments, patients by department, 7-day revenue) and tables.

**Success:** `200 { kpis, charts, latestAppointments, lowStock, recentRegistrations }`

### `GET /admin/users`

**Who:** Admin

List accounts with role, status and search filters.

**Query parameters**

| Name | Example |
|---|---|
| `role` | `DOCTOR` |
| `status` | `active | inactive` |
| `q` | `name, email, phone` |
| `page` | `1` |
| `limit` | `10` |

**Success:** `200 { data, pagination }`

### `POST /admin/doctors`

**Who:** Admin

Create a doctor account and profile (this is how doctors are created). Default timings Mon to Fri unless `timings` is sent.

**Request body**

```json
{
  "name": "Dr. Sunita Verma",
  "email": "dr.verma@medicare.in",
  "password": "doctor123",
  "phone": "9876500001",
  "specialization": "Gynecologist",
  "qualifications": "MBBS, MS",
  "experienceYears": 10,
  "consultationFee": 750,
  "bio": "Women's health"
}
```

**Success:** `201 { user }`

**Errors:** 400; 409 email exists

### `PUT /admin/doctors/:id`

**Who:** Admin

Edit a doctor. `:id` is the **user** id.

**Request body**

```json
{
  "name": "Dr. Sunita Verma",
  "phone": "9876500001",
  "specialization": "Gynecologist",
  "qualifications": "MBBS, MS",
  "experienceYears": 11,
  "consultationFee": 800,
  "bio": null
}
```

**Success:** `200 { user }`

**Errors:** 400; 404

### `POST /admin/patients`

**Who:** Admin

Create a patient account.

**Request body**

```json
{
  "name": "Meena Rao",
  "email": "meena@example.com",
  "password": "meena123",
  "phone": "9876500002",
  "age": 41,
  "gender": "FEMALE",
  "bloodGroup": "A+"
}
```

**Success:** `201 { user }`

**Errors:** 400; 409

### `PUT /admin/patients/:id`

**Who:** Admin

Edit a patient. `:id` is the **user** id.

**Request body**

```json
{
  "name": "Meena Rao",
  "phone": "9876500002",
  "age": 42
}
```

**Success:** `200 { user }`

**Errors:** 400; 404

### `POST /admin/staff`

**Who:** Admin

Create a PHARMACIST or ADMIN account.

**Request body**

```json
{
  "name": "Pharmacy Lead",
  "email": "lead@medicare.in",
  "password": "lead1234",
  "role": "PHARMACIST"
}
```

**Success:** `201 { user }`

**Errors:** 400; 409

### `PATCH /admin/users/:id/status`

**Who:** Admin

Activate or deactivate any account (not your own). Deactivating a doctor also hides them from search; existing appointments stay. Sessions stop working immediately.

**Request body**

```json
{
  "active": false
}
```

**Success:** `200 { user, affectedUpcomingAppointments? }`

**Errors:** 400 own account; 404

### `GET /admin/search`

**Who:** Admin

Search people, appointments, medicines, orders and prescriptions at once.

**Query parameters**

| Name | Example |
|---|---|
| `q` | `priya` |

**Success:** `200 { users, appointments, medicines, orders, prescriptions }`

### `GET /admin/export/:type`

**Who:** Admin

CSV export. `type`: appointments, patients, doctors, orders, medicines. Cells that start with `=`, `+`, `-` or `@` are neutralised against CSV injection.

**Success:** `200 text/csv`

**Errors:** 400 unknown type
