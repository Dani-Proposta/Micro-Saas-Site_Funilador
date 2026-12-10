// Moeda vem exclusivamente do perfil. $6 é uma precondição de consistência do formulário, não um override.
export const SOLICITACAO_CLIENTE_SQL = `
            WITH criada AS (
                INSERT INTO solicitacoes (cliente_id, titulo, descricao, status, orcamento_esperado, prazo_esperado, moeda)
                SELECT c.id, $2::text, $3::text, 'pendente', $4::numeric, $5::date, c.moeda_preferencial
                FROM public.clientes c WHERE c.id=$1 AND c.moeda_preferencial_confirmada
                  AND ($6::text IS NULL OR c.moeda_preferencial=$6)
                RETURNING id, cliente_id, titulo, descricao, status, criada_em, orcamento_esperado, prazo_esperado, moeda
            ), notificada AS (
                INSERT INTO notificacoes (publico, cliente_id, tipo, referencia_id, titulo, resumo)
                SELECT 'admin', s.cliente_id, 'solicitacao', s.id, 'Nova solicitação',
                    left(c.nome || ' · ' || s.titulo, 180)
                FROM criada s JOIN clientes c ON c.id = s.cliente_id
            )
            SELECT id, titulo, descricao, status, criada_em AS "criadaEm",
                moeda, orcamento_esperado::text AS "orcamentoEsperado",
                to_char(prazo_esperado, 'YYYY-MM-DD') AS "prazoEsperado" FROM criada
        `;
