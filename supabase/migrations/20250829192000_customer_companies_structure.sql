/*
  # Reestruturação para Cadastro Único por Cliente
  
  Esta migração implementa o sistema de cadastro único por cliente com CPF,
  permitindo que um cliente seja vinculado a múltiplas empresas.
  
  ## Mudanças:
  1. Criar tabela customer_companies para relação N:N
  2. Adicionar CPF único na tabela customers
  3. Migrar dados existentes
  4. Atualizar políticas RLS
*/

-- 1. Criar tabela customer_companies
CREATE TABLE IF NOT EXISTS customer_companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_cpf text NOT NULL,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  points integer DEFAULT 0,
  password text NOT NULL,
  auth_user_id uuid,
  created_at timestamptz DEFAULT now(),
  UNIQUE(customer_cpf, company_id)
);

-- 2. Adicionar coluna CPF na tabela customers se não existir
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'customers' AND column_name = 'cpf_unique') THEN
    ALTER TABLE customers ADD COLUMN cpf_unique text UNIQUE;
  END IF;
END $$;

-- 3. Migrar dados existentes da tabela customers para customer_companies
INSERT INTO customer_companies (customer_cpf, company_id, points, password, auth_user_id, created_at)
SELECT 
  REPLACE(REPLACE(REPLACE(cpf, '.', ''), '-', ''), ' ', '') as customer_cpf,
  company_id,
  points,
  password,
  auth_user_id,
  created_at
FROM customers
WHERE cpf IS NOT NULL
ON CONFLICT (customer_cpf, company_id) DO NOTHING;

-- 4. Atualizar tabela customers com CPF limpo
UPDATE customers 
SET cpf_unique = REPLACE(REPLACE(REPLACE(cpf, '.', ''), '-', ''), ' ', '')
WHERE cpf IS NOT NULL AND cpf_unique IS NULL;

-- 5. Remover colunas desnecessárias da tabela customers
-- (Manter por enquanto para compatibilidade, remover depois)
-- ALTER TABLE customers DROP COLUMN IF EXISTS points;
-- ALTER TABLE customers DROP COLUMN IF EXISTS password;
-- ALTER TABLE customers DROP COLUMN IF EXISTS company_id;
-- ALTER TABLE customers DROP COLUMN IF EXISTS auth_user_id;

-- 6. Habilitar RLS na nova tabela
ALTER TABLE customer_companies ENABLE ROW LEVEL SECURITY;

-- 7. Criar políticas RLS para customer_companies
CREATE POLICY "Customer companies viewable by authenticated users"
  ON customer_companies
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Customer companies manageable by authenticated users"
  ON customer_companies
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 8. Criar índices para performance
CREATE INDEX IF NOT EXISTS idx_customer_companies_cpf ON customer_companies(customer_cpf);
CREATE INDEX IF NOT EXISTS idx_customer_companies_company ON customer_companies(company_id);
CREATE INDEX IF NOT EXISTS idx_customer_companies_auth_user ON customer_companies(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_customers_cpf_unique ON customers(cpf_unique);

-- 9. Adicionar constraint para CPF brasileiro válido
ALTER TABLE customers ADD CONSTRAINT valid_cpf_format 
CHECK (cpf_unique ~ '^[0-9]{11}$');

-- 10. Atualizar tabela loyalty_requests para usar customer_cpf
-- (Adicionar coluna para compatibilidade)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'loyalty_requests' AND column_name = 'customer_cpf') THEN
    ALTER TABLE loyalty_requests ADD COLUMN customer_cpf text;
  END IF;
END $$;

-- Atualizar loyalty_requests com CPF dos clientes
UPDATE loyalty_requests lr
SET customer_cpf = c.cpf_unique
FROM customers c
WHERE lr.customer_id = c.id
AND lr.customer_cpf IS NULL;

-- 11. Atualizar tabela sales para usar customer_cpf
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sales' AND column_name = 'customer_cpf') THEN
    ALTER TABLE sales ADD COLUMN customer_cpf text;
  END IF;
END $$;

-- Atualizar sales com CPF dos clientes
UPDATE sales s
SET customer_cpf = c.cpf_unique
FROM customers c
WHERE s.customer_id = c.id
AND s.customer_cpf IS NULL;

-- 12. Atualizar tabela points_transactions para usar customer_cpf
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'points_transactions' AND column_name = 'customer_cpf') THEN
    ALTER TABLE points_transactions ADD COLUMN customer_cpf text;
  END IF;
END $$;

-- Atualizar points_transactions com CPF dos clientes
UPDATE points_transactions pt
SET customer_cpf = c.cpf_unique
FROM customers c
WHERE pt.customer_id = c.id
AND pt.customer_cpf IS NULL;

-- 13. Criar função para buscar empresas de um cliente
CREATE OR REPLACE FUNCTION get_customer_companies(customer_cpf_param text)
RETURNS TABLE (
  id uuid,
  customer_cpf text,
  company_id uuid,
  company_name text,
  company_slug text,
  points integer,
  created_at timestamptz
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cc.id,
    cc.customer_cpf,
    cc.company_id,
    c.name as company_name,
    c.slug as company_slug,
    cc.points,
    cc.created_at
  FROM customer_companies cc
  JOIN companies c ON cc.company_id = c.id
  WHERE cc.customer_cpf = customer_cpf_param
  ORDER BY cc.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 14. Criar função para vincular cliente a empresa
CREATE OR REPLACE FUNCTION link_customer_to_company(
  customer_cpf_param text,
  company_id_param uuid,
  password_param text DEFAULT NULL
)
RETURNS uuid AS $$
DECLARE
  link_id uuid;
  default_password text;
BEGIN
  -- Se não forneceu senha, usar telefone limpo como padrão
  IF password_param IS NULL THEN
    SELECT REGEXP_REPLACE(phone, '[^0-9]', '', 'g') INTO default_password
    FROM customers WHERE cpf_unique = customer_cpf_param;
  ELSE
    default_password := password_param;
  END IF;
  
  -- Inserir vinculação
  INSERT INTO customer_companies (customer_cpf, company_id, points, password)
  VALUES (customer_cpf_param, company_id_param, 0, default_password)
  RETURNING id INTO link_id;
  
  RETURN link_id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Cliente já está vinculado a esta empresa';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 15. Comentários para documentação
COMMENT ON TABLE customer_companies IS 'Tabela de relacionamento N:N entre clientes e empresas, permitindo que um cliente tenha conta em múltiplas empresas';
COMMENT ON COLUMN customer_companies.customer_cpf IS 'CPF do cliente (apenas números, 11 dígitos)';
COMMENT ON COLUMN customer_companies.company_id IS 'ID da empresa onde o cliente está vinculado';
COMMENT ON COLUMN customer_companies.points IS 'Pontos do cliente nesta empresa específica';
COMMENT ON COLUMN customer_companies.password IS 'Senha do cliente para esta empresa (inicialmente o telefone)';
COMMENT ON COLUMN customers.cpf_unique IS 'CPF único do cliente (apenas números, 11 dígitos)';
