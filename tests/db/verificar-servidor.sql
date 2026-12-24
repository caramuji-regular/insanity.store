-- Verificação de segurança no projeto Supabase de verdade.
-- Cole no SQL Editor do painel e rode. Não grava nada: toda tentativa proibida que
-- passasse seria desfeita, e o resultado aparece na coluna "resultado" (OK / FALHOU).
-- Simula um visitante (anon) e um cliente logado sem verificação em duas etapas.

create temp table if not exists _sec(n int, teste text, esperado text, obtido text);
truncate _sec;

do $$
declare v text; c int;
begin
  ---------------- Visitante (anon) ----------------
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  select count(*) into c from public.products
  where is_adult or public.category_is_adult(category_id);
  v := c::text;
  execute 'reset role'; insert into _sec values (1, 'visitante não vê produtos +18 (venda de álcool desligada)', '0', v); execute 'set local role anon';

  begin select count(*) into c from public.orders; v := 'LEU ' || c; exception when others then v := sqlstate; end;
  execute 'reset role'; insert into _sec values (2, 'visitante não lê pedidos', '42501', v); execute 'set local role anon';

  begin select count(*) into c from public.customers; v := 'LEU ' || c; exception when others then v := sqlstate; end;
  execute 'reset role'; insert into _sec values (3, 'visitante não lê clientes', '42501', v); execute 'set local role anon';

  begin select count(*) into c from public.addresses; v := 'LEU ' || c; exception when others then v := sqlstate; end;
  execute 'reset role'; insert into _sec values (4, 'visitante não lê endereços', '42501', v); execute 'set local role anon';

  begin
    insert into public.orders (payment_method, contact_name, contact_email, contact_phone, shipping_name, is_pickup, subtotal, total)
    values ('pix', 'X', 'x@x.com', '1', 'Retirada', true, 1, 1);
    raise exception 'ESCAPOU';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'GRAVOU' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (5, 'visitante não cria pedido', '42501', v); execute 'set local role anon';

  begin
    update public.products set price = 0.01; get diagnostics c = row_count;
    if c > 0 then raise exception 'ESCAPOU'; end if; v := 'sem efeito';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'ALTEROU' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (6, 'visitante não altera preço', '42501', v); execute 'set local role anon';

  begin execute 'truncate public.products cascade'; raise exception 'ESCAPOU';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'APAGOU' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (7, 'visitante não apaga o catálogo (truncate)', '42501', v); execute 'set local role anon';

  begin perform nextval('public.order_number_seq'); v := 'USOU';
  exception when others then v := sqlstate; end;
  execute 'reset role'; insert into _sec values (8, 'visitante não mexe na numeração dos pedidos', '42501', v); execute 'set local role anon';

  begin perform public.refresh_units_sold(array[]::uuid[]); v := 'EXECUTOU';
  exception when others then v := sqlstate; end;
  execute 'reset role'; insert into _sec values (9, 'visitante não executa função interna', '42501', v); execute 'set local role anon';

  select coalesce(public.get_order_by_token('IS-1042', gen_random_uuid())::text, 'nada') into v;
  execute 'reset role'; insert into _sec values (10, 'link de pedido com token errado não mostra nada', 'nada', v); execute 'set local role anon';

  begin insert into storage.objects (bucket_id, name) values ('product-images', 'teste/x.jpg'); raise exception 'ESCAPOU';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'ENVIOU' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (11, 'visitante não envia foto', '42501', v);

  ---------------- Cliente logado sem MFA (authenticated, aal1) ----------------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);

  select count(*) into c from public.orders; v := c::text;
  execute 'reset role'; insert into _sec values (12, 'cliente não vê pedidos de outros', '0', v); execute 'set local role authenticated';

  begin
    update public.products set price = 0.01; get diagnostics c = row_count;
    if c > 0 then raise exception 'ESCAPOU'; end if; v := 'sem efeito';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'ALTEROU' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (13, 'cliente não altera preço', 'sem efeito', v); execute 'set local role authenticated';

  begin
    update public.settings set sells_alcohol = true; get diagnostics c = row_count;
    if c > 0 then raise exception 'ESCAPOU'; end if; v := 'sem efeito';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'ALTEROU' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (14, 'cliente não liga a venda de álcool', 'sem efeito', v); execute 'set local role authenticated';

  begin
    insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-000000000001', 'admin');
    raise exception 'ESCAPOU';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'VIROU ADMIN' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (15, 'cliente não se promove a admin', '42501', v); execute 'set local role authenticated';

  begin
    insert into public.orders (payment_method, contact_name, contact_email, contact_phone, shipping_name, is_pickup, subtotal, total)
    values ('pix', 'X', 'x@x.com', '1', 'Retirada', true, 1, 1);
    raise exception 'ESCAPOU';
  exception when others then v := case when sqlerrm = 'ESCAPOU' then 'GRAVOU' else sqlstate end; end;
  execute 'reset role'; insert into _sec values (16, 'cliente não grava pedido direto no banco', '42501', v); execute 'set local role authenticated';

  select public.is_admin()::text into v;
  execute 'reset role'; insert into _sec values (17, 'cliente comum não é admin', 'false', v); execute 'set local role authenticated';

  begin
    update public.customers set privacy_accepted_at = '2000-01-01' where id = '00000000-0000-4000-8000-000000000001';
    v := 'sem bloqueio';
  exception when others then v := sqlstate; end;
  execute 'reset role'; insert into _sec values (18, 'cliente não grava a data do aceite LGPD à mão', '42501', v);

  ---------------- Estrutura ----------------
  select count(*)::text into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname in ('is_admin', 'alcohol_sales_enabled', 'category_is_adult');
  insert into _sec values (19, 'funções privilegiadas fora do schema exposto pela API', '0', v);

  ---------------- Etapa 4 · pedidos ----------------
  insert into _sec values (20, 'visitante não chama create_order direto', 'false',
    has_function_privilege('anon', 'public.create_order(uuid,jsonb)', 'execute')::text);
  insert into _sec values (21, 'cliente não chama create_order direto', 'false',
    has_function_privilege('authenticated', 'public.create_order(uuid,jsonb)', 'execute')::text);
  insert into _sec values (22, 'ninguém de fora dispara a expiração', 'false',
    (has_function_privilege('anon', 'public.expire_orders()', 'execute')
     or has_function_privilege('authenticated', 'public.expire_orders()', 'execute'))::text);

  ---------------- Etapa 5 · pagamentos ----------------
  insert into _sec values (23, 'ninguém de fora aplica pagamento', 'false',
    (has_function_privilege('anon', 'public.apply_payment(text,jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.apply_payment(text,jsonb)', 'execute'))::text);
  insert into _sec values (24, 'visitante não lê pagamentos', 'false',
    has_table_privilege('anon', 'public.payments', 'select')::text);
  insert into _sec values (25, 'tabela de pagamentos com RLS ligado', 'true',
    (select relrowsecurity from pg_class where oid = 'public.payments'::regclass)::text);

  ---------------- Etapa 8 · painel ----------------
  insert into _sec values (26, 'API não altera valor nem status do pedido', 'false',
    (has_column_privilege('authenticated', 'public.orders', 'total', 'update')
     or has_column_privilege('authenticated', 'public.orders', 'status', 'update')
     or has_table_privilege('authenticated', 'public.orders', 'insert'))::text);
  insert into _sec values (27, 'API não grava itens nem histórico de pedidos', 'false',
    (has_table_privilege('authenticated', 'public.order_items', 'update')
     or has_table_privilege('authenticated', 'public.order_status_history', 'insert'))::text);
  insert into _sec values (28, 'papéis só mudam pelas funções do dono', 'false',
    has_table_privilege('authenticated', 'public.user_roles', 'insert')::text);
  insert into _sec values (29, 'visitante não chama funções do painel', 'false',
    (has_function_privilege('anon', 'public.admin_set_order_status(uuid,public.order_status,text,text,text,text)', 'execute')
     or has_function_privilege('anon', 'public.admin_set_role(text,text)', 'execute')
     or has_function_privilege('anon', 'public.admin_dashboard()', 'execute'))::text);
  insert into _sec values (30, 'comprovantes de entrega em local privado', 'false',
    (select public from storage.buckets where id = 'delivery-proofs')::text);
  insert into _sec values (31, 'registro de alterações com RLS ligado', 'true',
    (select relrowsecurity from pg_class where oid = 'public.audit_log'::regclass)::text);
  insert into _sec values (32, 'regras do funcionário e ordem dos status ativas', '3',
    (select count(*) from pg_trigger where tgname in ('products_guard_staff', 'categories_guard_staff', 'orders_status_flow') and not tgisinternal)::text);
end $$;

select n, teste, esperado, obtido,
       case when esperado = obtido then 'OK' else 'FALHOU' end as resultado
from _sec order by n;
