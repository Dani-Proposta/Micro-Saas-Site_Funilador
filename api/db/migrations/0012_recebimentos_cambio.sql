BEGIN;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations WHERE versao='0011') THEN RAISE EXCEPTION 'Aplique 0011 primeiro'; END IF; END; $$;
-- Cache oficial durável, não constitui registro de conversão bancária.
CREATE TABLE public.ptax_fechamentos_cache (
 data_cotacao date PRIMARY KEY,
 compra numeric(10,6) NOT NULL CHECK (compra > 0 AND compra < 10000 AND compra <> 'NaN'::numeric),
 venda numeric(10,6) NOT NULL CHECK (venda >= compra AND venda < 10000 AND venda <> 'NaN'::numeric),
 publicado_em text NOT NULL,
 consultada_em timestamptz NOT NULL
);
ALTER TABLE public.projetos_cambio_referencias ADD COLUMN contingencia boolean NOT NULL DEFAULT false;
CREATE TABLE public.recebimentos_cambio (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pagamento_id uuid NOT NULL REFERENCES public.marcos_pagamentos(id) ON DELETE RESTRICT,
 tipo text NOT NULL CHECK (tipo IN ('REFERENCIA','EFETIVA')),
 taxa numeric(10,6) NOT NULL CHECK (taxa > 0 AND taxa < 10000 AND taxa <> 'NaN'::numeric),
 data_cotacao date,
 fonte text NOT NULL CHECK (fonte IN ('BCB_PTAX_COMPRA','MANUAL')),
 contingencia boolean NOT NULL DEFAULT false,
 motivo text NOT NULL CHECK (char_length(motivo) BETWEEN 3 AND 500),
 registrado_por text NOT NULL,
 registrado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK ((tipo='EFETIVA' AND fonte='MANUAL' AND NOT contingencia) OR (tipo='REFERENCIA' AND fonte='BCB_PTAX_COMPRA' AND data_cotacao IS NOT NULL))
);
CREATE INDEX recebimentos_cambio_historico_idx ON public.recebimentos_cambio(pagamento_id,tipo,registrado_em DESC,id DESC);
-- Valida o vínculo e impede cotação posterior à data do recebimento (referência).
CREATE FUNCTION public.funilador_validar_recebimento_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p record;
BEGIN
 SELECT moeda,recebido_em,anulado_em INTO p FROM public.marcos_pagamentos WHERE id=NEW.pagamento_id FOR UPDATE;
 IF NOT FOUND OR p.moeda <> 'USD' OR p.anulado_em IS NOT NULL THEN RAISE EXCEPTION 'Recebimento USD ativo obrigatório' USING ERRCODE='23514'; END IF;
 IF NEW.tipo='REFERENCIA' AND NEW.data_cotacao > p.recebido_em THEN RAISE EXCEPTION 'Referência posterior ao recebimento' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER funilador_validar_recebimento_cambio BEFORE INSERT ON public.recebimentos_cambio FOR EACH ROW EXECUTE FUNCTION public.funilador_validar_recebimento_cambio();
-- Apenas administração consulta esta visão. O pagamento original nunca é reescrito.
CREATE VIEW public.funilador_pagamentos_cambio AS
 SELECT pg.*, COALESCE(e.taxa,pg.taxa_efetiva) AS taxa_efetiva_vigente,
 r.taxa AS taxa_referencia, r.data_cotacao AS data_referencia, r.contingencia AS referencia_contingencia,
 e.registrado_em AS efetiva_revisada_em, e.data_cotacao AS data_conversao_efetiva, CASE WHEN e.taxa IS NOT NULL THEN 'MANUAL_REVISAO' WHEN pg.taxa_efetiva IS NOT NULL THEN 'MANUAL_REGISTRO' END AS fonte_efetiva
 FROM public.marcos_pagamentos pg
 LEFT JOIN LATERAL (SELECT x.taxa,x.data_cotacao,x.contingencia FROM public.recebimentos_cambio x WHERE x.pagamento_id=pg.id AND x.tipo='REFERENCIA' ORDER BY x.registrado_em DESC,x.id DESC LIMIT 1) r ON true
 LEFT JOIN LATERAL (SELECT x.taxa,x.registrado_em,x.data_cotacao FROM public.recebimentos_cambio x WHERE x.pagamento_id=pg.id AND x.tipo='EFETIVA' ORDER BY x.registrado_em DESC,x.id DESC LIMIT 1) e ON true;
REVOKE ALL ON public.ptax_fechamentos_cache, public.recebimentos_cambio, public.funilador_pagamentos_cambio FROM PUBLIC, funilador_runtime;
GRANT SELECT,INSERT ON public.ptax_fechamentos_cache, public.recebimentos_cambio TO funilador_runtime;
GRANT SELECT ON public.funilador_pagamentos_cambio TO funilador_runtime;
INSERT INTO funilador_meta.schema_migrations(versao,arquivo,metodo) VALUES ('0012','0012_recebimentos_cambio.sql','migration');
COMMIT;
