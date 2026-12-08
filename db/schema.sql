-- MySQL 8 / MariaDB 10.4+. Import into an empty database (phpMyAdmin > Import).
-- All DATETIME values are stored in UTC.

CREATE TABLE users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  first_name VARCHAR(150) NOT NULL DEFAULT '',
  last_name VARCHAR(150) NOT NULL DEFAULT '',
  role ENUM('admin','doctor','receptionist','nurse') NOT NULL DEFAULT 'receptionist',
  phone VARCHAR(15) NOT NULL DEFAULT '',
  email VARCHAR(254) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE doctors (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  specialization VARCHAR(100) NOT NULL DEFAULT 'Dental Surgeon',
  qualification VARCHAR(100) NOT NULL DEFAULT '',
  registration_number VARCHAR(50) NOT NULL DEFAULT '',
  consultation_fee DECIMAL(8,2) NOT NULL DEFAULT 0,
  slot_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE doctor_availability (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  doctor_id BIGINT NOT NULL,
  weekday TINYINT NOT NULL COMMENT '0 = Monday',
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE doctor_leave (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  doctor_id BIGINT NOT NULL,
  date DATE NOT NULL,
  reason VARCHAR(200) NOT NULL DEFAULT '',
  UNIQUE KEY unique_doctor_leave (doctor_id, date),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE patients (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_code VARCHAR(12) NOT NULL UNIQUE,
  first_name VARCHAR(60) NOT NULL,
  last_name VARCHAR(60) NOT NULL DEFAULT '',
  gender ENUM('M','F','O') NOT NULL,
  date_of_birth DATE NULL,
  age_years SMALLINT UNSIGNED NULL,
  phone VARCHAR(15) NOT NULL,
  email VARCHAR(254) NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  blood_group VARCHAR(3) NOT NULL DEFAULT '',
  allergies TEXT NOT NULL,
  has_diabetes BOOLEAN NOT NULL DEFAULT FALSE,
  has_hypertension BOOLEAN NOT NULL DEFAULT FALSE,
  has_heart_condition BOOLEAN NOT NULL DEFAULT FALSE,
  on_blood_thinners BOOLEAN NOT NULL DEFAULT FALSE,
  has_bleeding_disorder BOOLEAN NOT NULL DEFAULT FALSE,
  has_asthma BOOLEAN NOT NULL DEFAULT FALSE,
  has_epilepsy BOOLEAN NOT NULL DEFAULT FALSE,
  has_thyroid_disorder BOOLEAN NOT NULL DEFAULT FALSE,
  has_infectious_disease BOOLEAN NOT NULL DEFAULT FALSE,
  takes_bisphosphonates BOOLEAN NOT NULL DEFAULT FALSE,
  is_pregnant BOOLEAN NOT NULL DEFAULT FALSE,
  current_medications TEXT NOT NULL,
  medical_history TEXT NOT NULL,
  tobacco_use VARCHAR(10) NOT NULL DEFAULT '',
  dental_history TEXT NOT NULL,
  referred_by VARCHAR(100) NOT NULL DEFAULT '',
  emergency_contact_name VARCHAR(100) NOT NULL DEFAULT '',
  emergency_contact_phone VARCHAR(15) NOT NULL DEFAULT '',
  abha_number VARCHAR(20) NOT NULL DEFAULT '',
  consent_given BOOLEAN NOT NULL DEFAULT FALSE,
  consent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by BIGINT NULL,
  KEY idx_patient_phone (phone),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE appointments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT NOT NULL,
  doctor_id BIGINT NOT NULL,
  date DATE NOT NULL,
  time TIME NULL,
  kind ENUM('booked','walk_in') NOT NULL DEFAULT 'booked',
  token INT UNSIGNED NOT NULL,
  status ENUM('scheduled','checked_in','in_consultation','completed','cancelled','no_show') NOT NULL DEFAULT 'scheduled',
  reason VARCHAR(255) NOT NULL DEFAULT '',
  notes VARCHAR(255) NOT NULL DEFAULT '',
  checked_in_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT NULL,
  -- NULL for cancelled rows, so only active bookings clash (blocks double booking).
  active_time TIME GENERATED ALWAYS AS (IF(status <> 'cancelled', time, NULL)) STORED,
  UNIQUE KEY unique_active_doctor_slot (doctor_id, date, active_time),
  UNIQUE KEY unique_token_per_doctor_day (doctor_id, date, token),
  KEY idx_appointment_date (date),
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE consultations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  appointment_id BIGINT NOT NULL UNIQUE,
  bp_systolic SMALLINT UNSIGNED NULL,
  bp_diastolic SMALLINT UNSIGNED NULL,
  pulse SMALLINT UNSIGNED NULL,
  blood_sugar SMALLINT UNSIGNED NULL,
  weight_kg DECIMAL(5,1) NULL,
  complaints TEXT NOT NULL,
  extraoral_findings TEXT NOT NULL,
  intraoral_findings TEXT NOT NULL,
  oral_hygiene VARCHAR(4) NOT NULL DEFAULT '',
  investigations TEXT NOT NULL,
  dental_chart JSON NOT NULL,
  diagnosis TEXT NOT NULL,
  prescription TEXT NOT NULL,
  advice TEXT NOT NULL,
  follow_up_date DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT NULL,
  FOREIGN KEY (appointment_id) REFERENCES appointments(id),
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE procedures_list (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  category VARCHAR(20) NOT NULL DEFAULT 'other',
  default_price DECIMAL(10,2) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE treatment_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT NOT NULL,
  procedure_id BIGINT NOT NULL,
  teeth VARCHAR(60) NOT NULL DEFAULT '',
  notes VARCHAR(255) NOT NULL DEFAULT '',
  price DECIMAL(10,2) NOT NULL,
  status ENUM('planned','completed','cancelled') NOT NULL DEFAULT 'planned',
  planned_at BIGINT NULL,
  done_at BIGINT NULL,
  doctor_id BIGINT NULL,
  completed_on DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT NULL,
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (procedure_id) REFERENCES procedures_list(id),
  FOREIGN KEY (planned_at) REFERENCES appointments(id) ON DELETE SET NULL,
  FOREIGN KEY (done_at) REFERENCES appointments(id) ON DELETE SET NULL,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE invoices (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  fy VARCHAR(7) NOT NULL,
  seq INT UNSIGNED NOT NULL,
  patient_id BIGINT NOT NULL,
  appointment_id BIGINT NULL,
  date DATE NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
  cancel_reason VARCHAR(255) NOT NULL DEFAULT '',
  cancelled_at DATETIME NULL,
  cancelled_by BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT NULL,
  UNIQUE KEY unique_invoice_number (fy, seq),
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL,
  FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE invoice_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  invoice_id BIGINT NOT NULL,
  description VARCHAR(200) NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  treatment_id BIGINT NULL,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (treatment_id) REFERENCES treatment_items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE payments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  invoice_id BIGINT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  mode ENUM('cash','upi','card','bank','other') NOT NULL DEFAULT 'cash',
  reference VARCHAR(100) NOT NULL DEFAULT '',
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  received_by BIGINT NULL,
  is_void BOOLEAN NOT NULL DEFAULT FALSE,
  void_reason VARCHAR(255) NOT NULL DEFAULT '',
  voided_at DATETIME NULL,
  voided_by BIGINT NULL,
  KEY idx_payment_received (received_at),
  FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  FOREIGN KEY (received_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (voided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE audit_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NULL,
  action VARCHAR(20) NOT NULL,
  patient_id BIGINT NULL,
  description VARCHAR(255) NOT NULL,
  ip_address VARCHAR(45) NULL,
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_time (timestamp),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per automatic reminder call, so nobody is called twice.
CREATE TABLE reminder_calls (
  appointment_id BIGINT NOT NULL,
  party ENUM('patient','doctor') NOT NULL,
  status VARCHAR(10) NOT NULL,
  detail VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (appointment_id, party),
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Starting price list (edit to the clinic's own fees).
INSERT INTO procedures_list (category, name, default_price) VALUES
  ('diagnostic', 'Consultation / check-up', 300),
  ('diagnostic', 'IOPA X-ray (per film)', 200),
  ('diagnostic', 'OPG (full-mouth X-ray)', 600),
  ('preventive', 'Scaling & polishing', 1200),
  ('preventive', 'Fluoride application', 800),
  ('preventive', 'Pit & fissure sealant (per tooth)', 600),
  ('restorative', 'Composite filling (per tooth)', 1200),
  ('restorative', 'GIC filling (per tooth)', 800),
  ('restorative', 'Temporary filling', 300),
  ('endodontic', 'Root canal treatment — front tooth', 3500),
  ('endodontic', 'Root canal treatment — premolar', 4500),
  ('endodontic', 'Root canal treatment — molar', 5500),
  ('endodontic', 'Re-root canal treatment', 6500),
  ('periodontic', 'Deep cleaning / curettage (per quadrant)', 1500),
  ('periodontic', 'Flap surgery (per quadrant)', 6000),
  ('prosthodontic', 'Metal crown', 2500),
  ('prosthodontic', 'Porcelain-fused-to-metal (PFM) crown', 4000),
  ('prosthodontic', 'Zirconia crown', 10000),
  ('prosthodontic', 'Removable partial denture', 3500),
  ('prosthodontic', 'Complete denture (per arch)', 10000),
  ('surgery', 'Simple extraction', 800),
  ('surgery', 'Surgical extraction', 2500),
  ('surgery', 'Impacted wisdom tooth removal', 5000),
  ('implant', 'Dental implant (with crown)', 30000),
  ('orthodontic', 'Metal braces (full treatment)', 35000),
  ('orthodontic', 'Ceramic braces (full treatment)', 50000),
  ('orthodontic', 'Retainer (per arch)', 3000),
  ('cosmetic', 'Teeth whitening', 8000),
  ('cosmetic', 'Veneer (per tooth)', 8000),
  ('pediatric', 'Pulpectomy (milk tooth)', 2000),
  ('pediatric', 'Stainless steel crown (milk tooth)', 1800);
