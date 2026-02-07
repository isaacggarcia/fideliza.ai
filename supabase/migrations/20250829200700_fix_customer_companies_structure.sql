-- Fix customer_companies table structure to use customer_id instead of customer_cpf

-- Drop the existing table and recreate with correct structure
DROP TABLE IF EXISTS customer_companies CASCADE;

-- Create customer_companies table with customer_id (UUID) instead of customer_cpf
CREATE TABLE customer_companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  points integer DEFAULT 0,
  password text,
  auth_user_id uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(customer_id, company_id)
);

-- Enable RLS (but we'll disable it right after)
ALTER TABLE customer_companies ENABLE ROW LEVEL SECURITY;

-- Disable RLS immediately
ALTER TABLE customer_companies DISABLE ROW LEVEL SECURITY;

-- Create indexes for better performance
CREATE INDEX idx_customer_companies_customer_id ON customer_companies(customer_id);
CREATE INDEX idx_customer_companies_company_id ON customer_companies(company_id);
CREATE INDEX idx_customer_companies_auth_user_id ON customer_companies(auth_user_id);

-- Migrate existing customers to customer_companies using customer_id
INSERT INTO customer_companies (customer_id, company_id, points, password, auth_user_id, created_at)
SELECT 
  c.id as customer_id,
  c.company_id,
  COALESCE(c.points, 0) as points,
  c.password,
  c.auth_user_id,
  c.created_at
FROM customers c
WHERE c.company_id IS NOT NULL
ON CONFLICT (customer_id, company_id) DO NOTHING;
