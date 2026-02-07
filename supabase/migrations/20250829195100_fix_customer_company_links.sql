-- Migration to fix existing customers that aren't linked to companies
-- This addresses the "Cliente não vinculado a nenhuma empresa" error

-- First, let's identify customers that exist but aren't in customer_companies
INSERT INTO customer_companies (customer_id, company_id, points, created_at, updated_at)
SELECT 
  c.id as customer_id,
  c.company_id,
  COALESCE(c.points, 0) as points,
  c.created_at,
  c.updated_at
FROM customers c
LEFT JOIN customer_companies cc ON c.id = cc.customer_id
WHERE cc.customer_id IS NULL
  AND c.company_id IS NOT NULL;

-- Update points in customer_companies from customers table for any discrepancies
UPDATE customer_companies 
SET points = c.points
FROM customers c
WHERE customer_companies.customer_id = c.id
  AND customer_companies.points != c.points
  AND c.points IS NOT NULL;

-- Clean up: Remove company_id and points columns from customers table
-- (We'll do this in a separate migration after confirming everything works)
-- ALTER TABLE customers DROP COLUMN IF EXISTS company_id;
-- ALTER TABLE customers DROP COLUMN IF EXISTS points;
