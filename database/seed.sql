-- =====================================================================
-- MediCare - seed data | run AFTER schema.sql
-- Re-runnable: TRUNCATEs every table first (DEV USE ONLY).
-- All dates are relative to CURRENT_DATE so "today" and "upcoming" are
-- always meaningful. Keep this file ASCII-only.
--
-- DEMO LOGINS (passwords are bcrypt-hashed below, never stored plain):
--   admin@medicare.in   / admin123    (ADMIN)
--   dr.rao@medicare.in  / doctor123   (DOCTOR)   other doctors: dr.khan, dr.iyer,
--                                                dr.nair, dr.shah, dr.das @medicare.in
--   priya@medicare.in   / patient123  (PATIENT)  others: aarav, rohan, sneha, neha @medicare.in
--   pharma@medicare.in  / pharma123   (PHARMACIST)
-- =====================================================================

\set ON_ERROR_STOP on

BEGIN;

-- "today" must be the clinic's today, whatever timezone the database server runs in
SET LOCAL TIME ZONE 'Asia/Kolkata';

TRUNCATE reviews, symptom_map, lab_bookings, lab_tests, order_items, orders,
         prescription_items, prescriptions, appointments, medicines,
         patients, doctors, users
         RESTART IDENTITY CASCADE;

-- ---------------------------------------------------------------------
-- USERS (13): 1 admin, 6 doctors, 1 pharmacist, 5 patients
-- ---------------------------------------------------------------------
INSERT INTO users (id, name, email, password_hash, phone, role) VALUES
 (1,  'Admin User',      'admin@medicare.in',  '$2b$10$z9kAf0stm137otzG.2XQHuWrnk0lBTXf/O8BFa9ea6OZlUE4.lc/q',      '9810000001', 'ADMIN'),
 (2,  'Dr. Ananya Rao',  'dr.rao@medicare.in', '$2b$10$CWp2Hsn9Q.rRjnfvqlR2sulzUPut..PomMla.46k3dNmmO0ld/o82',     '9810000002', 'DOCTOR'),
 (3,  'Dr. Vikram Khan', 'dr.khan@medicare.in','$2b$10$CWp2Hsn9Q.rRjnfvqlR2sulzUPut..PomMla.46k3dNmmO0ld/o82',     '9810000003', 'DOCTOR'),
 (4,  'Dr. Meera Iyer',  'dr.iyer@medicare.in','$2b$10$CWp2Hsn9Q.rRjnfvqlR2sulzUPut..PomMla.46k3dNmmO0ld/o82',     '9810000004', 'DOCTOR'),
 (5,  'Dr. Arjun Nair',  'dr.nair@medicare.in','$2b$10$CWp2Hsn9Q.rRjnfvqlR2sulzUPut..PomMla.46k3dNmmO0ld/o82',     '9810000005', 'DOCTOR'),
 (6,  'Dr. Kavya Shah',  'dr.shah@medicare.in','$2b$10$CWp2Hsn9Q.rRjnfvqlR2sulzUPut..PomMla.46k3dNmmO0ld/o82',     '9810000006', 'DOCTOR'),
 (7,  'Dr. Rohit Das',   'dr.das@medicare.in', '$2b$10$CWp2Hsn9Q.rRjnfvqlR2sulzUPut..PomMla.46k3dNmmO0ld/o82',     '9810000007', 'DOCTOR'),
 (8,  'Pharmacy Desk',   'pharma@medicare.in', '$2b$10$CjTeUQxlKw09QXVU7HQg4eZbB7RgxMsyGstnyuwa.NmQsB1847xQK', '9810000008', 'PHARMACIST'),
 (9,  'Priya Patel',     'priya@medicare.in',  '$2b$10$Y8InYtF/00wuFB7jF0bPIOgZhjKoIq6aN2bOPLzf.llS6.vCbw/DK',    '9820000001', 'PATIENT'),
 (10, 'Aarav Sharma',    'aarav@medicare.in',  '$2b$10$Y8InYtF/00wuFB7jF0bPIOgZhjKoIq6aN2bOPLzf.llS6.vCbw/DK',    '9820000002', 'PATIENT'),
 (11, 'Rohan Mehta',     'rohan@medicare.in',  '$2b$10$Y8InYtF/00wuFB7jF0bPIOgZhjKoIq6aN2bOPLzf.llS6.vCbw/DK',    '9820000003', 'PATIENT'),
 (12, 'Sneha Reddy',     'sneha@medicare.in',  '$2b$10$Y8InYtF/00wuFB7jF0bPIOgZhjKoIq6aN2bOPLzf.llS6.vCbw/DK',    '9820000004', 'PATIENT'),
 (13, 'Neha Gupta',      'neha@medicare.in',   '$2b$10$Y8InYtF/00wuFB7jF0bPIOgZhjKoIq6aN2bOPLzf.llS6.vCbw/DK',    '9820000005', 'PATIENT');

