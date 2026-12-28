CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('retailer','supplier','admin')),
  preferred_language VARCHAR(12) NOT NULL DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification','active','suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS business_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  drug_license_number TEXT,
  gstin TEXT,
  address TEXT,
  city TEXT NOT NULL DEFAULT 'Meerut',
  pincode VARCHAR(10),
  service_areas TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending','verified','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_name TEXT NOT NULL,
  brand_name TEXT,
  salt TEXT,
  strength TEXT NOT NULL,
  dosage_form TEXT NOT NULL,
  pack_size TEXT NOT NULL,
  manufacturer TEXT,
  regulatory_category TEXT,
  product_code TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS medicines_search_idx ON medicines
USING GIN (to_tsvector('simple', coalesce(product_name,'') || ' ' || coalesce(brand_name,'') || ' ' || coalesce(salt,'')));

CREATE TABLE IF NOT EXISTS inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  available_qty INTEGER NOT NULL DEFAULT 0 CHECK (available_qty >= 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  min_order_qty INTEGER NOT NULL DEFAULT 1 CHECK (min_order_qty > 0),
  batch_number TEXT NOT NULL DEFAULT 'UNSPECIFIED',
  expiry_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(supplier_id, medicine_id, batch_number)
);

CREATE TABLE IF NOT EXISTS purchase_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  retailer_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open',
  delivery_preference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_request_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS request_recipients (
  request_id UUID NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'invited',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(request_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'submitted',
  delivery_charge NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (delivery_charge >= 0),
  eta_text TEXT,
  valid_until TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(request_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  request_item_id UUID NOT NULL REFERENCES purchase_request_items(id) ON DELETE CASCADE,
  quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  notes TEXT,
  UNIQUE(quotation_id, request_item_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_request_id UUID NOT NULL REFERENCES purchase_requests(id),
  order_number TEXT NOT NULL UNIQUE,
  retailer_id UUID NOT NULL REFERENCES users(id),
  supplier_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'placed',
  delivery_charge NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  invoice_number TEXT,
  delivery_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  request_item_id UUID NOT NULL REFERENCES purchase_request_items(id),
  medicine_id UUID NOT NULL REFERENCES medicines(id),
  inventory_id UUID REFERENCES inventory(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  batch_number TEXT,
  expiry_date DATE
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  href TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  order_id UUID REFERENCES orders(id),
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS requests_retailer_idx ON purchase_requests(retailer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS requests_status_idx ON purchase_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS recipients_supplier_idx ON request_recipients(supplier_id, request_id);
CREATE INDEX IF NOT EXISTS quotations_request_idx ON quotations(request_id);
CREATE INDEX IF NOT EXISTS orders_retailer_idx ON orders(retailer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_supplier_idx ON orders(supplier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_supplier_idx ON inventory(supplier_id, medicine_id);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, created_at DESC);


-- Private business drug-licence submissions. Document bytes stay server-side.
CREATE TABLE IF NOT EXISTS licence_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  licence_number TEXT NOT NULL,
  licence_form TEXT NOT NULL CHECK (licence_form IN ('20','21','20B','21B')),
  licence_state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
  premises_address TEXT NOT NULL,
  licence_holder_name TEXT NOT NULL,
  competent_person_name TEXT,
  document_name TEXT NOT NULL,
  document_mime_type TEXT NOT NULL CHECK (document_mime_type IN ('application/pdf','image/jpeg','image/png','image/webp')),
  document_data BYTEA NOT NULL,
  document_sha256 CHAR(64) NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','under_review','needs_correction','verified','rejected','suspended')),
  verification_source TEXT NOT NULL DEFAULT 'not_checked'
    CHECK (verification_source IN ('not_checked','up_fsda_directory','ondls','authority_confirmation','manual_document_review')),
  verification_reference TEXT,
  verification_notes TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS licence_submissions_user_idx ON licence_submissions(user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS licence_submissions_status_idx ON licence_submissions(status, submitted_at DESC);

CREATE TABLE IF NOT EXISTS licence_verification_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES licence_submissions(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('submitted','under_review','needs_correction','verified','rejected','suspended')),
  verification_source TEXT NOT NULL DEFAULT 'not_checked',
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS licence_events_submission_idx ON licence_verification_events(submission_id, created_at ASC);


-- Assisted verification: official record comparison, private evidence and re-check reminders.
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS official_licence_number TEXT;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS official_licence_form TEXT;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS official_holder_name TEXT;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS official_premises_address TEXT;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS licence_valid_until DATE;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS verification_recheck_on DATE;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS verification_evidence_name TEXT;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS verification_evidence_mime_type TEXT;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS verification_evidence_data BYTEA;
ALTER TABLE licence_submissions ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS licence_recheck_due_idx ON licence_submissions(verification_recheck_on)
  WHERE status='verified' AND reminder_sent_at IS NULL;
