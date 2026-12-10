// Consultas exclusivamente de leitura. Os agregados monetários são segregados por moeda.
export const PENDENCIAS_ADMIN_SQL = `
            WITH periodo AS (SELECT (NOW() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje),
            ativos AS (
                SELECT p.*, c.nome AS cliente FROM projetos p JOIN clientes c ON c.id = p.cliente_id
                WHERE p.arquivada_em IS NULL AND p.status IN ('planejado','em_andamento')
            ), pagamentos AS (
                SELECT m.id, m.projeto_id, m.titulo, m.vencimento, m.saldo, m.cobranca_iniciada, m.bloqueia_progresso,
                    p.titulo AS projeto, c.nome AS cliente
                FROM funilador_marcos_resumo m JOIN projetos p ON p.id = m.projeto_id JOIN clientes c ON c.id = p.cliente_id
                WHERE m.saldo > 0 AND NOT (p.status = 'cancelado' AND NOT m.cobranca_iniciada
                    AND m.status NOT IN ('concluido','cancelado','aguardando_validacao'))
            ), ultimas AS (
                SELECT cv.id, cv.projeto_id, cv.titulo, c.nome AS cliente, msg.remetente_tipo, msg.enviada_em,
                    COALESCE(msg.enviada_em, cv.criada_em) AS atividade
                FROM conversas cv JOIN clientes c ON c.id = cv.cliente_id
                LEFT JOIN LATERAL (SELECT remetente_tipo, enviada_em FROM mensagens WHERE conversa_id = cv.id
                    ORDER BY enviada_em DESC, id DESC LIMIT 1) msg ON TRUE
                WHERE cv.arquivada_em IS NULL
            ), pendencias AS (
                SELECT 'pagamento_atrasado'::text AS categoria, m.titulo AS titulo, m.projeto || ' · ' || m.cliente AS subtitulo,
                    m.projeto_id AS projeto_id, m.id AS marco_id, NULL::uuid AS conversa_id, m.vencimento AS data,
                    m.saldo::text AS valor, 'Pagamento vencido'::text AS detalhe
                FROM pagamentos m CROSS JOIN periodo WHERE m.vencimento < hoje
                UNION ALL
                SELECT 'pagamento_pendente', m.titulo, m.projeto || ' · ' || m.cliente, m.projeto_id, m.id, NULL, m.vencimento,
                    m.saldo::text, CASE WHEN m.bloqueia_progresso THEN 'Aguardando pagamento para prosseguir' ELSE 'Cobrança iniciada' END
                FROM pagamentos m CROSS JOIN periodo WHERE (m.cobranca_iniciada OR m.bloqueia_progresso) AND (m.vencimento IS NULL OR m.vencimento >= hoje)
                UNION ALL
                SELECT CASE WHEN p.prazo_acordado < hoje THEN 'entrega_atrasada' ELSE 'entrega_proxima' END,
                    p.titulo, p.cliente, p.id, NULL, NULL, p.prazo_acordado, NULL, 'Prazo do projeto'
                FROM ativos p CROSS JOIN periodo WHERE p.prazo_acordado <= hoje + 7
                UNION ALL
                SELECT CASE WHEN m.prazo_entrega < hoje THEN 'entrega_atrasada' ELSE 'entrega_proxima' END,
                    m.titulo, p.titulo || ' · ' || p.cliente, p.id, m.id, NULL, m.prazo_entrega, NULL, 'Prazo do marco'
                FROM projetos_marcos m JOIN ativos p ON p.id = m.projeto_id CROSS JOIN periodo
                WHERE m.status IN ('pendente','em_andamento') AND m.prazo_entrega <= hoje + 7
                UNION ALL
                SELECT 'prioridade_alta', p.titulo, p.cliente, p.id, NULL, NULL, p.prazo_acordado, NULL, 'Prioridade alta'
                FROM ativos p WHERE p.prioridade = 'alta'
                UNION ALL
                SELECT 'sem_atualizacao', p.titulo, p.cliente, p.id, NULL, NULL,
                    (p.atualizada_em AT TIME ZONE 'America/Sao_Paulo')::date, NULL, 'Sem atualização há pelo menos 7 dias'
                FROM ativos p WHERE p.status = 'em_andamento' AND p.atualizada_em <= NOW() - interval '7 days'
                UNION ALL
                SELECT 'aguardando_resposta', u.titulo, u.cliente, u.projeto_id, NULL, u.id,
                    (u.enviada_em AT TIME ZONE 'America/Sao_Paulo')::date, NULL, 'Cliente aguarda resposta há pelo menos 24 horas'
                FROM ultimas u WHERE u.remetente_tipo = 'cliente' AND u.enviada_em <= NOW() - interval '24 hours'
                UNION ALL
                SELECT 'conversa_inativa', u.titulo, u.cliente, p.id, NULL, u.id,
                    (u.atividade AT TIME ZONE 'America/Sao_Paulo')::date, NULL, 'Sem mensagens há pelo menos 7 dias'
                FROM ultimas u JOIN ativos p ON p.id = u.projeto_id
                WHERE p.status = 'em_andamento' AND u.atividade <= NOW() - interval '7 days'
                    AND NOT (COALESCE(u.remetente_tipo,'') = 'cliente' AND u.enviada_em <= NOW() - interval '24 hours')
                UNION ALL
                SELECT 'proposta_pendente', n.titulo, p.titulo || ' · ' || p.cliente, p.id, NULL, cv.id,
                    (n.criada_em AT TIME ZONE 'America/Sao_Paulo')::date, NULL,
                    CASE WHEN n.autor_tipo = 'cliente' THEN 'Aguardando sua resposta' ELSE 'Aguardando resposta do cliente' END
                FROM projetos_propostas n JOIN conversas cv ON cv.id = n.conversa_id JOIN ativos p ON p.id = cv.projeto_id
                WHERE n.status = 'pendente' AND cv.arquivada_em IS NULL
                UNION ALL
                SELECT 'validacao_pendente', m.titulo, p.titulo || ' · ' || p.cliente, p.id, m.id, NULL,
                    (m.atualizada_em AT TIME ZONE 'America/Sao_Paulo')::date, NULL, 'Aguardando validação do cliente'
                FROM projetos_marcos m JOIN ativos p ON p.id = m.projeto_id WHERE m.status = 'aguardando_validacao'
                UNION ALL
                SELECT 'reabertura_pendente', cv.titulo, c.nome, cv.projeto_id, NULL, cv.id,
                    (rr.solicitada_em AT TIME ZONE 'America/Sao_Paulo')::date, NULL, 'Solicitação de reabertura'
                FROM conversas_reaberturas rr JOIN conversas cv ON cv.id = rr.conversa_id JOIN clientes c ON c.id = cv.cliente_id
                WHERE rr.status = 'pendente' AND cv.arquivada_em IS NOT NULL
            ), ordenadas AS (
                SELECT q.*, COUNT(*) OVER (PARTITION BY categoria)::int AS total,
                    SUM(valor::numeric) FILTER (WHERE moeda = 'BRL') OVER (PARTITION BY categoria)::text AS total_brl,
                    SUM(valor::numeric) FILTER (WHERE moeda = 'USD') OVER (PARTITION BY categoria)::text AS total_usd,
                    ROW_NUMBER() OVER (PARTITION BY categoria ORDER BY data NULLS LAST, titulo, projeto_id, marco_id, conversa_id) AS ordem
                FROM (SELECT pe.*, CASE WHEN pe.valor IS NOT NULL THEN p.moeda END AS moeda
                    FROM pendencias pe LEFT JOIN projetos p ON p.id = pe.projeto_id) q
            )
            SELECT categoria, titulo, subtitulo, projeto_id AS "projetoId", marco_id AS "marcoId", conversa_id AS "conversaId",
                to_char(data,'YYYY-MM-DD') AS data, valor, moeda, detalhe, total,
                CASE WHEN total_usd IS NULL THEN total_brl ELSE NULL END AS "totalValor",
                total_brl AS "totalBRL", total_usd AS "totalUSD"
            FROM ordenadas WHERE ordem <= 100 ORDER BY categoria, ordem
        `;