-- ---------------------------------------------------------------------
-- DOCTORS (6). Weekly off = a weekday with an empty list. Sunday is off for all.
-- ---------------------------------------------------------------------
INSERT INTO doctors (id, user_id, specialization, qualifications, experience_years,
                     consultation_fee, bio, timings, is_available) VALUES
 (1, 2, 'Cardiologist', 'MBBS, MD (Cardiology)', 14, 800,
  'Senior cardiologist focused on preventive cardiology, hypertension and heart-failure care.',
  '{"slotMinutes":30,"weekly":{"mon":[["10:00","13:00"],["14:00","17:00"]],"tue":[["10:00","13:00"],["14:00","17:00"]],"wed":[["10:00","13:00"],["14:00","17:00"]],"thu":[["10:00","13:00"],["14:00","17:00"]],"fri":[["10:00","13:00"],["14:00","17:00"]],"sat":[["10:00","13:00"]],"sun":[]}}'::jsonb,
  TRUE),
 (2, 3, 'Dermatologist', 'MBBS, MD (Dermatology)', 9, 600,
  'Treats acne, eczema, allergies and hair and nail disorders with an evidence-based approach.',
  '{"slotMinutes":30,"weekly":{"mon":[["10:00","14:00"]],"tue":[],"wed":[["10:00","14:00"]],"thu":[],"fri":[["10:00","14:00"]],"sat":[],"sun":[]}}'::jsonb,
  TRUE),
 (3, 4, 'Pediatrician', 'MBBS, DCH, MD (Pediatrics)', 12, 700,
  'Child health specialist: vaccinations, growth monitoring and common childhood illnesses.',
  '{"slotMinutes":30,"weekly":{"mon":[["09:00","13:00"]],"tue":[["09:00","13:00"]],"wed":[["09:00","13:00"]],"thu":[["09:00","13:00"]],"fri":[["09:00","13:00"]],"sat":[["09:00","12:00"]],"sun":[]}}'::jsonb,
  TRUE),
 (4, 5, 'Orthopedic', 'MBBS, MS (Orthopaedics)', 11, 900,
  'Joint, bone and sports-injury specialist with a focus on non-surgical recovery plans.',
  '{"slotMinutes":30,"weekly":{"mon":[["10:00","13:00"],["15:00","18:00"]],"tue":[["10:00","13:00"],["15:00","18:00"]],"wed":[["10:00","13:00"],["15:00","18:00"]],"thu":[["10:00","13:00"],["15:00","18:00"]],"fri":[["10:00","13:00"],["15:00","18:00"]],"sat":[["10:00","13:00"]],"sun":[]}}'::jsonb,
  TRUE),
 (5, 6, 'General Physician', 'MBBS, MD (General Medicine)', 7, 500,
  'First point of contact for fever, infections, lifestyle disease and general health checks.',
  '{"slotMinutes":30,"weekly":{"mon":[["10:00","13:00"],["14:00","18:00"]],"tue":[["10:00","13:00"],["14:00","18:00"]],"wed":[["10:00","13:00"],["14:00","18:00"]],"thu":[["10:00","13:00"],["14:00","18:00"]],"fri":[["10:00","13:00"],["14:00","18:00"]],"sat":[["10:00","13:00"]],"sun":[]}}'::jsonb,
  TRUE),
 (6, 7, 'Neurologist', 'MBBS, MD, DM (Neurology)', 15, 1000,
  'Specialises in migraine, epilepsy, neuropathy and stroke rehabilitation.',
  '{"slotMinutes":30,"weekly":{"mon":[["11:00","15:00"]],"tue":[["11:00","15:00"]],"wed":[["11:00","15:00"]],"thu":[["11:00","15:00"]],"fri":[["11:00","15:00"]],"sat":[],"sun":[]}}'::jsonb,
  TRUE);

