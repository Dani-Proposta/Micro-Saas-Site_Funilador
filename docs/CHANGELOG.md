# Histórico de versões

## v0.2.0 — candidata à publicação (10/12/2026)

- Fase A: interface PT-BR/EN, idioma por conta e por convite.
- Fase B: BRL/USD, referências de projeto, pagamentos e avaliação cambial histórica, cache e revisões, CSV, solicitações e preferência monetária inicial.
- Central Financeira: visão geral, a receber, extrato, análise e relatórios. Distinção entre valores originais, estimados e taxas efetivas informadas.
- Experiência: três estilos, adequação mobile, transições, NumberFlow e persistência local da visão financeira por conta/navegador.
- B07: revisão de segurança, integridade, lint, build e dependências. Validação local reportada pela desenvolvedora.
- C01: formatação PT-BR/en-US, fuso financeiro brasileiro, datas ISO e idioma da exportação. Validação local reportada pela desenvolvedora.
- Migrações 0008–0015: idioma, moedas, referências, contratos, recebimentos, modo de avaliação, solicitações e preferência inicial.

- Notificações push PT-BR/EN conforme preferência da conta destinatária; payloads antigos ou sem idioma mantêm fallback PT-BR.

### Limites conhecidos
- PTAX não prova conversão real; tarifas, rentabilidade, despesas, fiscal, PDF e XLSX não fazem parte desta entrega.
- CSV limitado a 10.000 registros por exportação; dividir períodos quando necessário.
- Limitador de acesso em memória por instância; manter a topologia de produção prevista e revisar antes de escalar.
- Produção, backup, permissões e ingress ainda sujeitos a validação operacional. Não há alegação de auditoria independente.
