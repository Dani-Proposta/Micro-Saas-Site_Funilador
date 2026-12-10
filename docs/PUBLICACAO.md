# Funilador — D01 / roteiro de publicação v0.2.0

Estado: preparação. Nenhuma mudança em produção foi executada nesta etapa.

## 1. Congelamento e identificação

A partir da raiz, revise `git status --short`, `git branch --show-current`, `git diff --stat`. Confirme que arquivos de segredo (.env, chaves, tokens, dumps e credenciais) não estão rastreados nem no staging. Preserve lockfiles efetivamente validados na B07. A documentação não os substitui.

Com Node 24, npm e dependências instaladas, valide de novo:

```powershell
cd api
npm ci
npx tsc --noEmit
npm audit --omit=dev
npm audit
npm test
cd ../web
npm ci
npm run lint
npm run build
npm audit --omit=dev
npm audit
node --experimental-strip-types --test test/*.test.mjs
cd ..
node scripts/collect-third-party-notices.mjs
```

`npm test` pressupõe o script local `api/test/security.test.mjs`; a pasta está ignorada no Git no snapshot recebido. Não interprete sua ausência como teste aprovado. Execute suítes autenticadas apenas em DEV. Revise avisos do coletor; ele atualiza os avisos npm e o arquivo distribuído pelo frontend. Refaça o build depois da coleta. Não use `npm audit fix --force` indiscriminadamente.

Revise os arquivos, adicione somente os pretendidos ao staging e faça o commit. Registre uma tag candidata que ainda não exista (sugestão v0.2.0-rc.2) e o hash de `git rev-parse HEAD`. Não substitua tags existentes. Não envie a branch a um serviço com deploy automático antes do plano D02.

## 2. Topologia prevista

O Dockerfile da raiz compila o frontend com Node 24 e executa a API com dependências de produção como usuário `node`. A API serve `web/dist` no mesmo domínio. O container usa porta 3000 por padrão, HTTP interno e HTTPS no ingress. O código exige `x-envoy-external-address` válido nas rotas `/api` em produção: o ingress Northflank deve sobrescrevê-lo e a API não pode ser exposta diretamente por uma rota que aceite esse cabeçalho do cliente. Não remover a proteção para contornar 403.

| Variável | Origem / regra |
| --- | --- |
| NODE_ENV | production (Dockerfile) |
| PORT | 3000 (Dockerfile; compatível com a porta do serviço) |
| DATABASE_URL | conexão da branch PROD com função operacional `funilador_runtime` |
| BETTER_AUTH_URL | origem pública HTTPS, sem caminho, parâmetros ou credenciais |
| BETTER_AUTH_SECRET | segredo exclusivo de produção, mínimo 32 caracteres; preservar o existente |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | se push já configurado, preservar chaves e configuração existentes |

Armazenar os valores no serviço de segredos do ambiente. Não copiar `.env` DEV para PROD. Não expor a URL de conexão, mesmo em capturas. Não trocar os segredos existentes sem planejamento.

## 3. Inventário do banco — antes de D02

Identificar no painel Neon: projeto, branch e endpoint exatos de PROD e DEV. Não inferir a branch pelo nome do banco ou pela saída de `current_database()`. Confirmar conexão administrativa separada da operacional. Executar `api/db/preflight_publicacao.sql` como administrador, uma vez em DEV e outra na branch PROD; é somente leitura, sem linhas de dados de clientes. Se o schema de controle não existir, pare e investigue.

A lista precisa ser contínua e coerente com o esquema existente. 0001 (baseline) e 0002 (permissões) não devem ser reaplicadas sobre banco existente. No repositório, 0002 não insere sua própria linha no ledger; qualquer lacuna deve ser reconciliada com evidências do ambiente, não preenchida por suposição.

Se PROD estiver em 0007, aplicar futuramente 0008–0015. Se estiver em 0008, começar em 0009; se já estiver mais à frente, aplicar apenas as seguintes após confirmar o estado. Não aplicar migrations agora na D01. C01 não tem migration própria.

## 4. D02 — janela de publicação (não executar antes da conferência)

1. Confirmar SHA do candidato, serviço Northflank, branch Neon PROD, porta e configurações. Guardar ID/SHA/imagem da versão anterior. Se possível, preparar imagem candidata sem publicar.
2. Bloquear tráfego de escrita (modo manutenção/serviço parado) e desabilitar deploy automático temporariamente. Fazer ponto de recuperação/backup do banco PROD e confirmar que é restaurável, com janela de recuperação suficiente. Não migrar se não houver retorno viável.
3. Com conexão administrativa, executar cada migration pendente em ordem, a partir dos arquivos versionados, uma por vez. Cada uma de 0008–0015 possui BEGIN/COMMIT e registro no ledger. Conferir sucesso e registro antes de continuar. Não executar baseline, nem copiar dados DEV. Se qualquer etapa falhar, parar; migrações anteriores podem já estar confirmadas.
4. Conferir as 15 versões e executar `api/db/pos_migracao_publicacao.sql` como administrador. Divergências monetárias ou permissões de escrita indevidas em históricos bloqueiam a publicação. Verificar o role operacional e que sua conexão não é owner nem possui privilégios administrativos por associação.
5. Publicar a imagem/commit candidato no Northflank, porta interna 3000, healthcheck `/healthz`. Confirmar HTTPS, configuração do ingress e logs. Manter janela controlada até smoke tests D03.

## 5. D03 — smoke tests

- `/healthz` retorna 200 e JSON status ok (processo vivo, não testa banco).
- `/api/health` pela origem pública retorna 200 e JSON status ok (também não testa banco; verifica caminho do ingress/API).
- Página de login e navegação por URL direta abrem, sem erros inesperados; API inexistente não recebe HTML.
- Login/logout e sessão de administrador e cliente autorizado de teste; leitura de conta e dashboard comprovam conexão real ao PostgreSQL. Cookies seguros, API privada não exposta sem sessão, cliente não acessa registros alheios. Testar sem usar credenciais reais de terceiros.
- Conferir idiomas, moeda, solicitações, referências e relatórios, mobile e os três estilos. Comparar registros existentes apenas por leitura. Testes de escrita abrangentes ficam em DEV ou branch isolada; não gerar recebimentos fictícios em produção real.
- Monitorar logs de 4xx/5xx, conexões e latência; confirmar push se estiver habilitado. Só então liberar tráfego e registrar versão publicada.

## 6. Reversão

Se falhar antes de migrar, manter versão anterior. Se falhar após migrar, manter manutenção; avaliar compatibilidade da imagem anterior com o schema novo antes de reverter somente código. Não presumir compatibilidade nem aplicar SQL reverso improvisado. Se precisar restaurar banco, recuperar o ponto pré-migração em branch isolada, verificar dados, apontar a versão compatível para o endpoint restaurado e retomar após validação. Qualquer escrita feita depois do ponto de recuperação requer conciliação antes de restaurar; não perder registros silenciosamente. Guardar logs e documentar o incidente.

## 7. Evidências de liberação

Preencher internamente: commit/tag, ambiente/branch, ponto de recuperação, migrações antes/depois, resultado de privilégios, build e auditorias, imagem e deploy anteriores/novos, healthcheck, login e leitura de dados, data/hora e responsável. Não incluir segredos. Marcar v0.2.0 definitiva apenas depois de D03 aprovado.
