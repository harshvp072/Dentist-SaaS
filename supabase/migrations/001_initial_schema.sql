-- =============================================================================
-- DentFlow — Initial Database Schema
-- Run this in Supabase SQL Editor (project → SQL Editor → New Query)
-- =============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- PROFILES (extends auth.users)
-- =============================================================================
CREATE TABLE profiles (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name     TEXT,
  phone         TEXT,
  avatar_url    TEXT,
  role          TEXT NOT NULL DEFAULT 'clinic_owner'
                  CHECK (role IN ('super_admin','clinic_owner','dentist','receptionist','staff')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- CLINICS
-- =============================================================================
CREATE TABLE clinics (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  name                 TEXT NOT NULL,
  slug                 TEXT NOT NULL UNIQUE,
  logo_url             TEXT,
  address              TEXT,
  city                 TEXT,
  state                TEXT DEFAULT 'Haryana',
  pincode              TEXT,
  phone                TEXT,
  email                TEXT,
  website              TEXT,
  registration_number  TEXT,
  gstin                TEXT,
  working_hours        JSONB,
  is_active            BOOLEAN NOT NULL DEFAULT true,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- CLINIC MEMBERS
-- =============================================================================
CREATE TABLE clinic_members (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id   UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role        TEXT NOT NULL DEFAULT 'staff'
                CHECK (role IN ('clinic_owner','dentist','receptionist','staff')),
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(clinic_id, user_id)
);

-- =============================================================================
-- SUBSCRIPTION PLANS
-- =============================================================================
CREATE TABLE subscription_plans (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name           TEXT NOT NULL,
  slug           TEXT NOT NULL UNIQUE CHECK (slug IN ('starter','professional','premium')),
  monthly_price  NUMERIC(10,2) NOT NULL,
  yearly_price   NUMERIC(10,2) NOT NULL,
  max_doctors    INT,
  max_patients   INT,
  features       JSONB NOT NULL DEFAULT '[]',
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed default plans
INSERT INTO subscription_plans (name, slug, monthly_price, yearly_price, max_doctors, features) VALUES
  ('Starter',      'starter',      999,  9990,  1, '["Patient management","Appointment calendar","Basic billing","Public clinic page"]'),
  ('Professional', 'professional', 1499, 14990, 3, '["Everything in Starter","Treatment management","Digital prescriptions","WhatsApp reminders","Inventory management","Automated follow-ups"]'),
  ('Premium',      'premium',      2499, 24990, NULL, '["Everything in Professional","Multiple doctors","Multi-branch support","Advanced automation","Custom branding","Full reports & exports"]');

-- =============================================================================
-- SUBSCRIPTIONS
-- =============================================================================
CREATE TABLE subscriptions (
  id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id                 UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  plan_id                   UUID NOT NULL REFERENCES subscription_plans(id),
  status                    TEXT NOT NULL DEFAULT 'trial'
                              CHECK (status IN ('trial','active','past_due','cancelled','expired')),
  trial_ends_at             TIMESTAMPTZ,
  current_period_start      TIMESTAMPTZ,
  current_period_end        TIMESTAMPTZ,
  razorpay_subscription_id  TEXT,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- PATIENTS
-- =============================================================================
CREATE TABLE patients (
  id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id                 UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_number            TEXT NOT NULL,
  full_name                 TEXT NOT NULL,
  date_of_birth             DATE,
  gender                    TEXT CHECK (gender IN ('male','female','other')),
  phone                     TEXT NOT NULL,
  email                     TEXT,
  address                   TEXT,
  city                      TEXT,
  emergency_contact_name    TEXT,
  emergency_contact_phone   TEXT,
  blood_group               TEXT,
  allergies                 TEXT,
  medical_history           TEXT,
  current_medications       TEXT,
  notes                     TEXT,
  is_active                 BOOLEAN NOT NULL DEFAULT true,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(clinic_id, patient_number)
);

-- =============================================================================
-- APPOINTMENTS
-- =============================================================================
CREATE TABLE appointments (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id        UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id       UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id        UUID REFERENCES profiles(id),
  appointment_date DATE NOT NULL,
  start_time       TIME NOT NULL,
  end_time         TIME NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 30,
  treatment_type   TEXT,
  status           TEXT NOT NULL DEFAULT 'scheduled'
                     CHECK (status IN ('scheduled','confirmed','arrived','in_progress','completed','cancelled','no_show')),
  notes            TEXT,
  created_by       UUID REFERENCES profiles(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- TREATMENTS
-- =============================================================================
CREATE TABLE treatments (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  appointment_id  UUID REFERENCES appointments(id),
  doctor_id       UUID REFERENCES profiles(id),
  treatment_name  TEXT NOT NULL,
  category        TEXT,
  tooth_number    TEXT,
  status          TEXT NOT NULL DEFAULT 'recommended'
                    CHECK (status IN ('recommended','planned','in_progress','completed','cancelled')),
  estimated_cost  NUMERIC(10,2),
  actual_cost     NUMERIC(10,2),
  notes           TEXT,
  treatment_date  DATE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- INVOICES
-- =============================================================================
CREATE TABLE invoices (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  invoice_number  TEXT NOT NULL,
  invoice_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date        DATE,
  subtotal        NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax_amount      NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_amount    NUMERIC(10,2) NOT NULL DEFAULT 0,
  paid_amount     NUMERIC(10,2) NOT NULL DEFAULT 0,
  balance_amount  NUMERIC(10,2) NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','sent','paid','partial','overdue','cancelled')),
  notes           TEXT,
  created_by      UUID REFERENCES profiles(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(clinic_id, invoice_number)
);

-- =============================================================================
-- INVOICE ITEMS
-- =============================================================================
CREATE TABLE invoice_items (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id   UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  clinic_id    UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  description  TEXT NOT NULL,
  quantity     INT NOT NULL DEFAULT 1,
  unit_price   NUMERIC(10,2) NOT NULL,
  total_price  NUMERIC(10,2) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- PAYMENTS
-- =============================================================================
CREATE TABLE payments (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id        UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  invoice_id       UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  patient_id       UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  amount           NUMERIC(10,2) NOT NULL,
  payment_method   TEXT NOT NULL DEFAULT 'cash'
                     CHECK (payment_method IN ('cash','upi','card','bank_transfer','other')),
  payment_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  reference_number TEXT,
  notes            TEXT,
  created_by       UUID REFERENCES profiles(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- PRESCRIPTIONS
-- =============================================================================
CREATE TABLE prescriptions (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id         UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id        UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id         UUID REFERENCES profiles(id),
  appointment_id    UUID REFERENCES appointments(id),
  prescription_date DATE NOT NULL DEFAULT CURRENT_DATE,
  diagnosis         TEXT,
  notes             TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- PRESCRIPTION ITEMS
-- =============================================================================
CREATE TABLE prescription_items (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  medicine_name   TEXT NOT NULL,
  dosage          TEXT,
  frequency       TEXT,
  duration        TEXT,
  instructions    TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- EXPENSES
-- =============================================================================
CREATE TABLE expenses (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  category        TEXT NOT NULL,
  description     TEXT,
  amount          NUMERIC(10,2) NOT NULL,
  payment_method  TEXT NOT NULL DEFAULT 'cash'
                    CHECK (payment_method IN ('cash','upi','card','bank_transfer','other')),
  expense_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  receipt_url     TEXT,
  created_by      UUID REFERENCES profiles(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- INVENTORY
-- =============================================================================
CREATE TABLE inventory_items (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id      UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  category       TEXT,
  quantity       NUMERIC(10,2) NOT NULL DEFAULT 0,
  unit           TEXT,
  purchase_price NUMERIC(10,2),
  selling_price  NUMERIC(10,2),
  supplier       TEXT,
  minimum_stock  NUMERIC(10,2) NOT NULL DEFAULT 0,
  expiry_date    DATE,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- FOLLOW-UP REMINDERS
-- =============================================================================
CREATE TABLE follow_up_reminders (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id      UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id     UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  reminder_type  TEXT NOT NULL
                   CHECK (reminder_type IN ('appointment','treatment','cleaning','checkup','birthday','custom')),
  message        TEXT,
  scheduled_at   TIMESTAMPTZ NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','sent','delivered','failed')),
  channel        TEXT NOT NULL DEFAULT 'whatsapp'
                   CHECK (channel IN ('whatsapp','email','sms')),
  created_by     UUID REFERENCES profiles(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- SUPPORT TICKETS
-- =============================================================================
CREATE TABLE support_tickets (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id   UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  created_by  UUID NOT NULL REFERENCES profiles(id),
  subject     TEXT NOT NULL,
  category    TEXT,
  priority    TEXT NOT NULL DEFAULT 'medium'
                CHECK (priority IN ('low','medium','high','urgent')),
  status      TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','in_progress','resolved','closed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- AUDIT LOGS
-- =============================================================================
CREATE TABLE audit_logs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id   UUID REFERENCES clinics(id) ON DELETE SET NULL,
  user_id     UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  table_name  TEXT,
  record_id   UUID,
  old_data    JSONB,
  new_data    JSONB,
  ip_address  INET,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- CLINIC WEBSITE SETTINGS
-- =============================================================================
CREATE TABLE clinic_website_settings (
  id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id              UUID NOT NULL UNIQUE REFERENCES clinics(id) ON DELETE CASCADE,
  tagline                TEXT,
  about_text             TEXT,
  services               JSONB,
  testimonials           JSONB,
  gallery_urls           TEXT[],
  doctor_photo_url       TEXT,
  doctor_bio             TEXT,
  doctor_qualifications  TEXT,
  google_maps_embed      TEXT,
  is_published           BOOLEAN NOT NULL DEFAULT false,
  seo_title              TEXT,
  seo_description        TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- INDEXES
-- =============================================================================
CREATE INDEX idx_patients_clinic       ON patients(clinic_id);
CREATE INDEX idx_patients_phone        ON patients(clinic_id, phone);
CREATE INDEX idx_patients_name         ON patients USING gin(to_tsvector('english', full_name));
CREATE INDEX idx_appointments_clinic   ON appointments(clinic_id);
CREATE INDEX idx_appointments_date     ON appointments(clinic_id, appointment_date);
CREATE INDEX idx_appointments_patient  ON appointments(patient_id);
CREATE INDEX idx_treatments_clinic     ON treatments(clinic_id);
CREATE INDEX idx_treatments_patient    ON treatments(patient_id);
CREATE INDEX idx_invoices_clinic       ON invoices(clinic_id);
CREATE INDEX idx_invoices_patient      ON invoices(patient_id);
CREATE INDEX idx_payments_clinic       ON payments(clinic_id);
CREATE INDEX idx_audit_logs_clinic     ON audit_logs(clinic_id);
CREATE INDEX idx_audit_logs_created    ON audit_logs(created_at DESC);

-- =============================================================================
-- UPDATED_AT TRIGGER
-- =============================================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','clinics','subscriptions','patients','appointments','treatments',
    'invoices','expenses','inventory_items','follow_up_reminders','support_tickets',
    'prescriptions','clinic_website_settings']
  LOOP
    EXECUTE format('
      CREATE TRIGGER trg_%s_updated_at
      BEFORE UPDATE ON %s
      FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;

-- =============================================================================
-- AUTO-CREATE PROFILE ON SIGNUP
-- =============================================================================
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles(id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'clinic_owner'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
