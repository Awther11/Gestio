-- Rode no SQL Editor do Supabase (ou use `npx prisma db push`).
-- Adiciona o limite de crédito (fiado) por cliente. Clientes antigos ficam com limite 0.
ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS limite_credito numeric(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.clientes
  DROP CONSTRAINT IF EXISTS clientes_limite_credito_nao_negativo;
ALTER TABLE public.clientes
  ADD CONSTRAINT clientes_limite_credito_nao_negativo CHECK (limite_credito >= 0);

-- Opcional: dar um limite aos clientes que já existem (ex.: R$ 100,00)
-- UPDATE public.clientes SET limite_credito = 100 WHERE limite_credito = 0;