export const RESUMO_FINANCEIRO_SQL = `
            WITH periodo AS (
                SELECT hoje, date_trunc('month', hoje::timestamp)::date AS inicio,
                    (date_trunc('month', hoje::timestamp) + interval '1 month')::date AS proximo,
                    (date_trunc('month', hoje::timestamp) + interval '6 months')::date AS limite
                FROM (SELECT (NOW() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje) d
            ), recebimentos AS (
                SELECT pg.id, pg.valor, pg.recebido_em, pg.taxa_efetiva_vigente AS taxa_efetiva, pg.taxa_referencia, pg.referencia_contingencia, m.projeto_id, m.titulo AS marco,
                    p.titulo AS projeto, c.nome AS cliente
                FROM public.funilador_pagamentos_cambio pg JOIN projetos_marcos m ON m.id = pg.marco_id
                JOIN projetos p ON p.id = m.projeto_id JOIN clientes c ON c.id = p.cliente_id
                WHERE pg.anulado_em IS NULL AND p.moeda = $1 AND pg.moeda = $1
            ), pagos AS (
                SELECT m.id, COALESCE(SUM(pg.valor) FILTER (WHERE pg.anulado_em IS NULL), 0) AS recebido
                FROM projetos_marcos m LEFT JOIN marcos_pagamentos pg ON pg.marco_id = m.id AND pg.moeda = $1 GROUP BY m.id
            ), marcos AS (
                SELECT m.id, m.projeto_id, m.titulo AS marco, p.titulo AS projeto, c.nome AS cliente,
                    m.vencimento, m.cobranca_iniciada, m.bloqueia_progresso,
                    p.arquivada_em IS NOT NULL AS arquivado,
                    CASE WHEN m.saldo_dispensado THEN pg.recebido ELSE COALESCE(m.valor,0) END AS distribuido,
                    CASE WHEN m.saldo_dispensado OR (p.status = 'cancelado' AND NOT m.cobranca_iniciada
                        AND m.status NOT IN ('concluido','cancelado','aguardando_validacao')) THEN 0
                        ELSE GREATEST(COALESCE(m.valor,0) - pg.recebido, 0) END AS saldo
                FROM projetos_marcos m JOIN pagos pg ON pg.id = m.id
                JOIN projetos p ON p.id = m.projeto_id JOIN clientes c ON c.id = p.cliente_id
                WHERE p.moeda = $1
            ), pendentes AS (
                SELECT m.*, CASE WHEN vencimento IS NULL THEN 'sem_data'
                    WHEN vencimento < hoje THEN 'atrasado'
                    WHEN vencimento < proximo THEN 'mes' ELSE 'futuro' END AS categoria
                FROM marcos m CROSS JOIN periodo WHERE saldo > 0
            ), distribuicao AS (
                SELECT projeto_id, SUM(distribuido) AS total FROM marcos GROUP BY projeto_id
            ), meses AS (
                SELECT g::date AS mes FROM periodo, LATERAL generate_series(inicio::timestamp, (limite - interval '1 month')::timestamp, interval '1 month') g
            ), meses_historico AS (
                SELECT g::date AS mes FROM periodo, LATERAL generate_series((inicio - interval '11 months')::timestamp, inicio::timestamp, interval '1 month') g
            )
            SELECT $1::text AS moeda, to_char(hoje,'YYYY-MM-DD') AS hoje,
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('mes',to_char(mes,'YYYY-MM'),
                    'recebido',COALESCE((SELECT SUM(valor) FROM recebimentos WHERE recebido_em >= mes AND recebido_em < mes + interval '1 month'),0)::text,
                    'recebidoAvaliadoBRL',CASE WHEN $1='USD' THEN COALESCE((SELECT SUM(round(valor * COALESCE(taxa_efetiva,taxa_referencia),2)) FROM recebimentos WHERE recebido_em >= mes AND recebido_em < mes + interval '1 month'),0)::text ELSE NULL END,
                    'semReferencia',CASE WHEN $1='USD' THEN (SELECT COUNT(*)::int FROM recebimentos WHERE recebido_em >= mes AND recebido_em < mes + interval '1 month' AND taxa_efetiva IS NULL AND taxa_referencia IS NULL) ELSE 0 END) ORDER BY mes),'[]'::jsonb) FROM meses_historico) AS historico,
                COALESCE((SELECT SUM(valor) FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo),0)::text AS "recebidoMes",
                CASE WHEN $1 = 'USD' THEN COALESCE((SELECT SUM(round(valor * taxa_efetiva,2)) FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo AND taxa_efetiva IS NOT NULL),0)::text ELSE NULL END AS "recebidoConvertidoMesBRL",
                CASE WHEN $1 = 'USD' THEN (SELECT COUNT(*)::int FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo AND taxa_efetiva IS NULL) ELSE 0 END AS "recebimentosSemTaxaMes",
                CASE WHEN $1 = 'USD' THEN COALESCE((SELECT SUM(valor) FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo AND taxa_efetiva IS NULL),0)::text ELSE NULL END AS "recebidoSemTaxaMesUSD",
                CASE WHEN $1 = 'USD' THEN COALESCE((SELECT SUM(round(valor * COALESCE(taxa_efetiva,taxa_referencia),2)) FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo),0)::text ELSE NULL END AS "recebidoAvaliadoMesBRL",
                CASE WHEN $1 = 'USD' THEN (SELECT COUNT(*)::int FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo AND taxa_efetiva IS NULL AND taxa_referencia IS NOT NULL) ELSE 0 END AS "recebimentosPtaxMes",
                CASE WHEN $1 = 'USD' THEN (SELECT COUNT(*)::int FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo AND taxa_efetiva IS NULL AND taxa_referencia IS NULL) ELSE 0 END AS "recebimentosSemReferenciaMes",
                CASE WHEN $1 = 'USD' THEN (SELECT COUNT(*)::int FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo AND taxa_efetiva IS NULL AND referencia_contingencia IS TRUE) ELSE 0 END AS "recebimentosContingenciaMes",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE categoria = 'mes'),0)::text AS "aReceberMes",
                (COALESCE((SELECT SUM(valor) FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo),0) + COALESCE((SELECT SUM(saldo) FROM pendentes WHERE categoria = 'mes'),0))::text AS "totalMes",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE categoria = 'futuro'),0)::text AS futuro,
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE categoria = 'atrasado'),0)::text AS atrasado,
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE categoria = 'sem_data'),0)::text AS "semData",
                COALESCE((SELECT SUM(saldo) FROM pendentes),0)::text AS "totalPendente",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE vencimento >= hoje AND vencimento < hoje + 7),0)::text AS "proximos7",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE hoje - vencimento BETWEEN 1 AND 7),0)::text AS "atraso7",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE hoje - vencimento BETWEEN 8 AND 15),0)::text AS "atraso15",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE hoje - vencimento BETWEEN 16 AND 30),0)::text AS "atraso30",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE hoje - vencimento > 30),0)::text AS "atrasoMaior30",
                COALESCE((SELECT SUM(saldo) FROM pendentes WHERE vencimento >= limite),0)::text AS "aposPrevisao",
                COALESCE((SELECT SUM(GREATEST(p.valor_acordado - COALESCE(d.total,0),0)) FROM projetos p LEFT JOIN distribuicao d ON d.projeto_id = p.id
                    WHERE p.moeda = $1 AND p.status IN ('planejado','em_andamento','concluido') AND p.arquivada_em IS NULL AND p.valor_acordado IS NOT NULL),0)::text AS "naoDistribuido",
                COALESCE((SELECT SUM(GREATEST(COALESCE(d.total,0) - p.valor_acordado,0)) FROM projetos p LEFT JOIN distribuicao d ON d.projeto_id = p.id
                    WHERE p.moeda = $1 AND p.status <> 'cancelado' AND p.arquivada_em IS NULL AND p.valor_acordado IS NOT NULL),0)::text AS excedente,
                (SELECT COUNT(*)::int FROM pendentes) AS "quantidadePendentes",
                (SELECT COUNT(*)::int FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo) AS "quantidadeRecebimentos",
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('mes',to_char(mes,'YYYY-MM'),
                    'recebido',COALESCE((SELECT SUM(valor) FROM recebimentos WHERE recebido_em >= mes AND recebido_em < mes + interval '1 month'),0)::text,
                    'recebidoAvaliadoBRL',CASE WHEN $1='USD' THEN COALESCE((SELECT SUM(round(valor * COALESCE(taxa_efetiva,taxa_referencia),2)) FROM recebimentos WHERE recebido_em >= mes AND recebido_em < mes + interval '1 month'),0)::text ELSE NULL END,
                    'semReferencia',CASE WHEN $1='USD' THEN (SELECT COUNT(*)::int FROM recebimentos WHERE recebido_em >= mes AND recebido_em < mes + interval '1 month' AND taxa_efetiva IS NULL AND taxa_referencia IS NULL) ELSE 0 END,
                    'previsto',COALESCE((SELECT SUM(saldo) FROM pendentes WHERE categoria IN ('mes','futuro') AND vencimento >= mes AND vencimento < mes + interval '1 month'),0)::text) ORDER BY mes),'[]'::jsonb) FROM meses) AS meses,
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'projetoId',projeto_id,'projeto',projeto,'marco',marco,'cliente',cliente,
                    'vencimento',to_char(vencimento,'YYYY-MM-DD'),'saldo',saldo::text,'categoria',categoria,'arquivado',arquivado,
                    'cobrancaIniciada',cobranca_iniciada,'bloqueiaProgresso',bloqueia_progresso) ORDER BY vencimento NULLS LAST,id),'[]'::jsonb)
                    FROM (SELECT * FROM (SELECT pendentes.*, ROW_NUMBER() OVER (PARTITION BY categoria ORDER BY vencimento NULLS LAST,id) AS ordem FROM pendentes) por_categoria WHERE ordem <= 100) itens) AS pendencias,
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'projetoId',projeto_id,'projeto',projeto,'marco',marco,'cliente',cliente,
                    'valor',valor::text,'data',to_char(recebido_em,'YYYY-MM-DD')) ORDER BY recebido_em DESC,id DESC),'[]'::jsonb)
                    FROM (SELECT * FROM recebimentos WHERE recebido_em >= inicio AND recebido_em < proximo ORDER BY recebido_em DESC,id DESC LIMIT 100) itens) AS recebimentos
            FROM periodo
        `;

