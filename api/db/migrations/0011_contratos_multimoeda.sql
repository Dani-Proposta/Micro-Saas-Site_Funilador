BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations WHERE versao='0010') THEN RAISE EXCEPTION 'Aplique 0010 primeiro'; END IF;
END; $$;
-- Uma moeda por projeto. Solicitações permanecem BRL até a próxima etapa.
ALTER TABLE public.projetos DROP CONSTRAINT projetos_moeda_brl_ate_ativacao,
 ADD COLUMN moeda_bloqueada boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT projetos_moeda_solicitacao_check CHECK (solicitacao_id IS NULL OR moeda='BRL');
UPDATE public.projetos p SET moeda_bloqueada=true
 WHERE p.valor_acordado IS NOT NULL OR p.solicitacao_id IS NOT NULL
 OR EXISTS (SELECT 1 FROM public.projetos_marcos m WHERE m.projeto_id=p.id)
 OR EXISTS (SELECT 1 FROM public.projetos_propostas pp JOIN public.conversas c ON c.id=pp.conversa_id WHERE c.projeto_id=p.id);
ALTER TABLE public.projetos_propostas DROP CONSTRAINT projetos_propostas_moeda_brl_ate_ativacao;
ALTER TABLE public.marcos_pagamentos DROP CONSTRAINT marcos_pagamentos_moeda_brl_ate_ativacao,
 ADD COLUMN taxa_efetiva numeric(10,6),
 ADD CONSTRAINT marcos_pagamentos_taxa_check CHECK (taxa_efetiva IS NULL OR (moeda='USD' AND taxa_efetiva > 0 AND taxa_efetiva < 10000));
-- Impede reinterpretar contratos/recebimentos existentes. Locks na linha do projeto
-- também serializam inserts de marcos, propostas e recebimentos.
CREATE FUNCTION public.funilador_proteger_moeda_projeto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP = 'UPDATE' THEN
 IF NEW.moeda IS DISTINCT FROM OLD.moeda AND (OLD.moeda_bloqueada OR OLD.valor_acordado IS NOT NULL OR OLD.solicitacao_id IS NOT NULL OR EXISTS (SELECT 1 FROM public.projetos_marcos WHERE projeto_id=OLD.id) OR EXISTS (SELECT 1 FROM public.projetos_propostas pp JOIN public.conversas c ON c.id=pp.conversa_id WHERE c.projeto_id=OLD.id)) THEN
  RAISE EXCEPTION 'Moeda contratual bloqueada: existem registros' USING ERRCODE='23514';
 END IF;
 NEW.moeda_bloqueada := OLD.moeda_bloqueada OR NEW.moeda_bloqueada;
 END IF;
 NEW.moeda_bloqueada := NEW.moeda_bloqueada OR NEW.valor_acordado IS NOT NULL OR NEW.solicitacao_id IS NOT NULL;
 RETURN NEW;
END; $$;
CREATE TRIGGER funilador_proteger_moeda_projeto BEFORE INSERT OR UPDATE OF moeda, moeda_bloqueada, valor_acordado, solicitacao_id ON public.projetos FOR EACH ROW EXECUTE FUNCTION public.funilador_proteger_moeda_projeto();
CREATE FUNCTION public.funilador_validar_moeda_filha() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m text; pid uuid;
BEGIN
 IF TG_TABLE_NAME='marcos_pagamentos' THEN
  SELECT p.moeda,p.id INTO m,pid FROM public.projetos p JOIN public.projetos_marcos x ON x.projeto_id=p.id WHERE x.id=NEW.marco_id FOR UPDATE OF p;
 ELSE
  SELECT p.moeda,p.id INTO m,pid FROM public.projetos p JOIN public.conversas c ON c.projeto_id=p.id WHERE c.id=NEW.conversa_id FOR UPDATE OF p;
 END IF;
 IF m IS NULL OR NEW.moeda IS DISTINCT FROM m THEN RAISE EXCEPTION 'Moeda incompatível com projeto' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.moeda IS DISTINCT FROM OLD.moeda THEN RAISE EXCEPTION 'Moeda histórica imutável' USING ERRCODE='23514'; END IF;
 END IF;
 UPDATE public.projetos SET moeda_bloqueada=true WHERE id=pid AND NOT moeda_bloqueada;
 RETURN NEW;