-- ---------------------------------------------------------------------
-- PATIENTS (5)
-- ---------------------------------------------------------------------
INSERT INTO patients (id, user_id, age, gender, blood_group, address, allergies, emergency_contact) VALUES
 (1, 9,  28, 'FEMALE', 'B+',  'Saket, New Delhi',        'Penicillin',  '9830000001'),
 (2, 10, 34, 'MALE',   'O+',  'Dwarka, New Delhi',       NULL,          '9830000002'),
 (3, 11, 41, 'MALE',   'A+',  'Rohini, New Delhi',       'Dust',        '9830000003'),
 (4, 12, 31, 'FEMALE', 'AB+', 'Lajpat Nagar, New Delhi', NULL,          '9830000004'),
 (5, 13, 36, 'FEMALE', 'O-',  'Noida, Uttar Pradesh',    'Sulfa drugs', '9830000005');

-- ---------------------------------------------------------------------
-- MEDICINES (18): normal, low stock (<10), out of stock, and one expired
-- ---------------------------------------------------------------------
INSERT INTO medicines (id, name, category, description, price, stock, expiry_date) VALUES
 (1,  'Paracetamol 650',         'Analgesic / Antipyretic', 'Relief from fever and mild to moderate pain.',        32,  120, CURRENT_DATE + 540),
 (2,  'Cetirizine 10mg',         'Antihistamine',           'Allergy and cold symptom relief.',                    18,  8,   CURRENT_DATE + 400),  -- LOW STOCK
 (3,  'Azithromycin 250',        'Antibiotic',              'Macrolide antibiotic for bacterial infections.',      145, 0,   CURRENT_DATE + 300),  -- OUT OF STOCK
 (4,  'Vitamin C 500mg',         'Supplement',              'Immunity support supplement.',                        12,  200, CURRENT_DATE + 600),
 (5,  'Omeprazole 20mg',         'Antacid / PPI',           'Reduces stomach acid; used for acidity and GERD.',    45,  85,  CURRENT_DATE + 450),
 (6,  'Amoxicillin 500',         'Antibiotic',              'Penicillin-type antibiotic.',                         98,  60,  CURRENT_DATE + 330),
 (7,  'Ibuprofen 400',           'Analgesic / NSAID',       'Pain and inflammation relief.',                       28,  90,  CURRENT_DATE + 420),
 (8,  'Metformin 500',           'Antidiabetic',            'First-line medicine for type 2 diabetes.',            22,  7,   CURRENT_DATE + 380),  -- LOW STOCK
 (9,  'Amlodipine 5mg',          'Antihypertensive',        'Calcium channel blocker for high blood pressure.',    35,  70,  CURRENT_DATE + 500),
 (10, 'Atorvastatin 10mg',       'Statin',                  'Lowers cholesterol.',                                 60,  55,  CURRENT_DATE + 480),
 (11, 'Pantoprazole 40mg',       'Antacid / PPI',           'Acid reducer for gastric ulcers and reflux.',         52,  100, CURRENT_DATE + 400),
 (12, 'Cough Syrup 100ml',       'Cough & Cold',            'Dextromethorphan-based cough suppressant.',           85,  40,  CURRENT_DATE + 250),
 (13, 'ORS Sachet',              'Rehydration',             'Oral rehydration salts.',                             20,  150, CURRENT_DATE + 700),
 (14, 'Diclofenac Gel 30g',      'Topical NSAID',           'Topical gel for joint and muscle pain.',              95,  30,  CURRENT_DATE + 360),
 (15, 'Clotrimazole Cream 15g',  'Antifungal',              'Cream for fungal skin infections.',                   70,  45,  CURRENT_DATE + 450),
 (16, 'Loratadine 10mg',         'Antihistamine',           'Non-drowsy allergy relief.',                          25,  65,  CURRENT_DATE + 390),
 (17, 'Salbutamol Inhaler',      'Respiratory',             'Quick relief inhaler for asthma and wheeze.',         130, 25,  CURRENT_DATE + 320),
 (18, 'Domperidone 10mg',        'Anti-nausea',             'Relieves nausea and vomiting.',                       24,  40,  CURRENT_DATE - 30);   -- EXPIRED