export const DETALHES_FINANCEIROS_SQL = `
            WITH periodo AS (
                SELECT hoje, (date_trunc('month', hoje::timestamp) + interval '1 month')::date AS proximo,
                    COALESCE($2::date, date_trunc('month', hoje::timestamp)::date) AS inicio
                FROM (SELECT (NOW() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje) d
            ), base AS (
                SELECT m.id, m.projeto_id, m.titulo AS marco, p.titulo AS projeto, c.nome AS cliente,
                    c.id AS cliente_id, p.moeda, m.status, p.status AS projeto_status, p.arquivada_em IS NOT NULL AS arquivado,
                    m.vencimento, m.valor, m.recebido, m.cobranca_iniciada, m.bloqueia_progresso, m.saldo_dispensado,
                    CASE WHEN m.saldo_dispensado OR (p.status = 'cancelado' AND NOT m.cobranca_iniciada
                        AND m.status NOT IN ('concluido','cancelado','aguardando_validacao')) THEN 0
                        ELSE COALESCE(m.saldo,0) END AS saldo
                FROM funilador_marcos_resumo m JOIN projetos p ON p.id = m.projeto_id JOIN clientes c ON c.id = p.cliente_id
                WHERE ($9 = 'todas' OR p.moeda = $9) AND ($3::uuid IS NULL OR c.id = $3) AND ($4::uuid IS NULL OR p.id = $4)
            ), marcos AS (
                SELECT b.*, CASE WHEN vencimento IS NULL THEN 'sem_data' WHEN vencimento < hoje THEN 'atrasado'
                    WHEN vencimento < proximo THEN 'mes' ELSE 'futuro' END AS categoria
                FROM base b CROSS JOIN periodo
            ), registros AS (
                SELECT m.id, m.id AS marco_id, m.projeto_id, m.cliente_id, m.marco, m.projeto, m.cliente,
                    m.vencimento AS data, m.saldo AS valor, m.moeda, m.categoria, m.arquivado, m.cobranca_iniciada,
                    m.bloqueia_progresso, m.status, m.projeto_status, m.saldo_dispensado, NULL::timestamptz AS anulado_em,
                    m.valor AS valor_marco, m.recebido, NULL::numeric AS taxa_efetiva, NULL::numeric AS taxa_referencia, NULL::date AS data_referencia, NULL::boolean AS referencia_contingencia, NULL::date AS data_conversao_efetiva, NULL::text AS fonte_efetiva, NULL::timestamptz AS efetiva_revisada_em
                FROM marcos m CROSS JOIN periodo WHERE $1 <> 'recebidos'
                    AND ($6::date IS NULL OR m.vencimento >= $6::date)
                    AND ($7::date IS NULL OR m.vencimento <= $7::date)
                    AND (
                    ($1 = 'cancelados' AND (m.status = 'cancelado' OR m.projeto_status = 'cancelado')) OR
                    (m.saldo > 0 AND ($1 = 'todos' OR $1 = m.categoria OR
                        ($1 = 'agenda' AND m.vencimento >= hoje AND ($6::date IS NOT NULL OR $7::date IS NOT NULL OR m.vencimento < hoje + 30)) OR
                        ($1 = 'cobrados' AND m.cobranca_iniciada) OR ($1 = 'nao_cobrados' AND NOT m.cobranca_iniciada))))
                UNION ALL
                SELECT pg.id, m.id, m.projeto_id, m.cliente_id, m.marco, m.projeto, m.cliente,
                    pg.recebido_em, pg.valor, pg.moeda, 'recebidos', m.arquivado, m.cobranca_iniciada,
                    m.bloqueia_progresso, m.status, m.projeto_status, m.saldo_dispensado, pg.anulado_em, m.valor, m.recebido, pg.taxa_efetiva_vigente, pg.taxa_referencia, pg.data_referencia, pg.referencia_contingencia, pg.data_conversao_efetiva, pg.fonte_efetiva, pg.efetiva_revisada_em
                FROM public.funilador_pagamentos_cambio pg JOIN marcos m ON m.id = pg.marco_id CROSS JOIN periodo
                WHERE ($9 = 'todas' OR pg.moeda = $9) AND pg.moeda = m.moeda AND $1 = 'recebidos' AND (
                    ($6::date IS NULL AND $7::date IS NULL AND pg.recebido_em >= inicio AND pg.recebido_em < inicio + interval '1 month') OR
                    (($6::date IS NOT NULL OR $7::date IS NOT NULL) AND
                     ($6::date IS NULL OR pg.recebido_em >= $6::date) AND ($7::date IS NULL OR pg.recebido_em <= $7::date)))
            ), grupos AS (
                SELECT 'cliente' AS tipo, cliente_id AS id, cliente AS nome, SUM(valor) AS total
                FROM registros WHERE moeda = $9 AND anulado_em IS NULL AND valor > 0 GROUP BY cliente_id, cliente
                UNION ALL
                SELECT 'projeto', projeto_id, projeto || ' · ' || cliente, SUM(valor)
                FROM registros WHERE moeda = $9 AND anulado_em IS NULL AND valor > 0 GROUP BY projeto_id, projeto, cliente
            ), grupos_ordenados AS (
                SELECT *, ROW_NUMBER() OVER (PARTITION BY tipo ORDER BY total DESC, id) AS ordem FROM grupos
            ), grupos_resumo AS (
                SELECT tipo, id::text AS id, nome, total, ordem FROM grupos_ordenados WHERE ordem <= 8
                UNION ALL
                SELECT tipo, 'outros', 'Outros', SUM(total), 9 FROM grupos_ordenados WHERE ordem > 8 GROUP BY tipo
            ), itens AS (
                SELECT * FROM registros ORDER BY CASE WHEN $1 = 'recebidos' THEN data END DESC NULLS LAST,
                    CASE WHEN $1 <> 'recebidos' THEN data END ASC NULLS LAST, id LIMIT $8 OFFSET $5
            )
            SELECT $9::text AS moeda, (SELECT COUNT(*)::int FROM registros) AS quantidade,
                CASE WHEN $9 = 'todas' THEN NULL ELSE COALESCE((SELECT SUM(valor) FROM registros WHERE moeda = $9 AND anulado_em IS NULL),0)::text END AS total,
                COALESCE((SELECT SUM(valor) FROM registros WHERE moeda = 'BRL' AND anulado_em IS NULL),0)::text AS "totalBRL",
                COALESCE((SELECT SUM(valor) FROM registros WHERE moeda = 'USD' AND anulado_em IS NULL),0)::text AS "totalUSD",
                CASE WHEN $1='recebidos' THEN COALESCE((SELECT SUM(CASE WHEN moeda='BRL' THEN valor WHEN taxa_efetiva IS NOT NULL THEN round(valor*taxa_efetiva,2) ELSE 0 END) FROM registros WHERE anulado_em IS NULL),0)::text END AS "totalHistoricoBRL",
                CASE WHEN $1='recebidos' THEN COALESCE((SELECT SUM(round(valor*taxa_referencia,2)) FROM registros WHERE moeda='USD' AND anulado_em IS NULL AND taxa_efetiva IS NULL AND taxa_referencia IS NOT NULL),0)::text END AS "totalEstimadoSemEfetivaBRL",
                CASE WHEN $1='recebidos' THEN COALESCE((SELECT SUM(CASE WHEN moeda='BRL' THEN valor WHEN COALESCE(taxa_efetiva,taxa_referencia) IS NOT NULL THEN round(valor*COALESCE(taxa_efetiva,taxa_referencia),2) ELSE 0 END) FROM registros WHERE anulado_em IS NULL),0)::text END AS "totalComEstimativasBRL",
                (SELECT COUNT(*)::int FROM registros WHERE $1='recebidos' AND moeda='USD' AND anulado_em IS NULL AND referencia_contingencia IS TRUE) AS "referenciasContingencia",
                (SELECT COUNT(*)::int FROM registros WHERE $1='recebidos' AND moeda='USD' AND anulado_em IS NULL AND taxa_efetiva IS NULL) AS "semEfetiva",
                (SELECT COUNT(*)::int FROM registros WHERE $1='recebidos' AND moeda='USD' AND anulado_em IS NULL AND taxa_efetiva IS NULL AND taxa_referencia IS NULL) AS "semReferencia",
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'nome',nome,'valor',total::text) ORDER BY ordem),'[]'::jsonb) FROM grupos_resumo WHERE tipo = 'cliente') AS "porCliente",
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'nome',nome,'valor',total::text) ORDER BY ordem),'[]'::jsonb) FROM grupos_resumo WHERE tipo = 'projeto') AS "porProjeto",
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'marcoId',marco_id,'projetoId',projeto_id,'clienteId',cliente_id,
                    'marco',marco,'projeto',projeto,'cliente',cliente,'data',to_char(data,'YYYY-MM-DD'),'valor',valor::text,'moeda',moeda,
                    'categoria',categoria,'arquivado',arquivado,'cobrancaIniciada',cobranca_iniciada,'bloqueiaProgresso',bloqueia_progresso,
                    'status',status,'projetoStatus',projeto_status,'saldoDispensado',saldo_dispensado,'anuladoEm',anulado_em,
                    'valorMarco',valor_marco::text,'recebido',recebido::text,'taxaEfetiva',taxa_efetiva::text,
                    'equivalenteBRL',CASE WHEN moeda='USD' AND taxa_efetiva IS NOT NULL THEN round(valor*taxa_efetiva,2)::text ELSE NULL END,
                    'dataConversaoEfetiva',to_char(data_conversao_efetiva,'YYYY-MM-DD'),'fonteEfetiva',fonte_efetiva,'efetivaRevisadaEm',efetiva_revisada_em,
                    'taxaReferencia',taxa_referencia::text,'dataReferencia',to_char(data_referencia,'YYYY-MM-DD'),'referenciaContingencia',referencia_contingencia,'equivalenteReferenciaBRL',CASE WHEN moeda='USD' AND taxa_referencia IS NOT NULL THEN round(valor*taxa_referencia,2)::text END,
                    'referenciaProjeto', CASE WHEN moeda='USD' AND categoria<>'recebidos' THEN (SELECT jsonb_build_object('taxa',r.taxa::text,'data',to_char(r.data_cotacao,'YYYY-MM-DD'),'fonte',r.fonte,'contingencia',r.contingencia) FROM projetos_cambio_referencias r WHERE r.projeto_id=itens.projeto_id ORDER BY r.registrado_em DESC,r.id DESC LIMIT 1) ELSE NULL END,
                    'ultimoLembrete',(SELECT MAX(n.criada_em) FROM notificacoes n WHERE n.marco_id = itens.marco_id AND n.titulo = 'Lembrete de pagamento' AND n.publico = 'cliente')) ORDER BY CASE WHEN $1 = 'recebidos' THEN data END DESC NULLS LAST,
                    CASE WHEN $1 <> 'recebidos' THEN data END ASC NULLS LAST,id),'[]'::jsonb) FROM itens) AS itens,
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('value',id,'label',nome) ORDER BY nome,id),'[]'::jsonb) FROM clientes) AS clientes,
                (SELECT COALESCE(jsonb_agg(jsonb_build_object('value',p.id,'label',p.titulo || ' · ' || c.nome,'clienteId',c.id) ORDER BY p.titulo,p.id),'[]'::jsonb)
                    FROM projetos p JOIN clientes c ON c.id = p.cliente_id WHERE ($9 = 'todas' OR p.moeda = $9)) AS projetos,
                (SELECT to_char(inicio,'YYYY-MM') FROM periodo) AS mes
        `;

