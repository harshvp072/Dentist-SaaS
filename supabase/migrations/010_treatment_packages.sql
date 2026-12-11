-- =============================================================================
-- DentFlow — Treatment Packages / Offers
-- Run in Supabase SQL Editor
-- =============================================================================

CREATE TABLE IF NOT EXISTS treatment_packages (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clinic_id    UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,              -- e.g. "Smile Care Pack"
  description  TEXT,                       -- short marketing description
  items        JSONB NOT NULL DEFAULT '[]', -- [{name, price}]
  total_price  NUMERIC(10,2) NOT NULL,     -- discounted bundle price
  original_price NUMERIC(10,2) NOT NULL,  -- sum of individual prices
  is_active    BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_packages_clinic ON treatment_packages(clinic_id);

-- RLS
ALTER TABLE treatment_packages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "packages_clinic_all"
  ON treatment_packages FOR ALL
  USING (clinic_id IN (SELECT get_user_clinic_ids()));

-- updated_at trigger
CREATE TRIGGER trg_treatment_packages_updated_at
  BEFORE UPDATE ON treatment_packages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Grant access
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE treatment_packages TO authenticated;
