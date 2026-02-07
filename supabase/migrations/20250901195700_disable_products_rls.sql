-- Temporarily disable RLS on products table to test customer access
-- This will help us identify if RLS policies are blocking customer access

ALTER TABLE products DISABLE ROW LEVEL SECURITY;
