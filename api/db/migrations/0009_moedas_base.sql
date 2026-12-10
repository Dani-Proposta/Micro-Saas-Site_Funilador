BEGIN;

-- Pré-requisito: migração 0008 aplicada na branch correta.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations WHERE versao = '0008') THEN
        RAISE EXCEPTION 'Aplique a migracao 0008 antes da 0009';
    END IF;
END $$;

-- Todos os valores anteriores eram denominados em BRL.
ALTER TABLE public.clientes
    ADD COLUMN moeda_preferencial text NOT NULL DEFAULT 'BRL',
    ADD CONSTRAINT clientes_moeda_preferencial_check CHECK (moeda_preferencial IN ('BRL', 'USD'));

-- A trava temporária é deliberada: os agregadores, propostas e recebimentos
-- ainda pressupõem BRL. Não remover até a implementação multimoeda completa.
ALTER TABLE public.projetos
    ADD COLUMN moeda text NOT NULL DEFAULT 'BRL',
    ADD CONSTRAINT projetos_moeda_check CHECK (moeda IN ('BRL', 'USD')),
    ADD CONSTRAINT projetos_moeda_brl_ate_ativacao CHECK (moeda = 'BRL');

ALTER TABLE public.solicitacoes
    ADD COLUMN moeda text NOT NULL DEFAULT 'BRL',
    ADD CONSTRAINT solicitacoes_moeda_check CHECK (moeda IN ('BRL', 'USD')),
    ADD CONSTRAINT solicitacoes_moeda_brl_ate_ativacao CHECK (moeda = 'BRL');

ALTER TABLE public.projetos_propostas
    ADD COLUMN moeda text NOT NULL DEFAULT 'BRL',
    ADD CONSTRAINT projetos_propostas_moeda_check CHECK (moeda IN ('BRL', 'USD')),
    ADD CONSTRAINT projetos_propostas_moeda_brl_ate_ativacao CHECK (moeda = 'BRL');

ALTER TABLE public.marcos_pagamentos
    ADD COLUMN moeda text NOT NULL DEFAULT 'BRL',
    ADD CONSTRAINT marcos_pagamentos_moeda_check CHECK (moeda IN ('BRL', 'USD')),
    ADD CONSTRAINT marcos_pagamentos_moeda_brl_ate_ativacao CHECK (moeda = 'BRL');

INSERT INTO funilador_meta.schema_migrations (versao, arquivo, metodo)
VALUES ('0009', '0009_moedas_base.sql', 'migration');

COMMIT;
