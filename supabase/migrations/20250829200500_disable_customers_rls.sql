-- Disable RLS on customers table to allow admin operations without policy restrictions

-- Disable RLS on customers table
ALTER TABLE customers DISABLE ROW LEVEL SECURITY;

-- Also disable RLS on customer_companies table
ALTER TABLE customer_companies DISABLE ROW LEVEL SECURITY;

-- Drop all existing policies (cleanup)
DROP POLICY IF EXISTS "customers_select_policy" ON customers;
DROP POLICY IF EXISTS "customers_insert_policy" ON customers;
DROP POLICY IF EXISTS "customers_update_policy" ON customers;
DROP POLICY IF EXISTS "customers_delete_policy" ON customers;

DROP POLICY IF EXISTS "customer_companies_select_policy" ON customer_companies;
DROP POLICY IF EXISTS "customer_companies_insert_policy" ON customer_companies;
DROP POLICY IF EXISTS "customer_companies_update_policy" ON customer_companies;
DROP POLICY IF EXISTS "customer_companies_delete_policy" ON customer_companies;
