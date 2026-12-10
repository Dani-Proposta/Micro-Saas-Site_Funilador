BEGIN;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations WHERE versao = '0009') THEN
        RAISE EXCEPTION 'Aplique a migracao 0009 antes da 0010';
    END IF;
END $$;
-- Histórico de referências, não de conversões realizadas. A trava BRL permanece.
CREATE TABLE public.projetos_cambio_referencias (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    projeto_id uuid NOT NULL REFERENCES public.projetos(id) ON DELETE RESTRICT,
    anterior_id uuid UNIQUE,
    fonte text NOT NULL CHECK (fonte IN ('BCB_PTAX_COMPRA', 'MANUAL')),
    par text NOT NULL DEFAULT 'USD/BRL' CHECK (par = 'USD/BRL'),
    taxa numeric(10,6) NOT NULL CHECK (taxa > 0 AND taxa < 10000),
    data_solicitada date NOT NULL,
    data_cotacao date NOT NULL CHECK (data_cotacao <= data_solicitada),
    publicado_em text,
    consultada_em timestamptz,
    motivo text NOT NULL CHECK (char_length(motivo) BETWEEN 3 AND 500),
    registrado_por text NOT NULL,
    registrado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (projeto_id, id),
    FOREIGN KEY (projeto_id, anterior_id) REFERENCES public.projetos_cambio_referencias(projeto_id, id) ON DELETE RESTRICT,
    CHECK ((fonte = 'BCB_PTAX_COMPRA' AND publicado_em IS NOT NULL AND consultada_em IS NOT NULL)
        OR (fonte = 'MANUAL' AND publicado_em IS NULL AND consultada_em IS NULL AND data_cotacao = data_solicitada))
);
CREATE UNIQUE INDEX projetos_cambio_primeira_idx ON public.projetos_cambio_referencias(projeto_id) WHERE anterior_id IS NULL;
CREATE INDEX projetos_cambio_historico_idx ON public.projetos_cambio_referencias(projeto_id, registrado_em DESC, id DESC);
REVOKE ALL ON public.projetos_cambio_referencias FROM PUBLIC, funilador_runtime;
GRANT SELECT, INSERT ON public.projetos_cambio_referencias TO funilador_runtime;
INSERT INTO funilador_meta.schema_migrations (versao, arquivo, metodo) VALUES ('0010','0010_referencias_cambiais.sql','migration');
COMMIT;