-- ---------------------------------------------------------------------
-- APPOINTMENTS (24, mixed statuses)
-- patient ids: 1 Priya, 2 Aarav, 3 Rohan, 4 Sneha, 5 Neha
-- doctor ids : 1 Rao, 2 Khan, 3 Iyer, 4 Nair, 5 Shah, 6 Das
-- nm = next Monday. Fee is copied from the doctor's current fee.
-- ---------------------------------------------------------------------
INSERT INTO appointments (id, patient_id, doctor_id, appointment_date, slot_time, reason, status, fee)
SELECT v.id, v.patient_id, v.doctor_id, v.d, v.t::time, v.reason, v.status::appointment_status, doc.consultation_fee
FROM (VALUES
 -- today: Dr. Rao's queue
 (1,  2, 1, CURRENT_DATE,      '10:00', 'Fever',                 'CONFIRMED'),
 (2,  1, 1, CURRENT_DATE,      '10:30', 'Checkup',               'CONFIRMED'),
 (3,  3, 1, CURRENT_DATE,      '11:00', 'BP Review',             'CONFIRMED'),
 (4,  4, 1, CURRENT_DATE,      '11:30', 'Lab Report',            'COMPLETED'),
 -- past visits
 (5,  1, 1, CURRENT_DATE - 7,  '10:00', 'Fever & Cold',          'COMPLETED'),
 (6,  1, 5, CURRENT_DATE - 20, '11:00', 'BP Check',              'COMPLETED'),
 (7,  2, 2, CURRENT_DATE - 10, '11:30', 'Skin rash',             'COMPLETED'),
 (8,  5, 3, CURRENT_DATE - 5,  '10:00', 'Child vaccination',     'COMPLETED'),
 (9,  3, 4, CURRENT_DATE - 14, '10:30', 'Knee pain',             'COMPLETED'),
 (10, 4, 6, CURRENT_DATE - 12, '12:00', 'Migraine',              'COMPLETED'),
 (11, 5, 1, CURRENT_DATE - 30, '14:30', 'Chest discomfort',      'COMPLETED'),
 (12, 2, 5, CURRENT_DATE - 3,  '14:00', 'Cough',                 'NO_SHOW'),
 (13, 3, 2, CURRENT_DATE - 2,  '10:00', 'Acne',                  'CANCELLED'),
 (18, 1, 2, CURRENT_DATE - 40, '10:00', 'Dry skin',              'COMPLETED'),
 (19, 4, 2, CURRENT_DATE - 25, '10:30', 'Eczema flare-up',       'COMPLETED'),
 (20, 2, 3, CURRENT_DATE - 22, '10:30', 'Child fever',           'COMPLETED'),
 (21, 3, 3, CURRENT_DATE - 18, '11:00', 'Child cough',           'COMPLETED'),
 (22, 5, 4, CURRENT_DATE - 16, '10:00', 'Back pain',             'COMPLETED'),
 (23, 2, 5, CURRENT_DATE - 26, '10:00', 'Seasonal flu',          'COMPLETED'),
 (24, 5, 6, CURRENT_DATE - 9,  '11:00', 'Recurring headaches',   'COMPLETED'),
 -- upcoming (next Monday / next Wednesday: every doctor listed works those days)
 (14, 1, 1, (date_trunc('week', CURRENT_DATE)::date + 7), '11:00', 'Follow-up checkup', 'CONFIRMED'),
 (15, 1, 2, (date_trunc('week', CURRENT_DATE)::date + 9), '11:30', 'Skin allergy',      'CONFIRMED'),
 (16, 4, 5, (date_trunc('week', CURRENT_DATE)::date + 7), '10:30', 'Fever',             'CONFIRMED'),
 (17, 5, 4, (date_trunc('week', CURRENT_DATE)::date + 9), '10:00', 'Back pain',         'CONFIRMED')
) AS v(id, patient_id, doctor_id, d, t, reason, status)
JOIN doctors doc ON doc.id = v.doctor_id;

