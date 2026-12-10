BEGIN;

ALTER TABLE public.usuarios_configuracoes
    ADD COLUMN idioma text NOT NULL DEFAULT 'pt-BR',
    ADD CONSTRAINT usuarios_configuracoes_idioma_check CHECK (idioma IN ('pt-BR', 'en'));

ALTER TABLE public.convites
    ADD COLUMN idioma_inicial text NOT NULL DEFAULT 'pt-BR',
    ADD CONSTRAINT convites_idioma_inicial_check CHECK (idioma_inicial IN ('pt-BR', 'en'));

INSERT INTO funilador_meta.schema_migrations (versao, arquivo, metodo)
VALUES ('0008', '0008_idioma.sql', 'migration');
COMMIT;
