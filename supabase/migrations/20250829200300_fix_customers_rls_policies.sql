-- Fix RLS policies for customers table to allow admin operations

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "customers_select_policy" ON customers;
DROP POLICY IF EXISTS "customers_insert_policy" ON customers;
DROP POLICY IF EXISTS "customers_update_policy" ON customers;
DROP POLICY IF EXISTS "customers_delete_policy" ON customers;

-- Create new policies that allow admin operations
-- Allow admins to select customers from their company
CREATE POLICY "customers_select_policy" ON customers
  FOR SELECT
  USING (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and customer belongs to their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customers.company_id
    )
    OR
    -- Allow customers to see their own data
    customers.auth_user_id = auth.uid()
  );

-- Allow admins to insert customers
CREATE POLICY "customers_insert_policy" ON customers
  FOR INSERT
  WITH CHECK (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and inserting customer for their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customers.company_id
    )
  );

-- Allow admins to update customers
CREATE POLICY "customers_update_policy" ON customers
  FOR UPDATE
  USING (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and customer belongs to their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customers.company_id
    )
    OR
    -- Allow customers to update their own data
    customers.auth_user_id = auth.uid()
  );

-- Allow admins to delete customers
CREATE POLICY "customers_delete_policy" ON customers
  FOR DELETE
  USING (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and customer belongs to their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customers.company_id
    )
  );

-- Also create policies for customer_companies table
-- Drop existing policies if they exist
DROP POLICY IF EXISTS "customer_companies_select_policy" ON customer_companies;
DROP POLICY IF EXISTS "customer_companies_insert_policy" ON customer_companies;
DROP POLICY IF EXISTS "customer_companies_update_policy" ON customer_companies;
DROP POLICY IF EXISTS "customer_companies_delete_policy" ON customer_companies;

-- Create policies for customer_companies
CREATE POLICY "customer_companies_select_policy" ON customer_companies
  FOR SELECT
  USING (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and record belongs to their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customer_companies.company_id
    )
    OR
    -- Allow customers to see their own data
    customer_companies.auth_user_id = auth.uid()
  );

CREATE POLICY "customer_companies_insert_policy" ON customer_companies
  FOR INSERT
  WITH CHECK (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and inserting for their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customer_companies.company_id
    )
  );

CREATE POLICY "customer_companies_update_policy" ON customer_companies
  FOR UPDATE
  USING (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and record belongs to their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customer_companies.company_id
    )
    OR
    -- Allow customers to update their own data
    customer_companies.auth_user_id = auth.uid()
  );

CREATE POLICY "customer_companies_delete_policy" ON customer_companies
  FOR DELETE
  USING (
    -- Allow if user is superadmin
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'superadmin'
    )
    OR
    -- Allow if user is company admin and record belongs to their company
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
      AND users.company_id = customer_companies.company_id
    )
  );
