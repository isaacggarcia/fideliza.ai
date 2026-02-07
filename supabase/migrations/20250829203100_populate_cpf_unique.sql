-- Popula o campo cpf_unique para clientes existentes
UPDATE customers 
SET cpf_unique = REGEXP_REPLACE(cpf, '[^0-9]', '', 'g')
WHERE cpf_unique IS NULL AND cpf IS NOT NULL;
