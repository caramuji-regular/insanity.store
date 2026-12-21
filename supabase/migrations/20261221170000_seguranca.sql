-- Auditoria de segurança · endurecimento do banco.
--
-- 1. Permissões mínimas: o Supabase libera tudo (inclusive TRUNCATE, que ignora o RLS)
--    para anon e authenticated em cada tabela, sequência e função nova do schema public.
--    Aqui tiramos tudo e devolvemos só o necessário. Objetos futuros não nascem liberados:
--    cada migration precisa conceder o que usar.
-- 2. Painel admin exige login com verificação em duas etapas (MFA, nível aal2).
-- 3. Limites de tamanho e formato em todo campo de texto que vem de fora.
-- 4. URLs e caminhos validados contra javascript:, links externos e "../".

-- ── 1. Permissões mínimas ────────────────────────────────────────────

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

-- Leitura pública do catálogo (o RLS filtra o que cada um vê).
grant select on
  public.category_groups, public.categories, public.countries,
  public.products, public.product_images,
  public.settings, public.shipping_options
to anon, authenticated;

-- Escrita no catálogo: só admin passa pelo RLS.
grant insert, update, delete on
  public.category_groups, public.categories, public.countries,
  public.products, public.product_images, public.shipping_options
to authenticated;
grant update on public.settings to authenticated;

-- Perfil: o cliente altera só os próprios dados pessoais e consentimentos,
-- nunca id, datas de criação ou outros campos de controle.
grant select, delete on public.customers to authenticated;
grant update (full_name, phone, birth_date,
              privacy_policy_version, privacy_accepted_at,
              marketing_opt_in, marketing_opt_in_at)
  on public.customers to authenticated;

grant select, insert, update, delete on public.addresses to authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;

-- Pedidos: cliente só lê (RLS); escrita é do admin ou do servidor (service_role).
grant select, insert, update, delete on public.orders, public.order_items to authenticated;
grant select, insert on public.order_status_history to authenticated;

-- Funções chamadas pelo site ou usadas dentro das regras de acesso.
grant execute on function public.is_admin()                        to anon, authenticated;
grant execute on function public.alcohol_sales_enabled()           to anon, authenticated;
grant execute on function public.category_is_adult(text)           to anon, authenticated;
grant execute on function public.get_order_by_token(text, uuid)    to anon, authenticated;

-- O servidor (Edge Functions com service_role) continua com acesso total.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ── 2. Admin exige MFA ───────────────────────────────────────────────
-- Uma senha vazada não basta para abrir pedidos e dados de clientes:
-- o papel admin só vale numa sessão verificada em duas etapas (aal2).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and exists (
       select 1
       from public.user_roles
       where user_id = (select auth.uid())
         and role = 'admin'
     );
$$;

-- ── 3. Tamanho e formato dos campos ──────────────────────────────────

alter table public.customers
  add constraint customers_full_name_len check (char_length(full_name) <= 120),
  add constraint customers_phone_len     check (char_length(phone) <= 30),
  add constraint customers_policy_len    check (char_length(privacy_policy_version) <= 40);

alter table public.addresses
  add constraint addresses_label_len      check (char_length(label) <= 60),
  add constraint addresses_recipient_len  check (char_length(recipient_name) <= 120),
  add constraint addresses_street_len     check (char_length(street) <= 200),
  add constraint addresses_number_len     check (char_length(number) <= 20),
  add constraint addresses_complement_len check (char_length(complement) <= 120),
  add constraint addresses_district_len   check (char_length(district) <= 120),
  add constraint addresses_city_len       check (char_length(city) <= 120);

alter table public.orders
  add constraint orders_contact_name_len  check (char_length(contact_name) <= 120),
  add constraint orders_contact_email_len check (char_length(contact_email) <= 254),
  add constraint orders_contact_phone_len check (char_length(contact_phone) <= 30),
  add constraint orders_shipping_name_len check (char_length(shipping_name) <= 120),
  add constraint orders_ship_street_len   check (char_length(ship_street) <= 200),
  add constraint orders_ship_number_len   check (char_length(ship_number) <= 20),
  add constraint orders_ship_compl_len    check (char_length(ship_complement) <= 120),
  add constraint orders_ship_district_len check (char_length(ship_district) <= 120),
  add constraint orders_ship_city_len     check (char_length(ship_city) <= 120),
  add constraint orders_policy_len        check (char_length(privacy_policy_version) <= 40);

alter table public.order_items
  add constraint order_items_name_len check (char_length(product_name) <= 200);

alter table public.order_status_history
  add constraint order_status_history_note_len check (char_length(note) <= 1000);

alter table public.products
  add constraint products_brand_len       check (char_length(brand) <= 120),
  add constraint products_description_len check (char_length(description) <= 5000),
  add constraint products_size_label_len  check (char_length(size_label) <= 40),
  -- Cores da embalagem ilustrada vão para o CSS: só hexadecimal.
  add constraint products_pack_style_format check (
    pack_style is null or (
      coalesce(pack_style ->> 'bg', '#000000') ~ '^#[0-9A-Fa-f]{6}$'
      and coalesce(pack_style ->> 'fg', '#000000') ~ '^#[0-9A-Fa-f]{6}$'
      and char_length(coalesce(pack_style ->> 'label', '')) <= 30
    )
  );

-- Caminho relativo dentro do bucket: sem URL externa, sem "/" inicial, sem "..".
alter table public.product_images
  add constraint product_images_path_format check (
    storage_path ~ '^[A-Za-z0-9_-][A-Za-z0-9/_.-]*$'
    and storage_path !~ '\.\.'
    and char_length(storage_path) <= 300
  ),
  add constraint product_images_alt_len check (char_length(alt) <= 200);

-- Links exibidos no site: só https (bloqueia javascript: e afins).
alter table public.settings
  add constraint settings_instagram_url_format check (instagram_url = '' or instagram_url ~ '^https://[^[:space:]]+$'),
  add constraint settings_website_format       check (website ~ '^[A-Za-z0-9.-]*$'),
  add constraint settings_whatsapp_format      check (whatsapp ~ '^[0-9+() -]{0,25}$'),
  add constraint settings_contact_email_format check (contact_email = '' or contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  add constraint settings_instagram_handle_len check (char_length(instagram_handle) <= 60),
  add constraint settings_texts_len            check (char_length(stores_text) <= 200 and char_length(about) <= 2000);

-- O nome vem do formulário de cadastro: corta no limite em vez de quebrar o cadastro.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.customers (id, full_name)
  values (new.id, left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
