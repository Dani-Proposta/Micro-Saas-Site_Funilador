-- D02: executar somente após 0015, como administrador. Somente leitura.
BEGIN READ ONLY;
SELECT versao, arquivo, registrada_em, metodo FROM funilador_meta.schema_migrations ORDER BY versao;
SELECT lpad(n::text,4,'0') AS migracao_ausente FROM generate_series(1,15) n
WHERE NOT EXISTS (SELECT 1 FROM funilador_meta.schema_migrations m WHERE m.versao=lpad(n::text,4,'0'));
SELECT
 (SELECT count(*) FROM public.marcos_pagamentos pg JOIN public.projetos_marcos m ON m.id=pg.marco_id JOIN public.projetos p ON p.id=m.projeto_id WHERE pg.moeda IS DISTINCT FROM p.moeda) AS pagamentos_inconsistentes,
 (SELECT count(*) FROM public.projetos_propostas pp JOIN public.conversas c ON c.id=pp.conversa_id JOIN public.projetos p ON p.id=c.projeto_id WHERE pp.moeda IS DISTINCT FROM p.moeda) AS propostas_inconsistentes,
 (SELECT count(*) FROM public.projetos p JOIN public.solicitacoes s ON s.id=p.solicitacao_id WHERE p.moeda IS DISTINCT FROM s.moeda OR p.cliente_id IS DISTINCT FROM s.cliente_id) AS solicitacoes_inconsistentes;
SELECT has_schema_privilege('funilador_runtime','funilador_meta','USAGE') AS acesso_meta_indevido,
 has_column_privilege('funilador_runtime','public.marcos_pagamentos','valor','UPDATE') AS altera_valor_indevidamente,
 has_column_privilege('funilador_runtime','public.marcos_pagamentos','anulado_em','UPDATE') AS pode_anular;
SELECT t AS objeto,
 has_table_privilege('funilador_runtime',t,'SELECT') AS pode_ler,
 has_table_privilege('funilador_runtime',t,'INSERT') AS pode_inserir,
 has_any_column_privilege('funilador_runtime',t,'UPDATE') AS pode_alterar_indevidamente,
 has_table_privilege('funilador_runtime',t,'DELETE') AS pode_apagar_indevidamente,
 has_table_privilege('funilador_runtime',t,'TRUNCATE') AS pode_truncar_indevidamente
FROM unnest(ARRAY['public.recebimentos_cambio','public.projetos_cambio_referencias','public.ptax_fechamentos_cache']) t;
SELECT has_table_privilege('funilador_runtime','public.funilador_pagamentos_cambio','SELECT') AS pode_ler_view;
ROLLBACK;