-- ---------------------------------------------------------------------
-- PRESCRIPTIONS (4, all on COMPLETED appointments) + items
-- doctor_id / patient_id are copied from the appointment itself.
-- ---------------------------------------------------------------------
INSERT INTO prescriptions (id, appointment_id, doctor_id, patient_id, notes, created_at)
SELECT v.id, a.id, a.doctor_id, a.patient_id, v.notes,
       (a.appointment_date + a.slot_time + interval '30 minutes')
FROM (VALUES
 (1, 5, 'Drink warm water. Review after 3 days if fever persists.'),
 (2, 6, 'Low-salt diet. Check BP daily and note the readings.'),
 (3, 7, 'Avoid harsh soaps. Review if the rash spreads.'),
 (4, 9, 'Rest the knee and avoid stairs for a week. Review if pain persists.')
) AS v(id, appt_id, notes)
JOIN appointments a ON a.id = v.appt_id;

INSERT INTO prescription_items (prescription_id, medicine_id, dose, frequency, duration, quantity) VALUES
 (1, 1,  '1 tab',            'Twice daily',             '3 days',  6),
 (1, 2,  '1 tab',            'Once at night',           '5 days',  5),
 (1, 4,  '1 tab',            'Once daily',              '10 days', 10),
 (2, 9,  '1 tab',            'Once daily (morning)',    '30 days', 30),
 (2, 10, '1 tab',            'Once at night',           '30 days', 30),
 (3, 16, '1 tab',            'Once daily',              '7 days',  7),
 (3, 15, 'Thin layer',       'Twice daily',             '14 days', 1),
 (4, 7,  '1 tab',            'Twice daily after food',  '5 days',  10),
 (4, 14, '2 cm of gel',      'Three times daily',       '10 days', 1),
 (4, 5,  '1 cap',            'Once daily before food',  '5 days',  5);

-- ---------------------------------------------------------------------
-- ORDERS (pharmacy). Totals are computed from the items below.
-- ---------------------------------------------------------------------
INSERT INTO orders (id, patient_id, prescription_id, status, created_at) VALUES
 (1, 1, 1,    'DELIVERED', now() - interval '3 days'),
 (2, 1, NULL, 'PENDING',   now() - interval '1 day'),
 (3, 3, 4,    'DELIVERED', now() - interval '8 days'),
 (4, 2, NULL, 'CANCELLED', now() - interval '5 days');

INSERT INTO order_items (order_id, medicine_id, quantity, unit_price)
SELECT v.order_id, v.medicine_id, v.qty, m.price
FROM (VALUES
 (1, 1,  6),
 (1, 2,  5),
 (2, 5,  10),
 (2, 13, 5),
 (3, 7,  10),
 (3, 14, 1),
 (3, 5,  5),
 (4, 16, 7)
) AS v(order_id, medicine_id, qty)
JOIN medicines m ON m.id = v.medicine_id;

UPDATE orders o
SET total_amount = (SELECT COALESCE(SUM(oi.quantity * oi.unit_price), 0)
                    FROM order_items oi WHERE oi.order_id = o.id);

-- ---------------------------------------------------------------------
-- LAB TESTS (7) and BOOKINGS (8)
-- 'sample-report.pdf' is a placeholder file name; the backend serves
-- real files from its uploads/reports folder (added in the lab phase).
-- ---------------------------------------------------------------------
INSERT INTO lab_tests (id, name, description, price, turnaround_hours) VALUES
 (1, 'CBC',                  'Complete blood count: hemoglobin, WBC, platelets.',          350,  24),
 (2, 'Lipid Profile',        'Total cholesterol, HDL, LDL and triglycerides (fasting).',   600,  24),
 (3, 'HbA1c',                'Average blood sugar over the last 3 months.',                500,  24),
 (4, 'LFT',                  'Liver function test: SGOT, SGPT, bilirubin, ALP.',           700,  24),
 (5, 'Thyroid Profile',      'T3, T4 and TSH levels.',                                     450,  24),
 (6, 'Vitamin D',            '25-hydroxy vitamin D level.',                                1200, 48),
 (7, 'Kidney Function Test', 'Creatinine, urea and electrolytes.',                         650,  24);

