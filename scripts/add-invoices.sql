-- Run this once in the Supabase SQL Editor to enable the Tax Invoice generator.
-- One row per tax invoice. Buyer, consignee, transport meta and line items are
-- stored as JSONB so the editor can evolve without further migrations.

CREATE TABLE IF NOT EXISTS invoices (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  financial_year TEXT NOT NULL,              -- e.g. '2026-27'
  sequence       INTEGER NOT NULL,           -- running number within the FY
  invoice_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  status         TEXT NOT NULL DEFAULT 'draft'
                 CHECK (status IN ('draft', 'issued', 'paid', 'cancelled')),
  buyer          JSONB NOT NULL DEFAULT '{}',
  consignee      JSONB NOT NULL DEFAULT '{}',
  same_as_buyer  BOOLEAN NOT NULL DEFAULT TRUE,
  meta           JSONB NOT NULL DEFAULT '{}',
  tax_mode       TEXT NOT NULL DEFAULT 'cgst_sgst'
                 CHECK (tax_mode IN ('cgst_sgst', 'igst', 'none')),
  items          JSONB NOT NULL DEFAULT '[]',
  charges        JSONB NOT NULL DEFAULT '[]',   -- P/F, courier, freight
  round_off      BOOLEAN NOT NULL DEFAULT TRUE,
  taxable_total  NUMERIC(14, 2) NOT NULL DEFAULT 0,
  tax_total      NUMERIC(14, 2) NOT NULL DEFAULT 0,
  grand_total    NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (financial_year, sequence)
);

-- Safe to re-run: adds columns introduced after the first version.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS charges JSONB NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS invoices_date_idx ON invoices (invoice_date DESC);

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

-- Admin only. Invoices are never readable by anonymous visitors.
DROP POLICY IF EXISTS "Admins manage invoices" ON invoices;
CREATE POLICY "Admins manage invoices"
  ON invoices FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION set_invoices_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS invoices_updated_at ON invoices;
CREATE TRIGGER invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_invoices_updated_at();
