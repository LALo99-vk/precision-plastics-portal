-- Run this in the Supabase SQL Editor.
--
-- Why: the public quotation page (/quotation/:token) is opened by anonymous
-- customers, who cannot read the internal quotation_inquiries table (RLS restricts
-- SELECT to authenticated admins). It previously tried to read the customer's email
-- from that table for the "verify your email" gate, which always returned no rows —
-- so the gate could never be passed and the page was unusable.
--
-- Fix: snapshot the customer identity onto the document (which anon CAN read by token),
-- so the public page never depends on the protected inquiry row.

ALTER TABLE quotation_documents
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS customer_company TEXT,
  ADD COLUMN IF NOT EXISTS customer_email TEXT;

-- Backfill documents that were created before this change.
UPDATE quotation_documents d
SET customer_name    = i.customer_name,
    customer_company = i.customer_company,
    customer_email   = i.customer_email
FROM quotation_inquiries i
WHERE d.inquiry_id = i.id
  AND d.customer_email IS NULL;