INSERT INTO lab_bookings (id, patient_id, lab_test_id, ordered_by_doctor_id, booking_date, status, report_path) VALUES
 (1, 1, 1, 1,    CURRENT_DATE - 7,  'REPORT_READY',     'sample-report.pdf'),
 (2, 1, 2, 1,    CURRENT_DATE - 7,  'REPORT_READY',     'sample-report.pdf'),
 (3, 1, 3, NULL, CURRENT_DATE - 20, 'REPORT_READY',     'sample-report.pdf'),
 (4, 1, 6, NULL, CURRENT_DATE + 1,  'BOOKED',           NULL),
 (5, 2, 5, 2,    CURRENT_DATE - 1,  'SAMPLE_COLLECTED', NULL),
 (6, 3, 4, NULL, CURRENT_DATE + 2,  'BOOKED',           NULL),
 (7, 5, 1, 1,    CURRENT_DATE - 30, 'REPORT_READY',     'sample-report.pdf'),
 (8, 4, 2, 1,    CURRENT_DATE - 3,  'REPORT_READY',     'sample-report.pdf');

-- ---------------------------------------------------------------------
-- REVIEWS (15, one per completed appointment) -> doctor ratings
-- ---------------------------------------------------------------------
INSERT INTO reviews (appointment_id, doctor_id, patient_id, rating, comment)
SELECT a.id, a.doctor_id, a.patient_id, v.rating, v.comment
FROM (VALUES
 (5,  5, 'Very patient and explained everything clearly.'),
 (11, 5, 'Took time to answer all my questions.'),
 (4,  4, 'Good consultation, slightly long wait.'),
 (7,  5, 'Rash cleared up within a week.'),
 (18, 4, 'Helpful advice on skincare routine.'),
 (19, 5, 'Very knowledgeable and friendly.'),
 (8,  5, 'Great with kids, my daughter was comfortable.'),
 (20, 4, 'Clear explanation of the treatment.'),
 (21, 5, 'Quick relief for my son''s cough.'),
 (9,  4, 'Practical exercises and clear recovery plan.'),
 (22, 5, 'Back pain much better after two weeks.'),
 (6,  4, 'Thorough BP check and lifestyle advice.'),
 (23, 5, 'Accurate diagnosis, no unnecessary tests.'),
 (10, 5, 'Finally understood my migraine triggers.'),
 (24, 4, 'Patient listener and detailed explanation.')
) AS v(appt_id, rating, comment)
JOIN appointments a ON a.id = v.appt_id;

UPDATE doctors d
SET rating = COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.doctor_id = d.id), 0);

-- ---------------------------------------------------------------------
-- SYMPTOM MAP (search by symptom). Specializations match doctors exactly.
-- ---------------------------------------------------------------------
INSERT INTO symptom_map (symptom, specialization) VALUES
 ('fever',            'General Physician'),
 ('cold',             'General Physician'),
 ('cough',            'General Physician'),
 ('flu',              'General Physician'),
 ('stomach pain',     'General Physician'),
 ('chest pain',       'Cardiologist'),
 ('palpitations',     'Cardiologist'),
 ('blood pressure',   'Cardiologist'),
 ('rash',             'Dermatologist'),
 ('acne',             'Dermatologist'),
 ('itching',          'Dermatologist'),
 ('skin allergy',     'Dermatologist'),
 ('hair fall',        'Dermatologist'),
 ('child fever',      'Pediatrician'),
 ('vaccination',      'Pediatrician'),
 ('knee pain',        'Orthopedic'),
 ('back pain',        'Orthopedic'),
 ('joint pain',       'Orthopedic'),
 ('fracture',         'Orthopedic'),
 ('headache',         'Neurologist'),
 ('migraine',         'Neurologist'),
 ('dizziness',        'Neurologist');

-- ---------------------------------------------------------------------
-- Move every identity sequence past the explicit ids we inserted,
-- so the backend's INSERTs get fresh ids.
-- ---------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['users','doctors','patients','appointments','medicines',
                             'prescriptions','prescription_items','orders','order_items',
                             'lab_tests','lab_bookings','reviews','symptom_map']
    LOOP
        EXECUTE format(
            'SELECT setval(pg_get_serial_sequence(%L, ''id''), COALESCE(MAX(id), 0) + 1, FALSE) FROM %I', t, t);
    END LOOP;
END $$;

COMMIT;