export const PENDENCIAS_CLIENTE_SQL = `
            WITH periodo AS (SELECT (NOW() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje),
            proprios AS (SELECT id, titulo, status FROM projetos WHERE cliente_id = $1 AND arquivada_em IS NULL),
            pendencias AS (
                SELECT CASE WHEN m.vencimento < hoje THEN 'pagamento_atrasado' ELSE 'pagamento_pendente' END AS categoria,
                    m.titulo AS titulo, p.titulo AS subtitulo, p.id AS projeto_id, m.id AS marco_id, NULL::uuid AS conversa_id,
                    m.vencimento AS data, m.saldo::text AS valor,
                    CASE WHEN m.bloqueia_progresso AND p.status <> 'cancelado' AND m.status <> 'cancelado' THEN 'Aguardando pagamento para prosseguir'
                        WHEN m.vencimento < hoje THEN 'Pagamento vencido' ELSE 'Pagamento necessário' END AS detalhe
                FROM funilador_marcos_resumo m JOIN proprios p ON p.id = m.projeto_id CROSS JOIN periodo
                WHERE m.saldo > 0 AND NOT (p.status = 'cancelado' AND NOT m.cobranca_iniciada
                    AND m.status NOT IN ('concluido','cancelado','aguardando_validacao'))
                    AND (m.cobranca_iniciada OR m.bloqueia_progresso OR m.vencimento <= hoje)
                UNION ALL
                SELECT 'validacao_pendente', m.titulo, p.titulo, p.id, m.id, NULL,
                    (m.atualizada_em AT TIME ZONE 'America/Sao_Paulo')::date, NULL, 'Entrega aguardando sua validação'
                FROM projetos_marcos m JOIN proprios p ON p.id = m.projeto_id
                WHERE m.status = 'aguardando_validacao' AND p.status <> 'cancelado'
                UNION ALL
                SELECT 'proposta_pendente', n.titulo, p.titulo, p.id, NULL, cv.id,
                    (n.criada_em AT TIME ZONE 'America/Sao_Paulo')::date, NULL, 'Proposta aguardando sua resposta'
                FROM projetos_propostas n JOIN conversas cv ON cv.id = n.conversa_id JOIN proprios p ON p.id = cv.projeto_id
                WHERE n.status = 'pendente' AND n.autor_tipo = 'admin' AND cv.cliente_id = $1
                    AND cv.arquivada_em IS NULL AND p.status IN ('planejado','em_andamento')
            ), ordenadas AS (
                SELECT q.*, COUNT(*) OVER (PARTITION BY categoria)::int AS total,
                    SUM(valor::numeric) FILTER (WHERE moeda = 'BRL') OVER (PARTITION BY categoria)::text AS total_brl,
                    SUM(valor::numeric) FILTER (WHERE moeda = 'USD') OVER (PARTITION BY categoria)::text AS total_usd,
                    ROW_NUMBER() OVER (PARTITION BY categoria ORDER BY data NULLS LAST, titulo, projeto_id, marco_id, conversa_id) AS ordem
                FROM (SELECT pe.*, CASE WHEN pe.valor IS NOT NULL THEN p.moeda END AS moeda
                    FROM pendencias pe LEFT JOIN projetos p ON p.id = pe.projeto_id) q
            )
            SELECT categoria, titulo, subtitulo, projeto_id AS "projetoId", marco_id AS "marcoId", conversa_id AS "conversaId",
                to_char(data,'YYYY-MM-DD') AS data, valor, moeda, detalhe, total,
                CASE WHEN total_usd IS NULL THEN total_brl ELSE NULL END AS "totalValor",
                total_brl AS "totalBRL", total_usd AS "totalUSD"
            FROM ordenadas WHERE ordem <= 100 ORDER BY categoria, ordem
        `;
