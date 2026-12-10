BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations WHERE versao='0013') THEN RAISE EXCEPTION 'Aplique 0013 primeiro'; END IF;
END; $$;
ALTER TABLE public.solicitacoes DROP CONSTRAINT solicitacoes_moeda_brl_ate_ativacao;
ALTER TABLE public.projetos DROP CONSTRAINT projetos_moeda_solicitacao_check;
-- Preserva a relação de cliente da 0003 e impede divergência de moeda na aprovação.
ALTER TABLE public.solicitacoes ADD CONSTRAINT solicitacoes_id_moeda_unique UNIQUE(id,moeda);
ALTER TABLE public.projetos ADD CONSTRAINT projetos_solicitacao_moeda_fkey FOREIGN KEY(solicitacao_id,moeda) REFERENCES public.solicitacoes(id,moeda);
CREATE FUNCTION public.funilador_proteger_moeda_solicitacao() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.moeda IS DISTINCT FROM OLD.moeda THEN RAISE EXCEPTION 'Moeda da solicitação imutável' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER funilador_proteger_moeda_solicitacao BEFORE UPDATE OF moeda ON public.solicitacoes FOR EACH ROW EXECUTE FUNCTION public.funilador_proteger_moeda_solicitacao();
INSERT INTO funilador_meta.schema_migrations(versao,arquivo,metodo) VALUES ('0014','0014_solicitacoes_multimoeda.sql','migration');
COMMIT;
