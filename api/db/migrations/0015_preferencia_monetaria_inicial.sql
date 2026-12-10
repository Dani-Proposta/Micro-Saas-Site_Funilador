BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations WHERE versao='0014') THEN RAISE EXCEPTION 'Aplique 0014 primeiro'; END IF;
END; $$;
ALTER TABLE public.clientes ADD COLUMN moeda_preferencial_confirmada boolean NOT NULL DEFAULT false;
-- Não reclassificar contas existentes nem alterar contratos históricos.
UPDATE public.clientes SET moeda_preferencial_confirmada=true WHERE usuario_id IS NOT NULL;
INSERT INTO funilador_meta.schema_migrations(versao,arquivo,metodo) VALUES ('0015','0015_preferencia_monetaria_inicial.sql','migration');
COMMIT;
