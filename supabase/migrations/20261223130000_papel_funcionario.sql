-- Etapa 8 · Papel "catalogo": funcionário que cuida do cadastro de produtos.
-- Fica sozinho nesta migration porque um valor novo de enum só pode ser usado depois
-- que a transação que o criou termina.
alter type public.app_role add value if not exists 'catalogo';