END; $$;
CREATE TRIGGER funilador_moeda_pagamento BEFORE INSERT OR UPDATE OF moeda, marco_id ON public.marcos_pagamentos FOR EACH ROW EXECUTE FUNCTION public.funilador_validar_moeda_filha();
CREATE TRIGGER funilador_moeda_proposta BEFORE INSERT OR UPDATE OF moeda, conversa_id ON public.projetos_propostas FOR EACH ROW EXECUTE FUNCTION public.funilador_validar_moeda_filha();
CREATE FUNCTION public.funilador_travar_projeto_moeda_marco() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 PERFORM 1 FROM public.projetos WHERE id=NEW.projeto_id FOR UPDATE;
 UPDATE public.projetos SET moeda_bloqueada=true WHERE id=NEW.projeto_id AND NOT moeda_bloqueada;
 IF TG_OP='UPDATE' THEN IF NEW.projeto_id IS DISTINCT FROM OLD.projeto_id THEN RAISE EXCEPTION 'Projeto do marco imutável' USING ERRCODE='23514'; END IF; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER funilador_travar_projeto_moeda_marco BEFORE INSERT OR UPDATE OF projeto_id ON public.projetos_marcos FOR EACH ROW EXECUTE FUNCTION public.funilador_travar_projeto_moeda_marco();
CREATE OR REPLACE VIEW public.funilador_marcos_resumo AS
 SELECT m.id,
    m.projeto_id,
    m.titulo,
    m.descricao,
    m.status,
    m.valor,
    m.prazo_entrega,
    m.vencimento,
    m.cobranca_iniciada,
    m.bloqueia_progresso,
    m.saldo_dispensado,
    m.criada_em,
    m.atualizada_em,
    COALESCE(pg.recebido, (0)::numeric) AS recebido,
        CASE
            WHEN (m.valor IS NULL) THEN NULL::numeric
            WHEN m.saldo_dispensado THEN (0)::numeric
            ELSE GREATEST((m.valor - COALESCE(pg.recebido, (0)::numeric)), (0)::numeric)
        END AS saldo,
    COALESCE(pg.pagamentos, '[]'::jsonb) AS pagamentos
   FROM (public.projetos_marcos m
     LEFT JOIN LATERAL ( SELECT sum(p.valor) FILTER (WHERE (p.anulado_em IS NULL)) AS recebido,
            jsonb_agg(jsonb_build_object('id', p.id, 'valor', (p.valor)::text, 'recebidoEm', to_char((p.recebido_em)::timestamp with time zone, 'YYYY-MM-DD'::text), 'anuladoEm', p.anulado_em, 'moeda', p.moeda, 'taxaEfetiva', p.taxa_efetiva::text) ORDER BY p.recebido_em, p.id) AS pagamentos
           FROM public.marcos_pagamentos p
          WHERE (p.marco_id = m.id)) pg ON (true));
CREATE OR REPLACE VIEW public.funilador_propostas_publicas AS
 SELECT id,
    mensagem_id,
    resposta_mensagem_id,
    conversa_id,
    status,
    jsonb_build_object('id', id, 'tipo', tipo, 'autorTipo', autor_tipo, 'titulo', titulo, 'descricao', descricao, 'valor', (valor)::text, 'prazoEntrega', to_char((prazo_entrega)::timestamp with time zone, 'YYYY-MM-DD'::text), 'vencimento', to_char((vencimento)::timestamp with time zone, 'YYYY-MM-DD'::text), 'novoTotal', (novo_total)::text, 'novoPrazo', to_char((novo_prazo)::timestamp with time zone, 'YYYY-MM-DD'::text), 'totalBase', (total_base)::text, 'prazoBase', to_char((prazo_base)::timestamp with time zone, 'YYYY-MM-DD'::text), 'status', status, 'marcoId', marco_id, 'anteriorId', anterior_id, 'moeda', moeda) AS dados
   FROM public.projetos_propostas p;
CREATE OR REPLACE FUNCTION public.funilador_notificar_pagamento() RETURNS trigger
    LANGUAGE plpgsql
    AS $_$
DECLARE evento TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN evento := 'Pagamento registrado';
    ELSIF NEW.anulado_em IS NOT NULL AND OLD.anulado_em IS NULL THEN evento := 'Recebimento anulado';
    ELSE RETURN NEW;
    END IF;
    INSERT INTO notificacoes(publico, cliente_id, tipo, referencia_id, titulo, resumo)
    SELECT 'cliente', p.cliente_id, 'projeto', p.id, evento,
        left(p.titulo || ' · ' || m.titulo || ' · ' || (CASE WHEN NEW.moeda='BRL' THEN 'R$' ELSE 'USD' END) || ' ' || replace(NEW.valor::text, '.', ','), 180)
    FROM projetos_marcos m JOIN projetos p ON p.id = m.projeto_id WHERE m.id = NEW.marco_id;
    RETURN NEW;
END; $_$;
INSERT INTO funilador_meta.schema_migrations(versao,arquivo,metodo) VALUES ('0011','0011_contratos_multimoeda.sql','migration');
COMMIT;
