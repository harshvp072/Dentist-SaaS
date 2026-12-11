-- =============================================================================
-- DentFlow — AI Dental Receptionist & Recall Agent
-- Run in Supabase SQL Editor
-- =============================================================================

-- =============================================================================
-- CLINIC AI SETTINGS
-- =============================================================================
CREATE TABLE IF NOT EXISTS clinic_ai_settings (
  clinic_id                UUID PRIMARY KEY REFERENCES clinics(id) ON DELETE CASCADE,
  enabled                  BOOLEAN NOT NULL DEFAULT false,
  assistant_name           TEXT NOT NULL DEFAULT 'DentFlow Assistant',
  tone                     TEXT NOT NULL DEFAULT 'warm_professional'
                             CHECK (tone IN ('warm_professional','formal','friendly_casual')),
  welcome_message          TEXT,
  emergency_phone          TEXT,
  auto_book_enabled        BOOLEAN NOT NULL DEFAULT true,
  whatsapp_enabled         BOOLEAN NOT NULL DEFAULT false,
  monthly_message_limit    INT NOT NULL DEFAULT 500,
  messages_used_this_month INT NOT NULL DEFAULT 0,
  quota_reset_at           TIMESTAMPTZ NOT NULL DEFAULT date_trunc('month', now()) + interval '1 month',
  custom_faqs              JSONB NOT NULL DEFAULT '[]',
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- AI CONVERSATIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS ai_conversations (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id         UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id        UUID REFERENCES patients(id) ON DELETE SET NULL,
  channel           TEXT NOT NULL CHECK (channel IN ('web_widget','whatsapp')),
  session_id        TEXT NOT NULL,
  visitor_name      TEXT,
  visitor_phone     TEXT,
  status            TEXT NOT NULL DEFAULT 'ai_active'
                      CHECK (status IN ('ai_active','human_takeover','escalated','closed')),
  escalation_reason TEXT,
  last_message_at   TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, session_id)
);

-- =============================================================================
-- AI MESSAGES
-- =============================================================================
CREATE TABLE IF NOT EXISTS ai_messages (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant','staff','tool')),
  content         TEXT,
  tool_name       TEXT,
  tool_payload    JSONB,
  tokens_used     INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- TASK 1.4 — ai_book_appointment_safe RPC
-- =============================================================================
CREATE OR REPLACE FUNCTION ai_book_appointment_safe(
  p_clinic_id        UUID,
  p_visitor_name     TEXT,
  p_visitor_phone    TEXT,
  p_appointment_date DATE,
  p_start_time       TIME,
  p_end_time         TIME,
  p_treatment_type   TEXT DEFAULT NULL,
  p_doctor_id        UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doctor_id  UUID;
  v_patient_id UUID;
  v_appt_id    UUID;
  v_count      INT;
BEGIN
  -- 1. Guard: reject invalid time range
  IF p_end_time <= p_start_time THEN
    RETURN jsonb_build_object('error', 'invalid_time_range');
  END IF;

  -- 2. Resolve doctor: fall back to clinic owner when no doctor specified
  IF p_doctor_id IS NULL THEN
    SELECT owner_id INTO v_doctor_id
    FROM   clinics
    WHERE  id = p_clinic_id;
  ELSE
    v_doctor_id := p_doctor_id;
  END IF;

  -- 3. Acquire per-(clinic, doctor, date) advisory lock to serialise concurrent bookings
  PERFORM pg_advisory_xact_lock(
    hashtext(p_clinic_id::text || v_doctor_id::text || p_appointment_date::text)
  );

  -- 4. Find or create patient by phone
  SELECT id INTO v_patient_id
  FROM   patients
  WHERE  clinic_id = p_clinic_id
    AND  phone     = p_visitor_phone
  LIMIT 1;

  IF v_patient_id IS NULL THEN
    SELECT COUNT(*) INTO v_count
    FROM   patients
    WHERE  clinic_id = p_clinic_id;

    INSERT INTO patients (clinic_id, patient_number, full_name, phone)
    VALUES (
      p_clinic_id,
      'P-' || LPAD((v_count + 1)::text, 4, '0'),
      COALESCE(p_visitor_name, 'Unknown'),
      p_visitor_phone
    )
    RETURNING id INTO v_patient_id;
  END IF;

  -- 5. Overlap check: reject if the slot is already taken
  IF EXISTS (
    SELECT 1
    FROM   appointments
    WHERE  clinic_id        = p_clinic_id
      AND  doctor_id        = v_doctor_id
      AND  appointment_date = p_appointment_date
      AND  status NOT IN ('cancelled', 'no_show')
      AND  (start_time, end_time) OVERLAPS (p_start_time, p_end_time)
  ) THEN
    RETURN jsonb_build_object('error', 'overlap_conflict');
  END IF;

  -- 6. Insert the appointment
  INSERT INTO appointments (
    clinic_id,
    patient_id,
    doctor_id,
    appointment_date,
    start_time,
    end_time,
    duration_minutes,
    treatment_type,
    status
  )
  VALUES (
    p_clinic_id,
    v_patient_id,
    v_doctor_id,
    p_appointment_date,
    p_start_time,
    p_end_time,
    EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 60,
    p_treatment_type,
    'scheduled'
  )
  RETURNING id INTO v_appt_id;

  -- 7. Return the new IDs
  RETURN jsonb_build_object(
    'appointment_id', v_appt_id,
    'patient_id',     v_patient_id
  );
END;
$$;

-- =============================================================================
-- TASK 1.5 — Permissions for ai_book_appointment_safe
-- =============================================================================
REVOKE ALL ON FUNCTION ai_book_appointment_safe(UUID, TEXT, TEXT, DATE, TIME, TIME, TEXT, UUID)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION ai_book_appointment_safe(UUID, TEXT, TEXT, DATE, TIME, TIME, TEXT, UUID)
  TO service_role;

-- =============================================================================
-- TASK 1.6 — Row-Level Security policies
-- =============================================================================
ALTER TABLE clinic_ai_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_settings_clinic_all" ON clinic_ai_settings FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());

ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_conv_clinic_all" ON ai_conversations FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());

ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_msg_clinic_all" ON ai_messages FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()) OR is_super_admin());

-- =============================================================================
-- TASK 1.7 — Public view (standard view, intentionally bypasses RLS)
-- =============================================================================
CREATE OR REPLACE VIEW public_clinic_ai_settings AS
  SELECT clinic_id, enabled, assistant_name, welcome_message, emergency_phone
  FROM   clinic_ai_settings;

GRANT SELECT ON public_clinic_ai_settings TO anon, authenticated;

-- =============================================================================
-- TASK 1.8 — Table grants (matches pattern from 007_grant_permissions.sql)
-- =============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  clinic_ai_settings,
  ai_conversations,
  ai_messages
TO authenticated;

-- =============================================================================
-- TASK 1.9 — Triggers and indexes
-- =============================================================================

-- updated_at triggers (re-use set_updated_at() from migration 001)
CREATE TRIGGER trg_clinic_ai_settings_updated_at
  BEFORE UPDATE ON clinic_ai_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON ai_conversations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Indexes
CREATE INDEX idx_ai_conversations_clinic  ON ai_conversations(clinic_id);
CREATE INDEX idx_ai_conversations_session ON ai_conversations(session_id);
CREATE INDEX idx_ai_messages_conversation ON ai_messages(conversation_id);
CREATE INDEX idx_ai_messages_clinic       ON ai_messages(clinic_id);
