# MediCare database: ER diagram

Generated from the live schema by `npm run docs:er` (backend/). GitHub draws the diagram below.
PK = primary key, FK = foreign key, UK = unique.

```mermaid
erDiagram
  appointments {
    bigint id PK, UK
    bigint patient_id UK, FK
    bigint doctor_id UK, FK
    date appointment_date
    time slot_time
    text reason
    appointment_status status
    numeric fee
    timestamptz created_at
    timestamptz updated_at
  }
  doctors {
    bigint id PK
    bigint user_id UK, FK
    varchar specialization
    varchar qualifications
    int experience_years
    numeric consultation_fee
    numeric rating
    text bio
    jsonb timings
    boolean is_available
    timestamptz created_at
    timestamptz updated_at
  }
  lab_bookings {
    bigint id PK
    bigint patient_id FK
    bigint lab_test_id FK
    bigint ordered_by_doctor_id FK
    date booking_date
    lab_status status
    text report_path
    timestamptz created_at
    timestamptz updated_at
  }
  lab_tests {
    bigint id PK
    varchar name UK
    text description
    numeric price
    int turnaround_hours
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }
  medicines {
    bigint id PK
    varchar name
    varchar category
    text description
    numeric price
    int stock
    date expiry_date
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }
  order_items {
    bigint id PK
    bigint order_id UK, FK
    bigint medicine_id UK, FK
    int quantity
    numeric unit_price
  }
  orders {
    bigint id PK
    bigint patient_id FK
    bigint prescription_id FK
    numeric total_amount
    order_status status
    timestamptz created_at
    timestamptz updated_at
  }
  patients {
    bigint id PK
    bigint user_id UK, FK
    int age
    varchar gender
    varchar blood_group
    text address
    text allergies
    varchar emergency_contact
    timestamptz created_at
    timestamptz updated_at
  }
  prescription_items {
    bigint id PK
    bigint prescription_id UK, FK
    bigint medicine_id UK, FK
    varchar dose
    varchar frequency
    varchar duration
    int quantity
  }
  prescriptions {
    bigint id PK, UK
    bigint appointment_id UK, FK
    bigint doctor_id FK
    bigint patient_id UK, FK
    text notes
    timestamptz created_at
    timestamptz updated_at
  }
  reviews {
    bigint id PK
    bigint appointment_id UK, FK
    bigint doctor_id FK
    bigint patient_id FK
    int rating
    text comment
    timestamptz created_at
  }
  symptom_map {
    bigint id PK
    varchar symptom
    varchar specialization
  }
  users {
    bigint id PK
    varchar name
    varchar email UK
    varchar password_hash
    varchar phone
    user_role role
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }
  users ||--o| doctors : "user_id"
  users ||--o| patients : "user_id"
  patients ||--o{ appointments : "patient_id"
  doctors ||--o{ appointments : "doctor_id"
  appointments ||--o| prescriptions : "appointment_id+doctor_id+patient_id"
  prescriptions ||--o{ prescription_items : "prescription_id"
  medicines ||--o{ prescription_items : "medicine_id"
  patients ||--o{ orders : "patient_id"
  prescriptions |o--o{ orders : "patient_id+prescription_id"
  orders ||--o{ order_items : "order_id"
  medicines ||--o{ order_items : "medicine_id"
  patients ||--o{ lab_bookings : "patient_id"
  lab_tests ||--o{ lab_bookings : "lab_test_id"
  doctors |o--o{ lab_bookings : "ordered_by_doctor_id"
  appointments ||--o| reviews : "appointment_id+doctor_id+patient_id"
```

## Reading the diagram

* `users` is the one login table. A user with role DOCTOR has exactly one row in `doctors`, a PATIENT one row in `patients` (1 to 1).
* `appointments` links a patient to a doctor for a date and a slot. The partial unique index
  `ux_appointments_doctor_slot (doctor_id, appointment_date, slot_time) WHERE status <> 'CANCELLED'` is what makes double-booking impossible at database level.
  A second index (`ux_appointments_patient_slot`) stops one patient holding two active appointments at the same time.
* A `prescriptions` row belongs to exactly one appointment (unique `appointment_id`) and its doctor and patient must match that appointment (composite foreign key).
* `orders` and `order_items` keep the **price paid** (`unit_price`), so later price changes do not rewrite history. `medicines.stock` has a CHECK (stock >= 0).
* `lab_bookings` can record which doctor ordered the test; `reviews` allows one review per completed appointment.
* `symptom_map` maps a symptom word to a specialization so "fever" finds a General Physician.
