BEGIN;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations WHERE versao='0012') THEN RAISE EXCEPTION 'Aplique 0012 primeiro'; END IF; END; $$;
-- AUTOMATICA is an explicit choice to use PTAX instead of a previously reported actual rate.
-- Historical manual rates and the original payment remain untouched.
ALTER TABLE public.recebimentos_cambio DROP CONSTRAINT recebimentos_cambio_tipo_check, DROP CONSTRAINT recebimentos_cambio_check;
ALTER TABLE public.recebimentos_cambio ADD CONSTRAINT recebimentos_cambio_tipo_check CHECK (tipo IN ('REFERENCIA','EFETIVA','AUTOMATICA')),
 ADD CONSTRAINT recebimentos_cambio_check CHECK ((tipo='EFETIVA' AND fonte='MANUAL' AND NOT contingencia) OR (tipo IN ('REFERENCIA','AUTOMATICA') AND fonte='BCB_PTAX_COMPRA' AND data_cotacao IS NOT NULL));
CREATE OR REPLACE FUNCTION public.funilador_validar_recebimento_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p record; r record;
BEGIN
 SELECT moeda,recebido_em,anulado_em INTO p FROM public.marcos_pagamentos WHERE id=NEW.pagamento_id FOR UPDATE;
 IF NOT FOUND OR p.moeda <> 'USD' OR p.anulado_em IS NOT NULL THEN RAISE EXCEPTION 'Recebimento USD ativo obrigatório' USING ERRCODE='23514'; END IF;
 IF NEW.tipo IN ('REFERENCIA','AUTOMATICA') AND NEW.data_cotacao > p.recebido_em THEN RAISE EXCEPTION 'Referência posterior ao recebimento' USING ERRCODE='23514'; END IF;
 IF NEW.tipo='AUTOMATICA' THEN
   SELECT taxa,data_cotacao,contingencia INTO r FROM public.recebimentos_cambio WHERE pagamento_id=NEW.pagamento_id AND tipo='REFERENCIA' ORDER BY registrado_em DESC,id DESC LIMIT 1;
   IF NOT FOUND OR (NEW.taxa,NEW.data_cotacao,NEW.contingencia) IS DISTINCT FROM (r.taxa,r.data_cotacao,r.contingencia) THEN RAISE EXCEPTION 'Referência PTAX registrada obrigatória' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
-- Preserve exactly the type/typmod of the existing view column when replacing the expression.
DO $migracao$
DECLARE tipo_vigente text;
BEGIN
 SELECT format_type(atttypid,atttypmod) INTO STRICT tipo_vigente FROM pg_attribute
 WHERE attrelid='public.funilador_pagamentos_cambio'::regclass AND attname='taxa_efetiva_vigente' AND NOT attisdropped;
 EXECUTE format($view$
CREATE OR REPLACE VIEW public.funilador_pagamentos_cambio AS
 SELECT pg.*, (CASE WHEN e.tipo='AUTOMATICA' THEN NULL ELSE COALESCE(e.taxa,pg.taxa_efetiva) END)::%s AS taxa_efetiva_vigente,
 r.taxa AS taxa_referencia, r.data_cotacao AS data_referencia, r.contingencia AS referencia_contingencia,
 CASE WHEN e.tipo='EFETIVA' THEN e.registrado_em END AS efetiva_revisada_em,
 CASE WHEN e.tipo='EFETIVA' THEN e.data_cotacao END AS data_conversao_efetiva,
 CASE WHEN e.tipo='AUTOMATICA' THEN NULL WHEN e.taxa IS NOT NULL THEN 'MANUAL_REVISAO' WHEN pg.taxa_efetiva IS NOT NULL THEN 'MANUAL_REGISTRO' END AS fonte_efetiva
 FROM public.marcos_pagamentos pg
 LEFT JOIN LATERAL (SELECT x.taxa,x.data_cotacao,x.contingencia FROM public.recebimentos_cambio x WHERE x.pagamento_id=pg.id AND x.tipo='REFERENCIA' ORDER BY x.registrado_em DESC,x.id DESC LIMIT 1) r ON true
 LEFT JOIN LATERAL (SELECT x.tipo,x.taxa,x.registrado_em,x.data_cotacao FROM public.recebimentos_cambio x WHERE x.pagamento_id=pg.id AND x.tipo IN ('EFETIVA','AUTOMATICA') ORDER BY x.registrado_em DESC,x.id DESC LIMIT 1) e ON true
$view$,tipo_vigente);
END; $migracao$;
INSERT INTO funilador_meta.schema_migrations(versao,arquivo,metodo) VALUES ('0013','0013_modo_avaliacao_cambial.sql','migration');
COMMIT;
