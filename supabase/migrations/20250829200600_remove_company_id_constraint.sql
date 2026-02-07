-- Remove NOT NULL constraint from company_id in customers table
-- since we're now using customer_companies for the relationship

ALTER TABLE customers ALTER COLUMN company_id DROP NOT NULL;
