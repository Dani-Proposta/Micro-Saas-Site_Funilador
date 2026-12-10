-- D01: somente leitura. Confirmar branch e endpoint no painel antes de executar.
BEGIN READ ONLY;
SELECT current_database() AS banco, current_user AS papel, version() AS versao_postgresql;
SELECT versao, arquivo, registrada_em, metodo FROM funilador_meta.schema_migrations ORDER BY versao;
SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls
FROM pg_roles WHERE rolname = 'funilador_runtime';
SELECT r.rolname AS papel_associado
FROM pg_roles r WHERE r.rolname <> 'funilador_runtime'
AND pg_has_role('funilador_runtime', r.oid, 'MEMBER') ORDER BY r.rolname;
ROLLBACK;
