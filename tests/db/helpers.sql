-- Funções de apoio aos testes do banco.
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;

create function tests.ok(cond boolean, msg text)
returns void language plpgsql as $$
begin
  if cond is not true then
    raise exception 'FALHOU: %', msg;
  end if;
  raise notice 'ok - %', msg;
end;
$$;

-- Executa os comandos em ordem e exige que o último termine com o erro indicado (SQLSTATE).
create function tests.throws(cmds text[], expected text, msg text)
returns void language plpgsql as $$
declare
  c text;
begin
  begin
    foreach c in array cmds loop
      execute c;
    end loop;
  exception when others then
    if sqlstate = expected then
      raise notice 'ok - % (%)', msg, sqlstate;
      return;
    end if;
    raise exception 'FALHOU: % (esperava %, veio %: %)', msg, expected, sqlstate, sqlerrm;
  end;
  raise exception 'FALHOU: % (nenhum erro)', msg;
end;
$$;

create function tests.throws(cmd text, expected text, msg text)
returns void language sql as $$
  select tests.throws(array[cmd], expected, msg);
$$;

-- Quantas linhas um comando (insert/update/delete ... returning 1) afetou.
create function tests.affected(cmd text)
returns bigint language plpgsql as $$
declare
  n bigint;
begin
  execute format('with x as (%s) select count(*) from x', cmd) into n;
  return n;
end;
$$;

create function tests.as_anon()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
end;
$$;

-- aal1 = só senha; aal2 = senha + verificação em duas etapas (MFA).
create function tests.as_user(uid uuid, aal text default 'aal1')
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  execute 'set local role authenticated';
end;
$$;

create function tests.as_superuser()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'reset role';
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;
