create table if not exists public.milan_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  xp integer not null default 0 check (xp >= 0),
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.milan_profiles add column if not exists avatar_url text;

create table if not exists public.milan_role_display_settings (
  id integer primary key check (id = 1),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.milan_role_display_settings enable row level security;

create or replace function public.milan_can_manage_roles()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.identities
    where user_id = (select auth.uid())
      and provider = 'discord'
      and identity_data ->> 'sub' in (
        '239502294708649986', '732965227787714610', '589553667309568020',
        '761478412211978240', '900579933556969473', '1545160734655254599'
      )
  );
$$;

revoke all on function public.milan_can_manage_roles() from public, anon;
grant execute on function public.milan_can_manage_roles() to authenticated;

drop policy if exists "Anyone can view role display settings" on public.milan_role_display_settings;
create policy "Anyone can view role display settings"
  on public.milan_role_display_settings for select to anon, authenticated using (true);
drop policy if exists "Whitelisted users can insert role display settings" on public.milan_role_display_settings;
create policy "Whitelisted users can insert role display settings"
  on public.milan_role_display_settings for insert to authenticated
  with check ((select public.milan_can_manage_roles()));
drop policy if exists "Whitelisted users can update role display settings" on public.milan_role_display_settings;
create policy "Whitelisted users can update role display settings"
  on public.milan_role_display_settings for update to authenticated
  using ((select public.milan_can_manage_roles()))
  with check ((select public.milan_can_manage_roles()));
revoke all on public.milan_role_display_settings from anon, authenticated;
grant select on public.milan_role_display_settings to anon, authenticated;
grant insert, update on public.milan_role_display_settings to authenticated;

create table if not exists public.milan_suggestions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  discord_id text not null,
  display_name text not null,
  avatar_url text not null,
  content text not null check (char_length(content) between 1 and 1500),
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'sent', 'failed', 'unknown')),
  discord_message_id text,
  created_at timestamptz not null default now()
);

alter table public.milan_suggestions add column if not exists received_dm_status text not null default 'not_requested'
  check (received_dm_status in ('not_requested', 'pending', 'sent', 'failed', 'unknown'));
alter table public.milan_suggestions add column if not exists working_dm_status text not null default 'not_requested'
  check (working_dm_status in ('not_requested', 'pending', 'sent', 'failed', 'unknown'));
alter table public.milan_suggestions add column if not exists discord_button_added boolean not null default false;

alter table public.milan_suggestions enable row level security;
drop policy if exists "Whitelisted users can view suggestions" on public.milan_suggestions;
create policy "Whitelisted users can view suggestions" on public.milan_suggestions
  for select to authenticated using ((select public.milan_can_manage_roles()));
revoke all on public.milan_suggestions from public, anon, authenticated;
grant select on public.milan_suggestions to authenticated;

create table if not exists public.milan_suggestion_dm_templates (
  kind text primary key check (kind in ('received', 'working')),
  format text not null check (format in ('text', 'embed')),
  title text not null default '' check (char_length(title) <= 256),
  body text not null check (char_length(body) between 1 and 1500 and length(trim(body)) > 0),
  color integer not null check (color between 0 and 16777215),
  footer text not null default '' check (char_length(footer) <= 512),
  updated_at timestamptz not null default now()
);
alter table public.milan_suggestion_dm_templates add column if not exists image_path text not null default ''
  check (image_path = '' or image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|gif|webp)$');
alter table public.milan_suggestion_dm_templates add column if not exists image_mode text not null default 'image'
  check (image_mode in ('image', 'thumbnail'));
insert into public.milan_suggestion_dm_templates (kind, format, title, body, color, footer)
values
  ('received', 'embed', 'وصلنا اقتراحك', 'شكرًا لك! وصلنا اقتراحك وسنراجعه.', 7754710, ''),
  ('working', 'embed', 'جاري العمل على اقتراحك', 'شكرًا لك! بدأنا العمل على اقتراحك.', 7754710, '')
on conflict (kind) do nothing;
alter table public.milan_suggestion_dm_templates enable row level security;
drop policy if exists "Whitelisted users can view DM templates" on public.milan_suggestion_dm_templates;
create policy "Whitelisted users can view DM templates" on public.milan_suggestion_dm_templates
  for select to authenticated using ((select public.milan_can_manage_roles()));
drop policy if exists "Whitelisted users can update DM templates" on public.milan_suggestion_dm_templates;
create policy "Whitelisted users can update DM templates" on public.milan_suggestion_dm_templates
  for update to authenticated using ((select public.milan_can_manage_roles()))
  with check ((select public.milan_can_manage_roles()));
revoke all on public.milan_suggestion_dm_templates from public, anon, authenticated;
grant select, update on public.milan_suggestion_dm_templates to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('milan-suggestion-images', 'milan-suggestion-images', true, 4194304,
  array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "Whitelisted users can upload suggestion images" on storage.objects;
create policy "Whitelisted users can upload suggestion images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'milan-suggestion-images'
    and (select public.milan_can_manage_roles())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|gif|webp)$'
  );

create table if not exists public.milan_drawer_content (
  id integer primary key check (id = 1),
  important jsonb not null default '[]'::jsonb,
  notes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.milan_drawer_content enable row level security;

drop policy if exists "Authenticated users can view drawer content" on public.milan_drawer_content;
create policy "Authenticated users can view drawer content"
  on public.milan_drawer_content for select to anon, authenticated using (true);

drop policy if exists "Milan owner can change drawer content" on public.milan_drawer_content;
create policy "Milan owner can change drawer content"
  on public.milan_drawer_content for all to authenticated
  using (
    coalesce(
      auth.jwt() -> 'user_metadata' ->> 'provider_id',
      auth.jwt() -> 'app_metadata' ->> 'provider_id',
      auth.jwt() ->> 'sub'
    ) = '239502294708649986'
  )
  with check (
    coalesce(
      auth.jwt() -> 'user_metadata' ->> 'provider_id',
      auth.jwt() -> 'app_metadata' ->> 'provider_id',
      auth.jwt() ->> 'sub'
    ) = '239502294708649986'
  );

revoke all on public.milan_drawer_content from anon, authenticated;
grant select on public.milan_drawer_content to anon, authenticated;
grant insert, update on public.milan_drawer_content to authenticated;

create or replace function public.milan_can_manage_rules()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.identities
    where user_id = (select auth.uid()) and provider = 'discord'
      and identity_data ->> 'sub' = '239502294708649986'
  );
$$;
revoke all on function public.milan_can_manage_rules() from public, anon;
grant execute on function public.milan_can_manage_rules() to authenticated;

create table if not exists public.milan_shop_settings (
  id integer primary key check (id = 1),
  header_text text not null default '' check (char_length(header_text) <= 500),
  whatsapp_phone text not null default '' check (char_length(whatsapp_phone) <= 30),
  phone text not null default '' check (char_length(phone) <= 30),
  return_policy text not null default '' check (char_length(return_policy) <= 5000),
  about_us text not null default '' check (char_length(about_us) <= 5000),
  updated_at timestamptz not null default now()
);
insert into public.milan_shop_settings (id) values (1) on conflict (id) do nothing;
alter table public.milan_shop_settings enable row level security;
drop policy if exists "Anyone can view Milan shop settings" on public.milan_shop_settings;
create policy "Anyone can view Milan shop settings" on public.milan_shop_settings
  for select to anon, authenticated using (true);
drop policy if exists "Owner can manage Milan shop settings" on public.milan_shop_settings;
create policy "Owner can manage Milan shop settings" on public.milan_shop_settings
  for all to authenticated using ((select public.milan_can_manage_rules()))
  with check ((select public.milan_can_manage_rules()));
revoke all on public.milan_shop_settings from public, anon, authenticated;
grant select on public.milan_shop_settings to anon, authenticated;
grant insert, update on public.milan_shop_settings to authenticated;

create table if not exists public.milan_shop_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  price numeric(12, 2) not null check (price >= 0),
  image_path text not null check (image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|gif|webp)$'),
  quantity integer not null check (quantity >= 0),
  description text not null default '' check (char_length(description) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.milan_shop_products enable row level security;
drop policy if exists "Anyone can view Milan shop products" on public.milan_shop_products;
create policy "Anyone can view Milan shop products" on public.milan_shop_products
  for select to anon, authenticated using (true);
drop policy if exists "Owner can manage Milan shop products" on public.milan_shop_products;
create policy "Owner can manage Milan shop products" on public.milan_shop_products
  for all to authenticated using ((select public.milan_can_manage_rules()))
  with check ((select public.milan_can_manage_rules()));
revoke all on public.milan_shop_products from public, anon, authenticated;
grant select on public.milan_shop_products to anon, authenticated;
grant insert, update, delete on public.milan_shop_products to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('milan-shop-images', 'milan-shop-images', true, 4194304,
  array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Anyone can view Milan shop images" on storage.objects;
create policy "Anyone can view Milan shop images" on storage.objects
  for select to anon, authenticated using (bucket_id = 'milan-shop-images');
drop policy if exists "Owner can upload Milan shop images" on storage.objects;
create policy "Owner can upload Milan shop images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'milan-shop-images'
    and (select public.milan_can_manage_rules())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|gif|webp)$'
  );
drop policy if exists "Owner can delete Milan shop images" on storage.objects;
create policy "Owner can delete Milan shop images" on storage.objects
  for delete to authenticated using (
    bucket_id = 'milan-shop-images'
    and (select public.milan_can_manage_rules())
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create table if not exists public.milan_shop_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  discord_username text not null check (char_length(discord_username) between 1 and 100),
  phone text not null check (char_length(phone) between 1 and 30),
  notes text not null default '' check (char_length(notes) <= 2000),
  total numeric(12, 2) not null default 0 check (total >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'contacted', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists milan_shop_orders_created_at_idx on public.milan_shop_orders (created_at desc);
alter table public.milan_shop_orders drop constraint if exists milan_shop_orders_status_check;
update public.milan_shop_orders set status = 'processing' where status = 'contacted';
alter table public.milan_shop_orders add constraint milan_shop_orders_status_check
  check (status in ('pending', 'processing', 'completed', 'delivered', 'cancelled'));
alter table public.milan_shop_orders enable row level security;
drop policy if exists "Owner can view Milan shop orders" on public.milan_shop_orders;
create policy "Owner can view Milan shop orders" on public.milan_shop_orders
  for select to authenticated using ((select public.milan_can_manage_rules()));
revoke all on public.milan_shop_orders from public, anon, authenticated;
grant select on public.milan_shop_orders to authenticated;

create table if not exists public.milan_shop_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.milan_shop_orders(id) on delete cascade,
  product_id uuid references public.milan_shop_products(id) on delete set null,
  product_name text not null check (char_length(product_name) between 1 and 120),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0)
);
create index if not exists milan_shop_order_items_order_id_idx on public.milan_shop_order_items (order_id);
alter table public.milan_shop_order_items enable row level security;
drop policy if exists "Owner can view Milan shop order items" on public.milan_shop_order_items;
create policy "Owner can view Milan shop order items" on public.milan_shop_order_items
  for select to authenticated using (
    exists (
      select 1 from public.milan_shop_orders as shop_order
      where shop_order.id = order_id
        and (select public.milan_can_manage_rules())
    )
  );
revoke all on public.milan_shop_order_items from public, anon, authenticated;
grant select on public.milan_shop_order_items to authenticated;

create or replace function public.milan_create_shop_order(
  p_customer_name text,
  p_discord_username text,
  p_phone text,
  p_notes text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_metadata jsonb := '{}'::jsonb;
  v_identity jsonb := '{}'::jsonb;
  v_customer_name text := nullif(btrim(coalesce(p_customer_name, '')), '');
  v_discord_username text := nullif(btrim(coalesce(p_discord_username, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_notes text := coalesce(p_notes, '');
  v_order_id uuid;
  v_item record;
  v_product public.milan_shop_products%rowtype;
  v_total numeric(12, 2) := 0;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'INVALID_ORDER_ITEMS';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'INVALID_ORDER_ITEMS';
  end if;

  if v_user_id is not null then
    select user_record.raw_user_meta_data
      into v_metadata
      from auth.users as user_record
      where user_record.id = v_user_id;
    select identity_record.identity_data
      into v_identity
      from auth.identities as identity_record
      where identity_record.user_id = v_user_id
        and identity_record.provider = 'discord'
      limit 1;

    v_discord_username := coalesce(
      nullif(btrim(v_identity ->> 'username'), ''),
      nullif(btrim(v_metadata ->> 'username'), ''),
      nullif(btrim(v_metadata ->> 'user_name'), ''),
      nullif(btrim(v_metadata ->> 'preferred_username'), ''),
      nullif(btrim(v_identity ->> 'global_name'), ''),
      nullif(btrim(v_metadata ->> 'global_name'), ''),
      nullif(btrim(v_metadata ->> 'full_name'), ''),
      nullif(btrim(v_metadata ->> 'name'), ''),
      'حساب Discord'
    );
  end if;

  if v_customer_name is null or char_length(v_customer_name) > 120
    or v_discord_username is null or char_length(v_discord_username) > 100
    or v_phone is null or char_length(v_phone) > 30
    or char_length(v_notes) > 2000 then
    raise exception 'INVALID_CUSTOMER_DETAILS';
  end if;

  insert into public.milan_shop_orders (
    user_id, customer_name, discord_username, phone, notes
  )
  values (
    v_user_id, v_customer_name, v_discord_username, v_phone, v_notes
  )
  returning id into v_order_id;

  for v_item in
    select item.product_id, sum(item.quantity)::bigint as requested_quantity
      from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
      group by item.product_id
      order by item.product_id
  loop
    if v_item.product_id is null or v_item.requested_quantity is null
      or v_item.requested_quantity < 1 or v_item.requested_quantity > 2147483647 then
      raise exception 'INVALID_ORDER_ITEMS';
    end if;

    update public.milan_shop_products as product
      set quantity = product.quantity - v_item.requested_quantity::integer,
          updated_at = now()
      where product.id = v_item.product_id
        and product.quantity >= v_item.requested_quantity::integer
      returning product.* into v_product;
    if not found then
      raise exception 'PRODUCT_UNAVAILABLE';
    end if;

    insert into public.milan_shop_order_items (
      order_id, product_id, product_name, unit_price, quantity
    )
    values (
      v_order_id, v_product.id, v_product.name, v_product.price, v_item.requested_quantity::integer
    );
    v_total := v_total + (v_product.price * v_item.requested_quantity);
  end loop;

  update public.milan_shop_orders
    set total = v_total, updated_at = now()
    where id = v_order_id;

  return v_order_id;
end;
$$;
revoke all on function public.milan_create_shop_order(text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.milan_create_shop_order(text, text, text, text, jsonb) to anon, authenticated;

create or replace function public.milan_set_shop_order_status(p_order_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_status text;
  v_item record;
  v_product_id uuid;
begin
  if not coalesce(public.milan_can_manage_rules(), false) then
    raise exception 'NOT_AUTHORIZED';
  end if;
  if p_status is null or p_status not in ('pending', 'processing', 'completed', 'delivered') then
    raise exception 'INVALID_ORDER_STATUS';
  end if;

  select shop_order.status
    into v_current_status
    from public.milan_shop_orders as shop_order
    where shop_order.id = p_order_id
    for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;
  if v_current_status = p_status then
    return;
  end if;

  if v_current_status <> 'cancelled' and p_status = 'cancelled' then
    for v_item in
      select order_item.product_id, sum(order_item.quantity)::bigint as item_quantity
        from public.milan_shop_order_items as order_item
        where order_item.order_id = p_order_id
          and order_item.product_id is not null
        group by order_item.product_id
        order by order_item.product_id
    loop
      update public.milan_shop_products as product
        set quantity = product.quantity + v_item.item_quantity::integer,
            updated_at = now()
        where product.id = v_item.product_id;
    end loop;
  elsif v_current_status = 'cancelled' and p_status <> 'cancelled' then
    for v_item in
      select order_item.product_id, sum(order_item.quantity)::bigint as item_quantity
        from public.milan_shop_order_items as order_item
        where order_item.order_id = p_order_id
          and order_item.product_id is not null
        group by order_item.product_id
        order by order_item.product_id
    loop
      update public.milan_shop_products as product
        set quantity = product.quantity - v_item.item_quantity::integer,
            updated_at = now()
        where product.id = v_item.product_id
          and product.quantity >= v_item.item_quantity::integer
        returning product.id into v_product_id;
      if not found then
        raise exception 'PRODUCT_UNAVAILABLE';
      end if;
    end loop;
  end if;

  update public.milan_shop_orders
    set status = p_status, updated_at = now()
    where id = p_order_id;
end;
$$;
revoke all on function public.milan_set_shop_order_status(uuid, text) from public, anon, authenticated;
grant execute on function public.milan_set_shop_order_status(uuid, text) to authenticated;

create or replace function public.milan_delete_shop_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_status text;
  v_item record;
begin
  if not coalesce(public.milan_can_manage_rules(), false) then
    raise exception 'NOT_AUTHORIZED';
  end if;
  select status into v_status from public.milan_shop_orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_status <> 'cancelled' then
    for v_item in
      select product_id, sum(quantity)::bigint as item_quantity
      from public.milan_shop_order_items
      where order_id = p_order_id and product_id is not null
      group by product_id order by product_id
    loop
      update public.milan_shop_products
      set quantity = quantity + v_item.item_quantity::integer, updated_at = now()
      where id = v_item.product_id;
    end loop;
  end if;
  delete from public.milan_shop_orders where id = p_order_id;
end;
$$;
revoke all on function public.milan_delete_shop_order(uuid) from public, anon, authenticated;
grant execute on function public.milan_delete_shop_order(uuid) to authenticated;

create table if not exists public.milan_shop_dm_templates (
  kind text primary key check (kind in ('pending', 'processing', 'completed', 'delivered')),
  title text not null default '' check (char_length(title) <= 256),
  body text not null check (char_length(body) between 1 and 1500 and length(trim(body)) > 0),
  color integer not null check (color between 0 and 16777215),
  footer text not null default '' check (char_length(footer) <= 512),
  image_path text not null default '' check (image_path = '' or image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|gif|webp)$'),
  image_mode text not null default 'image' check (image_mode in ('image', 'thumbnail')),
  updated_at timestamptz not null default now()
);
insert into public.milan_shop_dm_templates (kind, title, body, color)
values
  ('pending', 'تم استلام طلبك', 'شكرًا لك! تم استلام طلبك.', 7754710),
  ('processing', 'جاري تنفيذ طلبك', 'بدأنا تنفيذ طلبك.', 7754710),
  ('completed', 'اكتمل طلبك', 'تم إكمال طلبك.', 7754710),
  ('delivered', 'تم تسليم طلبك', 'تم تسليم طلبك. شكرًا لك!', 7754710)
on conflict (kind) do nothing;
alter table public.milan_shop_dm_templates enable row level security;
drop policy if exists "Owner can view shop DM templates" on public.milan_shop_dm_templates;
create policy "Owner can view shop DM templates" on public.milan_shop_dm_templates
  for select to authenticated using ((select public.milan_can_manage_rules()));
drop policy if exists "Owner can update shop DM templates" on public.milan_shop_dm_templates;
create policy "Owner can update shop DM templates" on public.milan_shop_dm_templates
  for update to authenticated using ((select public.milan_can_manage_rules()))
  with check ((select public.milan_can_manage_rules()));
revoke all on public.milan_shop_dm_templates from public, anon, authenticated;
grant select, update on public.milan_shop_dm_templates to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('milan-shop-message-images', 'milan-shop-message-images', true, 4194304,
  array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Owner can upload shop message images" on storage.objects;
create policy "Owner can upload shop message images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'milan-shop-message-images'
    and (select public.milan_can_manage_rules())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|gif|webp)$'
  );

create table if not exists public.milan_shop_dm_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.milan_shop_orders(id) on delete cascade,
  discord_id text not null check (discord_id = '' or discord_id ~ '^[0-9]{1,25}$'),
  kind text not null references public.milan_shop_dm_templates(kind),
  delivery_status text not null default 'queued' check (delivery_status in ('queued', 'sending', 'sent', 'failed', 'unknown')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists milan_shop_dm_events_order_idx on public.milan_shop_dm_events (order_id, created_at desc);
alter table public.milan_shop_dm_events enable row level security;
drop policy if exists "Owner can view shop DM events" on public.milan_shop_dm_events;
create policy "Owner can view shop DM events" on public.milan_shop_dm_events
  for select to authenticated using ((select public.milan_can_manage_rules()));
revoke all on public.milan_shop_dm_events from public, anon, authenticated;
grant select on public.milan_shop_dm_events to authenticated;

create extension if not exists pg_net with schema extensions;
create or replace function public.milan_queue_shop_dm()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_discord_id text;
  v_event_id uuid;
  v_url text;
  v_secret text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  if new.status not in ('pending', 'processing', 'completed', 'delivered') then return new; end if;
  select identity_data ->> 'sub' into v_discord_id
    from auth.identities where user_id = new.user_id and provider = 'discord' limit 1;
  if v_discord_id is null or v_discord_id !~ '^[0-9]{1,25}$' then
    insert into public.milan_shop_dm_events (order_id, discord_id, kind, delivery_status)
      values (new.id, '', new.status, 'failed');
    return new;
  end if;
  insert into public.milan_shop_dm_events (order_id, discord_id, kind)
    values (new.id, v_discord_id, new.status) returning id into v_event_id;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'milan_shop_notifications_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'milan_shop_notifications_secret' limit 1;
  if v_url is not null and v_secret is not null then
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-milan-order-secret', v_secret),
      body := jsonb_build_object('id', v_event_id), timeout_milliseconds := 20000
    );
  end if;
  return new;
end;
$$;
revoke all on function public.milan_queue_shop_dm() from public, anon, authenticated;
drop trigger if exists milan_shop_order_dm_trigger on public.milan_shop_orders;
create trigger milan_shop_order_dm_trigger after insert or update of status on public.milan_shop_orders
  for each row execute function public.milan_queue_shop_dm();

create table if not exists public.milan_rules (
  id integer primary key check (id = 1),
  cards jsonb not null default '[]'::jsonb check (jsonb_typeof(cards) = 'array'),
  updated_at timestamptz not null default now()
);
insert into public.milan_rules (id, cards) values (1,
  '[{"title":"المربع الأول","rules":[]},{"title":"المربع الثاني","rules":[]},{"title":"المربع الثالث","rules":[]}]'::jsonb)
on conflict (id) do nothing;
alter table public.milan_rules enable row level security;
drop policy if exists "Anyone can view Milan rules" on public.milan_rules;
create policy "Anyone can view Milan rules" on public.milan_rules for select to anon, authenticated using (true);
drop policy if exists "Owner can update Milan rules" on public.milan_rules;
create policy "Owner can update Milan rules" on public.milan_rules for update to authenticated
  using ((select public.milan_can_manage_rules())) with check ((select public.milan_can_manage_rules()));
revoke all on public.milan_rules from public, anon, authenticated;
grant select on public.milan_rules to anon, authenticated;
grant update on public.milan_rules to authenticated;

create table if not exists public.milan_discord_channels (
  id integer primary key check (id = 1),
  channels jsonb not null default '[]'::jsonb check (jsonb_typeof(channels) = 'array'),
  updated_at timestamptz not null default now()
);
insert into public.milan_discord_channels (id) values (1) on conflict (id) do nothing;
alter table public.milan_discord_channels enable row level security;
drop policy if exists "Anyone can view Milan Discord channels" on public.milan_discord_channels;
create policy "Anyone can view Milan Discord channels" on public.milan_discord_channels
  for select to anon, authenticated using (true);
drop policy if exists "Owner can update Milan Discord channels" on public.milan_discord_channels;
create policy "Owner can update Milan Discord channels" on public.milan_discord_channels
  for update to authenticated using ((select public.milan_can_manage_rules()))
  with check ((select public.milan_can_manage_rules()));
revoke all on public.milan_discord_channels from public, anon, authenticated;
grant select on public.milan_discord_channels to anon, authenticated;
grant update on public.milan_discord_channels to authenticated;

create table if not exists public.milan_rooms (
  room_id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (room_code ~ '^[A-F0-9]{6}$'),
  game_id text not null check (game_id in ('mafia', 'outsider', 'codenames', 'guess')),
  host_id uuid not null references auth.users(id),
  max_players integer not null check (max_players between 2 and 15),
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  state jsonb not null default '{"public":{"phase":"lobby"},"private":{}}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.milan_rooms drop constraint if exists milan_rooms_max_players_check;
update public.milan_rooms set max_players = 2 where max_players < 2;
alter table public.milan_rooms
  add constraint milan_rooms_max_players_check check (max_players between 2 and 15);

create table if not exists public.milan_room_players (
  room_id uuid not null references public.milan_rooms(room_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.milan_profiles enable row level security;
alter table public.milan_rooms enable row level security;
alter table public.milan_room_players enable row level security;

drop policy if exists "Authenticated users can view profiles" on public.milan_profiles;
create policy "Authenticated users can view profiles"
  on public.milan_profiles for select to authenticated using (true);

revoke all on public.milan_profiles, public.milan_rooms, public.milan_room_players from anon, authenticated;
grant select on public.milan_profiles to authenticated;

create or replace function public.milan_create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_avatar text;
begin
  v_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'global_name', ''),
    nullif(new.raw_user_meta_data #>> '{custom_claims,global_name}', ''),
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(new.raw_user_meta_data ->> 'nickname', ''),
    nullif(new.raw_user_meta_data ->> 'user_name', ''),
    nullif(new.raw_user_meta_data ->> 'username', ''),
    'لاعب Milan'
  );
  v_avatar := coalesce(
    nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(new.raw_user_meta_data ->> 'picture', ''),
    nullif(new.raw_user_meta_data #>> '{custom_claims,avatar_url}', '')
  );
  insert into public.milan_profiles (user_id, display_name, avatar_url)
  values (new.id, left(v_name, 24), v_avatar)
  on conflict (user_id) do update
  set display_name = excluded.display_name,
      avatar_url = excluded.avatar_url;
  return new;
end;
$$;

drop trigger if exists milan_user_profile on auth.users;
create trigger milan_user_profile
  after insert on auth.users
  for each row execute function public.milan_create_profile();

drop trigger if exists milan_new_discord_signup_notification on auth.users;
drop function if exists public.milan_notify_new_discord_signup();

create extension if not exists pg_net with schema extensions;

create table if not exists public.milan_auth_notification_throttle (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_sent_at timestamptz not null
);
alter table public.milan_auth_notification_throttle enable row level security;
revoke all on public.milan_auth_notification_throttle from public, anon, authenticated;

create or replace function public.milan_notify_auth_event(p_event text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user auth.users%rowtype;
  v_identity_data jsonb;
  v_webhook text;
  v_discord_id text;
  v_username text;
  v_display_name text;
  v_avatar text;
  v_embed jsonb;
  v_throttled_user_id uuid;
begin
  if p_event is null or p_event not in ('login', 'logout') then
    raise exception 'Unsupported authentication event';
  end if;

  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  select u.* into v_user
  from auth.users as u
  where u.id = auth.uid();
  if not found then
    raise exception 'Authenticated user was not found';
  end if;
  if v_user.raw_app_meta_data ->> 'provider' is distinct from 'discord' then
    raise exception 'Discord authentication is required';
  end if;

  select i.identity_data into v_identity_data
  from auth.identities as i
  where i.user_id = v_user.id and i.provider = 'discord'
  limit 1;
  v_discord_id := coalesce(
    nullif(v_identity_data ->> 'sub', ''),
    nullif(v_identity_data ->> 'id', ''),
    nullif(v_user.raw_user_meta_data ->> 'provider_id', ''),
    nullif(v_user.raw_user_meta_data ->> 'sub', '')
  );
  if v_discord_id is null or v_discord_id !~ '^[0-9]{1,25}$' then
    raise exception 'Discord user ID is unavailable';
  end if;

  select decrypted_secret into v_webhook
  from vault.decrypted_secrets
  where name = 'milan_signup_discord_webhook_url'
  limit 1;
  if v_webhook is null then
    raise exception 'Vault secret milan_signup_discord_webhook_url is missing';
  end if;

  insert into public.milan_auth_notification_throttle as throttle (user_id, last_sent_at)
  values (v_user.id, now())
  on conflict (user_id) do update
  set last_sent_at = excluded.last_sent_at
  where throttle.last_sent_at < now() - interval '3 seconds'
  returning user_id into v_throttled_user_id;
  if v_throttled_user_id is null then
    raise exception 'Authentication notification rate limit exceeded';
  end if;

  v_username := coalesce(
    nullif(v_user.raw_user_meta_data ->> 'user_name', ''),
    nullif(v_user.raw_user_meta_data ->> 'username', ''),
    nullif(v_identity_data ->> 'username', ''),
    'غير متاح'
  );
  v_display_name := coalesce(
    nullif(v_user.raw_user_meta_data ->> 'global_name', ''),
    nullif(v_user.raw_user_meta_data #>> '{custom_claims,global_name}', ''),
    nullif(v_user.raw_user_meta_data ->> 'full_name', ''),
    nullif(v_user.raw_user_meta_data ->> 'name', ''),
    nullif(v_user.raw_user_meta_data ->> 'nickname', ''),
    v_username
  );
  v_avatar := coalesce(
    nullif(v_user.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(v_user.raw_user_meta_data ->> 'picture', ''),
    nullif(v_user.raw_user_meta_data #>> '{custom_claims,avatar_url}', ''),
    nullif(v_identity_data ->> 'avatar_url', '')
  );

  v_embed := jsonb_strip_nulls(jsonb_build_object(
    'title', case when p_event = 'login' then 'تسجيل دخول Discord' else 'تسجيل خروج Discord' end,
    'color', 5793266,
    'author', jsonb_strip_nulls(jsonb_build_object(
      'name', left(v_display_name, 256),
      'icon_url', v_avatar
    )),
    'thumbnail', case when v_avatar is null then null else jsonb_build_object('url', v_avatar) end,
    'fields', jsonb_build_array(
      jsonb_build_object('name', 'اسم المستخدم', 'value', left('`' || replace(v_username, '`', '') || '`', 256), 'inline', true),
      jsonb_build_object('name', 'الاسم', 'value', left(v_display_name, 256), 'inline', true),
      jsonb_build_object('name', 'Discord ID — انسخه', 'value', '```' || v_discord_id || '```', 'inline', false)
    ),
    'timestamp', now()
  ));

  perform net.http_post(
    url := v_webhook,
    body := jsonb_build_object(
      'embeds', jsonb_build_array(v_embed),
      'allowed_mentions', jsonb_build_object('parse', jsonb_build_array())
    ),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 5000
  );
end;
$$;

revoke all on function public.milan_notify_auth_event(text) from public, anon;
grant execute on function public.milan_notify_auth_event(text) to authenticated;
notify pgrst, 'reload schema';

insert into public.milan_profiles (user_id, display_name, avatar_url)
select id, left(coalesce(
  nullif(raw_user_meta_data ->> 'global_name', ''),
  nullif(raw_user_meta_data #>> '{custom_claims,global_name}', ''),
  nullif(raw_user_meta_data ->> 'full_name', ''),
  nullif(raw_user_meta_data ->> 'name', ''),
  nullif(raw_user_meta_data ->> 'nickname', ''),
  nullif(raw_user_meta_data ->> 'user_name', ''),
  nullif(raw_user_meta_data ->> 'username', ''),
  'لاعب Milan'
), 24),
coalesce(
  nullif(raw_user_meta_data ->> 'avatar_url', ''),
  nullif(raw_user_meta_data ->> 'picture', ''),
  nullif(raw_user_meta_data #>> '{custom_claims,avatar_url}', '')
)
from auth.users
on conflict (user_id) do update
set display_name = excluded.display_name,
    avatar_url = excluded.avatar_url;

update public.milan_room_players as room_player
set display_name = profile.display_name
from public.milan_profiles as profile
where profile.user_id = room_player.user_id;

create or replace function public.milan_normalize_answer(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when char_length(normalized.value) > 5 and left(normalized.value, 2) = 'ال'
      then substr(normalized.value, 3)
    else normalized.value
  end
  from (
    select regexp_replace(
      translate(lower(coalesce(p_text, '')), 'أإآٱىةؤئءًٌٍَُِّْٰـ‌‍', 'اااايهويء'),
      '[[:space:][:punct:][:cntrl:]،؛؟٫٬…]+',
      '',
      'g'
    ) as value
  ) as normalized;
$$;

create or replace function public.milan_edit_distance(p_left text, p_right text)
returns integer
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_left text := p_left;
  v_right text := p_right;
  v_left_length integer;
  v_right_length integer;
  v_previous integer[];
  v_current integer[];
  v_i integer;
  v_j integer;
  v_cost integer;
begin
  if char_length(v_left) > char_length(v_right) then
    v_left := p_right;
    v_right := p_left;
  end if;
  v_left_length := char_length(v_left);
  v_right_length := char_length(v_right);
  v_previous := array(select generate_series(0, v_right_length));

  for v_i in 1..v_left_length loop
    v_current := array_fill(0, array[v_right_length + 1]);
    v_current[1] := v_i;
    for v_j in 1..v_right_length loop
      v_cost := case when substr(v_left, v_i, 1) = substr(v_right, v_j, 1) then 0 else 1 end;
      v_current[v_j + 1] := least(
        v_current[v_j] + 1,
        v_previous[v_j + 1] + 1,
        v_previous[v_j] + v_cost
      );
    end loop;
    v_previous := v_current;
  end loop;
  return v_previous[v_right_length + 1];
end;
$$;

create or replace function public.milan_answer_matches(p_answer text, p_aliases jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_answer text := public.milan_normalize_answer(p_answer);
  v_alias text;
  v_length integer;
  v_distance integer;
begin
  if v_answer = '' or jsonb_typeof(p_aliases) <> 'array' then return false; end if;
  for v_alias in select value from jsonb_array_elements_text(p_aliases) as aliases(value) loop
    v_alias := public.milan_normalize_answer(v_alias);
    if v_alias = v_answer then return true; end if;
    v_length := greatest(char_length(v_answer), char_length(v_alias));
    if v_length >= 5 then
      v_distance := public.milan_edit_distance(v_answer, v_alias);
      if v_distance <= 1 or (v_length >= 10 and v_distance <= 2) then return true; end if;
    end if;
  end loop;
  return false;
end;
$$;

create or replace function public.milan_finish_room(p_room_id uuid, p_winner text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.milan_rooms%rowtype;
  v_player record;
  v_private jsonb;
  v_won boolean;
  v_roles jsonb;
begin
  select * into v_room from public.milan_rooms where room_id = p_room_id for update;
  if v_room.status = 'finished' then return; end if;

  if v_room.game_id = 'mafia' then
    select coalesce(jsonb_object_agg(member.key, member.value -> 'role'), '{}'::jsonb)
    into v_roles
    from jsonb_each(coalesce(v_room.state -> 'private', '{}'::jsonb)) as member
    where member.key not in ('_meta', '_night') and member.value ? 'role';
  end if;

  update public.milan_rooms
  set status = 'finished',
      state = jsonb_set(
        jsonb_set(
          jsonb_set(state, '{public,phase}', '"result"'::jsonb, true),
          '{public,winner}', to_jsonb(p_winner), true
        ),
        '{public,roles}', coalesce(v_roles, '{}'::jsonb), true
      ),
      updated_at = now()
  where room_id = p_room_id;

  for v_player in
    select user_id from public.milan_room_players where room_id = p_room_id
  loop
    v_private := v_room.state -> 'private' -> v_player.user_id::text;
    v_won := case v_room.game_id
      when 'mafia' then
        case when p_winner = 'mafia'
          then coalesce(v_private ->> 'role', '') = 'mafia'
          else coalesce(v_private ->> 'role', '') <> 'mafia'
        end
      when 'outsider' then
        case when p_winner = 'spy' then coalesce((v_private ->> 'spy')::boolean, false)
             else not coalesce((v_private ->> 'spy')::boolean, false) end
      when 'codenames' then coalesce(v_private ->> 'team', '') = p_winner
      when 'guess' then coalesce((v_room.state -> 'public' -> 'winners') ? v_player.user_id::text, false)
      else false
    end;
    update public.milan_profiles
    set xp = xp + case when v_won then 25 else 5 end
    where user_id = v_player.user_id;
  end loop;
end;
$$;

create or replace function public.milan_room_snapshot(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.milan_rooms%rowtype;
  v_public jsonb;
  v_me jsonb;
  v_cards jsonb;
  v_teammates jsonb;
  v_roles jsonb;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولاً'; end if;
  select r.* into v_room
  from public.milan_rooms r
  join public.milan_room_players p on p.room_id = r.room_id
  where r.room_code = upper(trim(p_code)) and p.user_id = auth.uid();
  if not found then raise exception 'الغرفة غير موجودة أو لست عضواً فيها'; end if;

  v_public := v_room.state -> 'public';
  v_me := coalesce(v_room.state -> 'private' -> auth.uid()::text, '{}'::jsonb);

  if v_room.game_id = 'outsider'
    and v_public ->> 'phase' = 'spy_guess'
    and v_public ->> 'guessingSpy' = auth.uid()::text then
    v_me := jsonb_set(
      v_me,
      '{wordOptions}',
      coalesce(v_room.state -> 'private' -> '_meta' -> 'wordOptions', '[]'::jsonb),
      true
    );
  end if;

  if v_room.game_id = 'mafia' and v_room.status = 'finished' then
    select coalesce(jsonb_object_agg(member.key, member.value -> 'role'), '{}'::jsonb)
    into v_roles
    from jsonb_each(coalesce(v_room.state -> 'private', '{}'::jsonb)) as member
    where member.value ? 'role';
    v_public := v_public || jsonb_build_object(
      'roles', v_roles,
      'mafiaLog', coalesce(v_room.state -> 'private' -> '_mafiaLog', '[]'::jsonb)
    );
  end if;

  if v_room.game_id = 'mafia' and v_me ->> 'role' = 'mafia' and v_room.status <> 'finished' then
    select coalesce(jsonb_agg(member.key), '[]'::jsonb)
    into v_teammates
    from jsonb_each(coalesce(v_room.state -> 'private', '{}'::jsonb)) as member
    where member.value ->> 'role' = 'mafia' and member.key <> auth.uid()::text;
    v_me := jsonb_set(v_me, '{teammates}', v_teammates, true);
  end if;

  if v_room.game_id = 'codenames' and v_room.status <> 'finished' and jsonb_typeof(v_public -> 'cards') = 'array' then
    select jsonb_agg(
      case
        when coalesce((v_me ->> 'spymaster')::boolean, false) or coalesce((card ->> 'revealed')::boolean, false)
          then card
        else card - 'color'
      end order by (item.ordinality)
    ) into v_cards
    from jsonb_array_elements(v_public -> 'cards') with ordinality as item(card, ordinality);
    v_public := jsonb_set(v_public, '{cards}', coalesce(v_cards, '[]'::jsonb), true);
  end if;

  return jsonb_build_object(
    'code', v_room.room_code,
    'game', v_room.game_id,
    'status', v_room.status,
    'hostId', v_room.host_id,
    'maxPlayers', v_room.max_players,
    'public', v_public,
    'me', v_me,
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.user_id,
        'name', p.display_name,
        'avatarUrl', profile.avatar_url,
        'isHost', p.user_id = v_room.host_id,
        'xp', coalesce(profile.xp, 0)
      ) order by p.joined_at), '[]'::jsonb)
      from public.milan_room_players p
      left join public.milan_profiles profile on profile.user_id = p.user_id
      where p.room_id = v_room.room_id
    )
  );
end;
$$;

create or replace function public.milan_resolve_outsider_vote(p_public jsonb, p_private jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_votes jsonb;
  v_target uuid;
  v_top_count integer;
  v_tie boolean;
  v_public jsonb := p_public;
  v_winner text;
begin
  select coalesce(jsonb_object_agg(vote.voter, vote.vote_target), '{}'::jsonb)
  into v_votes
  from jsonb_each_text(coalesce(p_public -> 'votes', '{}'::jsonb)) as vote(voter, vote_target)
  where not (coalesce(p_public -> 'kicked', '[]'::jsonb) ? vote.voter)
    and not (coalesce(p_public -> 'kicked', '[]'::jsonb) ? vote.vote_target);

  select vote_target::uuid, count(*)::integer
  into v_target, v_top_count
  from jsonb_each_text(v_votes) as vote(voter, vote_target)
  group by vote_target
  order by count(*) desc
  limit 1;

  select count(*) > 1 into v_tie
  from (
    select count(*) as votes
    from jsonb_each_text(v_votes)
    group by value
    having count(*) = v_top_count
  ) as tied_targets;

  if v_target is null or coalesce(v_tie, false) then
    v_public := jsonb_set(v_public, '{phase}', '"discussion"'::jsonb, true);
    v_public := jsonb_set(v_public, '{votes}', '{}'::jsonb, true);
    v_public := jsonb_set(v_public, '{round}', to_jsonb(coalesce((v_public ->> 'round')::integer, 1) + 1), true);
    v_public := v_public - 'phaseEndsAt' - 'guessingSpy';
  elsif exists (
    select 1 from jsonb_each(p_private) member
    where member.key = v_target::text and coalesce((member.value ->> 'spy')::boolean, false)
  ) then
    v_public := jsonb_set(v_public, '{phase}', '"spy_guess"'::jsonb, true);
    v_public := jsonb_set(v_public, '{guessingSpy}', to_jsonb(v_target::text), true);
    v_public := v_public - 'phaseEndsAt';
  else
    v_winner := 'spy';
    v_public := v_public - 'phaseEndsAt';
  end if;

  return jsonb_build_object('public', v_public, 'winner', v_winner);
end;
$$;

create or replace function public.milan_room_command(
  p_action text,
  p_code text default null,
  p_game text default null,
  p_max_players integer default null,
  p_display_name text default null,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.milan_rooms%rowtype;
  v_state jsonb;
  v_public jsonb;
  v_private jsonb;
  v_player record;
  v_id uuid;
  v_spymaster boolean;
  v_code text;
  v_name text;
  v_count integer;
  v_active integer;
  v_target uuid;
  v_votes jsonb;
  v_counts jsonb;
  v_top uuid;
  v_top_count integer;
  v_tie boolean;
  v_words text[];
  v_colors text[];
  v_questions jsonb;
  v_index integer;
  v_card jsonb;
  v_color text;
  v_correct integer;
  v_score integer;
  v_spy_count integer;
  v_spy_ids uuid[];
  v_choices text[];
  v_key text;
  v_secret jsonb;
  v_roles text[];
  v_role text;
  v_night jsonb;
  v_mafia_votes jsonb;
  v_mafia_log jsonb;
  v_log_entry jsonb;
  v_mafia_count integer;
  v_doctor_count integer;
  v_detective_count integer;
  v_active_count integer;
  v_protected boolean := false;
  v_outcome text;
  v_winner text;
  v_aliases jsonb;
  v_answer text;
  v_resolution jsonb;
  v_json_list jsonb;
  v_json_key text;
  v_series_number integer;
  v_series_limit integer;
  v_command_payload jsonb;
  v_target_text text;
begin
  if v_uid is null then raise exception 'سجّل الدخول عبر Discord أولاً'; end if;
  v_name := left(trim(coalesce(p_display_name, '')), 24);

  if p_action = 'create' then
    if p_game not in ('mafia', 'outsider', 'codenames', 'guess') then raise exception 'اللعبة غير مدعومة'; end if;
    if char_length(v_name) < 1 then raise exception 'اكتب اسمك في اللعبة'; end if;
    if p_max_players < 2 or p_max_players > 15 then raise exception 'عدد اللاعبين يجب أن يكون بين ٢ و١٥'; end if;
    if (p_game = 'mafia' and p_max_players < 2)
      or (p_game = 'outsider' and p_max_players < 3)
      or (p_game = 'codenames' and p_max_players < 4)
      or (p_game = 'guess' and p_max_players < 3) then
      raise exception 'سعة الغرفة أقل من الحد الأدنى لهذه اللعبة';
    end if;
    if not exists (select 1 from public.milan_profiles where user_id = v_uid) then
      raise exception 'الملف الشخصي غير جاهز، أعد تسجيل الدخول';
    end if;
    loop
      v_id := null;
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      insert into public.milan_rooms (room_code, game_id, host_id, max_players)
      values (v_code, p_game, v_uid, p_max_players)
      on conflict (room_code) do nothing
      returning room_id into v_id;
      exit when v_id is not null;
    end loop;
    insert into public.milan_room_players (room_id, user_id, display_name)
    values (v_id, v_uid, v_name);
    return public.milan_room_snapshot(v_code);
  end if;

  if p_action = 'join' then
    if char_length(v_name) < 1 then raise exception 'اكتب اسمك في اللعبة'; end if;
    select * into v_room from public.milan_rooms
    where room_code = upper(trim(p_code)) for update;
    if not found then raise exception 'الغرفة غير موجودة'; end if;
    if not exists (select 1 from public.milan_room_players where room_id = v_room.room_id and user_id = v_uid) then
      if v_room.status <> 'lobby' then raise exception 'الغرفة بدأت بالفعل ولا تقبل لاعبين جدد'; end if;
      select count(*) into v_count from public.milan_room_players where room_id = v_room.room_id;
      if v_count >= v_room.max_players then raise exception 'الغرفة ممتلئة'; end if;
      insert into public.milan_room_players (room_id, user_id, display_name)
      values (v_room.room_id, v_uid, v_name);
    end if;
    return public.milan_room_snapshot(v_room.room_code);
  end if;

  select r.* into v_room
  from public.milan_rooms r
  join public.milan_room_players p on p.room_id = r.room_id
  where r.room_code = upper(trim(p_code)) and p.user_id = v_uid
  for update of r;
  if not found then raise exception 'الغرفة غير موجودة أو لست عضواً فيها'; end if;
  v_state := v_room.state;
  v_public := v_state -> 'public';
  v_private := v_state -> 'private';
  v_secret := coalesce(v_private -> v_uid::text, '{}'::jsonb);

  if p_action = 'leave' then
    delete from public.milan_room_players where room_id = v_room.room_id and user_id = v_uid;
    if v_room.host_id = v_uid then
      select user_id into v_id from public.milan_room_players where room_id = v_room.room_id order by joined_at limit 1;
      if v_id is null then delete from public.milan_rooms where room_id = v_room.room_id;
      else update public.milan_rooms set host_id = v_id where room_id = v_room.room_id; end if;
    end if;
    return jsonb_build_object('left', true);
  end if;

  if p_action = 'next_round' then
    if v_uid <> v_room.host_id or v_room.status <> 'finished' then
      raise exception 'صاحب الغرفة فقط يبدأ الجولة الجديدة بعد انتهائها';
    end if;
    v_series_number := coalesce((v_public ->> 'matchNumber')::integer, 1);
    v_series_limit := coalesce((v_public ->> 'matchLimit')::integer, v_series_number);
    if v_series_number >= v_series_limit then raise exception 'اكتملت الجولات المحددة لهذه الغرفة'; end if;
    select count(*) into v_count from public.milan_room_players where room_id = v_room.room_id;
    if (v_room.game_id = 'mafia' and v_count < 2)
      or (v_room.game_id = 'outsider' and v_count < 3)
      or (v_room.game_id = 'codenames' and v_count < 4)
      or (v_room.game_id = 'guess' and v_count < 3) then
      raise exception 'عدد اللاعبين أقل من الحد الأدنى لهذه اللعبة';
    end if;
    v_command_payload := jsonb_build_object('seriesRounds', v_series_limit);
    if v_room.game_id = 'outsider' then
      v_command_payload := v_command_payload || jsonb_build_object('spyCount', coalesce(v_public -> 'spyCount', '1'::jsonb));
    elsif v_room.game_id = 'mafia' then
      v_command_payload := v_command_payload || jsonb_build_object(
        'mafiaCount', coalesce(v_public -> 'mafiaCount', '1'::jsonb),
        'doctorCount', coalesce(v_public -> 'doctorCount', '0'::jsonb),
        'detectiveCount', coalesce(v_public -> 'detectiveCount', '0'::jsonb)
      );
    end if;
    v_public := jsonb_build_object(
      'phase', 'lobby',
      'matchNumber', v_series_number + 1,
      'matchLimit', v_series_limit
    );
    update public.milan_rooms
    set status = 'lobby',
        state = jsonb_build_object('public', v_public, 'private', '{}'::jsonb),
        updated_at = now()
    where room_id = v_room.room_id;
    return public.milan_room_command(
      'start',
      v_room.room_code,
      v_room.game_id,
      null,
      p_display_name,
      v_command_payload
    );
  end if;

  if p_action = 'mafia_replay' then
    if v_uid <> v_room.host_id or v_room.game_id <> 'mafia' or v_room.status <> 'finished' then
      raise exception 'مضيف الغرفة فقط يستطيع إعادة مباراة المافيا';
    end if;
    select count(*) into v_count from public.milan_room_players where room_id = v_room.room_id;
    if v_count < 2 then raise exception 'تحتاج المافيا إلى لاعبين على الأقل'; end if;
    v_series_number := coalesce((v_public ->> 'matchNumber')::integer, 1) + 1;
    v_command_payload := jsonb_build_object(
      'seriesRounds', 1,
      'mafiaCount', coalesce(v_public -> 'mafiaCount', '1'::jsonb),
      'doctorCount', coalesce(v_public -> 'doctorCount', '0'::jsonb),
      'detectiveCount', coalesce(v_public -> 'detectiveCount', '0'::jsonb)
    );
    v_public := jsonb_build_object(
      'phase', 'lobby',
      'matchNumber', v_series_number,
      'matchLimit', v_series_number
    );
    update public.milan_rooms
    set status = 'lobby',
        state = jsonb_build_object('public', v_public, 'private', '{}'::jsonb),
        updated_at = now()
    where room_id = v_room.room_id;
    return public.milan_room_command(
      'start',
      v_room.room_code,
      v_room.game_id,
      null,
      p_display_name,
      v_command_payload
    );
  end if;

  if p_action = 'new_outsider_round' then
    if v_uid <> v_room.host_id or v_room.game_id <> 'outsider' or v_room.status <> 'finished' then
      raise exception 'مضيف الغرفة فقط يستطيع بدء جولة جديدة';
    end if;
    select count(*) into v_count from public.milan_room_players where room_id = v_room.room_id;
    if v_count < 3 then raise exception 'تحتاج اللعبة إلى ٣ لاعبين على الأقل'; end if;
    v_series_number := coalesce((v_public ->> 'outsiderRound')::integer, 1) + 1;
    v_series_limit := 1;
    v_command_payload := jsonb_build_object(
      'seriesRounds', v_series_limit,
      'spyCount', coalesce(v_public -> 'spyCount', '1'::jsonb),
      'outsiderRound', v_series_number
    );
    v_public := jsonb_build_object(
      'phase', 'lobby',
      'matchNumber', 1,
      'matchLimit', v_series_limit
    );
    update public.milan_rooms
    set status = 'lobby',
        state = jsonb_build_object('public', v_public, 'private', '{}'::jsonb),
        updated_at = now()
    where room_id = v_room.room_id;
    return public.milan_room_command(
      'start',
      v_room.room_code,
      v_room.game_id,
      null,
      p_display_name,
      v_command_payload
    );
  end if;

  if p_action = 'start' then
    if v_uid <> v_room.host_id then raise exception 'صاحب الغرفة فقط يبدأ الجولة'; end if;
    if v_room.status <> 'lobby' then raise exception 'الجولة بدأت بالفعل'; end if;
    select count(*) into v_count from public.milan_room_players where room_id = v_room.room_id;
    if (v_room.game_id = 'mafia' and v_count < 2)
      or (v_room.game_id = 'outsider' and v_count < 3)
      or (v_room.game_id = 'codenames' and v_count < 4)
      or (v_room.game_id = 'guess' and v_count < 3) then
      raise exception 'عدد اللاعبين أقل من الحد الأدنى لهذه اللعبة';
    end if;
    if coalesce(p_payload ->> 'seriesRounds', coalesce(v_public ->> 'matchLimit', '3')) !~ '^([1-9]|10)$' then
      raise exception 'عدد الجولات يجب أن يكون بين ١ و١٠';
    end if;
    v_series_number := coalesce((v_public ->> 'matchNumber')::integer, 1);
    v_series_limit := coalesce((v_public ->> 'matchLimit')::integer, (p_payload ->> 'seriesRounds')::integer, 3);
    if v_series_number > v_series_limit then raise exception 'تجاوزت عدد الجولات المحدد'; end if;
    if v_room.game_id = 'outsider' then
      if coalesce(p_payload ->> 'spyCount', '1') !~ '^[1-4]$' then raise exception 'عدد اللاعبين خارج السالفة غير صالح'; end if;
      v_spy_count := coalesce((p_payload ->> 'spyCount')::integer, 1);
      if v_spy_count > greatest(1, v_count / 3) then raise exception 'عدد اللاعبين خارج السالفة كبير على عدد المشاركين'; end if;
    elsif v_room.game_id = 'mafia' then
      if coalesce(p_payload ->> 'mafiaCount', greatest(1, v_count / 4)::text) !~ '^[1-9][0-9]*$'
        or coalesce(p_payload ->> 'doctorCount', case when v_count >= 5 then '1' else '0' end) !~ '^(0|[1-9][0-9]*)$'
        or coalesce(p_payload ->> 'detectiveCount', case when v_count >= 5 then '1' else '0' end) !~ '^(0|[1-9][0-9]*)$' then
        raise exception 'توزيع الأدوار غير صالح';
      end if;
      v_mafia_count := coalesce((p_payload ->> 'mafiaCount')::integer, greatest(1, v_count / 4));
      v_doctor_count := coalesce((p_payload ->> 'doctorCount')::integer, case when v_count >= 5 then 1 else 0 end);
      v_detective_count := coalesce((p_payload ->> 'detectiveCount')::integer, case when v_count >= 5 then 1 else 0 end);
      if v_mafia_count + v_doctor_count + v_detective_count >= v_count then
        raise exception 'لازم يبقى مواطن واحد على الأقل';
      end if;
    end if;
    v_public := jsonb_build_object(
      'phase', case when v_room.game_id = 'mafia' then 'reveal' when v_room.game_id = 'outsider' then 'dealing' when v_room.game_id = 'codenames' then 'clue' else 'question' end,
      'round', 1,
      'matchNumber', v_series_number,
      'matchLimit', v_series_limit
    );
    if v_room.game_id = 'outsider' then
      v_public := v_public || jsonb_build_object(
        'outsiderRound',
        coalesce((p_payload ->> 'outsiderRound')::integer, v_series_number)
      );
    end if;
    v_private := '{}'::jsonb;

    if v_room.game_id = 'mafia' then
      v_private := jsonb_build_object('_mafiaLog', '[]'::jsonb);
      v_roles := array_fill('mafia'::text, array[v_mafia_count]);
      if v_doctor_count > 0 then v_roles := v_roles || array_fill('doctor'::text, array[v_doctor_count]); end if;
      if v_detective_count > 0 then v_roles := v_roles || array_fill('detective'::text, array[v_detective_count]); end if;
      v_roles := v_roles || array_fill('town'::text, array[v_count - cardinality(v_roles)]);
      select array_agg(role order by random()) into v_roles
      from unnest(v_roles) as roles(role);
      v_index := 0;
      for v_player in select user_id from public.milan_room_players where room_id = v_room.room_id order by random() loop
        v_index := v_index + 1;
        v_private := jsonb_set(
          v_private,
          array[v_player.user_id::text],
          jsonb_build_object('role', v_roles[v_index], 'ready', false),
          true
        );
      end loop;
      v_public := v_public || jsonb_build_object(
        'phase', 'reveal',
        'eliminated', '[]'::jsonb,
        'votes', '{}'::jsonb,
        'readyCount', 0,
        'mafiaCount', v_mafia_count,
        'doctorCount', v_doctor_count,
        'detectiveCount', v_detective_count,
        'phaseEndsAt', to_jsonb(clock_timestamp() + interval '10 seconds')
      );
    elsif v_room.game_id = 'outsider' then
      v_words := array['قهوة','مطار','بحر','مدرسة','بيتزا','مكتبة','مطر','كرة قدم','سينما','نخلة','ساعة','قطار','مستشفى','حديقة','جبل','سوق','مسبح','طائرة','شاورما','قمر','مكيف'];
      v_key := v_words[1 + floor(random() * array_length(v_words, 1))::integer];
      v_choices := case v_key
        when 'قهوة' then array['قهوة','شاي','عصير','حليب']
        when 'مطار' then array['مطار','محطة','ميناء','موقف']
        when 'بحر' then array['بحر','نهر','بحيرة','محيط']
        when 'مدرسة' then array['مدرسة','جامعة','روضة','معهد']
        when 'بيتزا' then array['بيتزا','برغر','شاورما','فطيرة']
        when 'مكتبة' then array['مكتبة','متجر','مدرسة','متحف']
        when 'مطر' then array['مطر','ثلج','برد','ضباب']
        when 'كرة قدم' then array['كرة قدم','كرة سلة','تنس','كرة طائرة']
        when 'سينما' then array['سينما','مسرح','تلفاز','حفلة']
        when 'نخلة' then array['نخلة','زيتون','صنوبر','ورد']
        when 'ساعة' then array['ساعة','هاتف','منبه','تقويم']
        when 'قطار' then array['قطار','حافلة','سيارة','طائرة']
        when 'مستشفى' then array['مستشفى','عيادة','صيدلية','مختبر']
        when 'حديقة' then array['حديقة','مزرعة','غابة','ملعب']
        when 'جبل' then array['جبل','تل','واد','صحراء']
        when 'سوق' then array['سوق','متجر','مول','مزاد']
        when 'مسبح' then array['مسبح','بحر','نافورة','بحيرة']
        when 'طائرة' then array['طائرة','مروحية','صاروخ','منطاد']
        when 'شاورما' then array['شاورما','كباب','فلافل','برغر']
        when 'مكيف' then array['مكيف','مكيف صحراوي','مكيف سبلت','مروحة']
        else array['قمر','شمس','نجم','كوكب']
      end;
      select array_agg(choice order by random()) into v_choices from unnest(v_choices) as options(choice);
      select array_agg(selected.user_id) into v_spy_ids
      from (
        select user_id from public.milan_room_players
        where room_id = v_room.room_id
        order by random()
        limit v_spy_count
      ) as selected;
      for v_player in select user_id from public.milan_room_players where room_id = v_room.room_id loop
        v_private := jsonb_set(v_private, array[v_player.user_id::text], jsonb_build_object(
          'spy', v_player.user_id = any(v_spy_ids),
          'word', case when v_player.user_id = any(v_spy_ids) then null else v_key end
        ), true);
      end loop;
      v_private := v_private || jsonb_build_object(
        '_meta',
        jsonb_build_object('word',v_key, 'wordOptions', to_jsonb(v_choices))
      );
      v_public := v_public || jsonb_build_object(
        'phase','dealing',
        'phaseEndsAt',to_jsonb(clock_timestamp() + interval '10 seconds'),
        'votes','{}'::jsonb,
        'spyCount',v_spy_count
      );
    elsif v_room.game_id = 'codenames' then
      v_words := array['قمر','بحر','عين','ورق','مفتاح','نجم','ملعب','سحاب','نار','كتاب','حصان','تفاح','مدينة','جسر','مطر','ذهب','باب','نهر','ساعة','صوت','سيف','ظل','ورد','بيت','حوت','طريق','ثلج','ملك','كرسي','ريشة','موج','نخلة'];
      select array_agg(word order by random()) into v_words from unnest(v_words) as words(word);
      v_colors := array['red','red','red','red','red','red','blue','blue','blue','blue','blue','blue','neutral','neutral','neutral','assassin'];
      select array_agg(color order by random()) into v_colors from unnest(v_colors) as colors(color);
      v_public := v_public || jsonb_build_object('phase','clue','turn','red','clue',null,'guessesLeft',0,'cards','[]'::jsonb);
      for v_index in 0..15 loop
        v_color := v_colors[v_index + 1];
        v_public := jsonb_set(v_public, array['cards'], (v_public -> 'cards') || jsonb_build_array(jsonb_build_object('word', v_words[v_index + 1], 'color', v_color, 'revealed', false)), true);
      end loop;
      v_index := 0;
      for v_player in select user_id from public.milan_room_players where room_id = v_room.room_id order by joined_at loop
        v_index := v_index + 1;
        v_color := case when v_index % 2 = 1 then 'red' else 'blue' end;
        v_spymaster := v_index <= 2;
        v_private := jsonb_set(v_private, array[v_player.user_id::text], jsonb_build_object(
          'team', v_color,
          'spymaster', v_spymaster,
          'key', case when v_spymaster then v_public -> 'cards' else null end
        ), true);
      end loop;
      v_public := jsonb_set(v_public, '{redRemaining}', '6'::jsonb, true);
      v_public := jsonb_set(v_public, '{blueRemaining}', '6'::jsonb, true);
    elsif v_room.game_id = 'guess' then
      v_questions := '[
        {"q":"ما الجهاز الذي تشاهد عليه القنوات؟","answers":["تلفزيون","تلفاز","شاشة","tv","تي في","television","screen","television screen"]},
        {"q":"ما عاصمة اليابان؟","answers":["طوكيو","tokyo"]},
        {"q":"كم عدد أضلاع الشكل السداسي؟","answers":["ستة","٦","6","six"]},
        {"q":"ما الحيوان الملقب بسفينة الصحراء؟","answers":["الجمل","camel"]},
        {"q":"كم دقيقة في الساعة؟","answers":["60","٦٠","ستون","ستين"]},
        {"q":"ما لون الزمرد؟","answers":["أخضر","اخضر","green"]},
        {"q":"ما أقرب كوكب إلى الشمس؟","answers":["عطارد","mercury"]},
        {"q":"كم عدد أيام السنة الكبيسة؟","answers":["366","٣٦٦","ثلاثمئة وستة وستون","ثلاثمائه وستة وستون"]},
        {"q":"كم عدد قارات العالم؟","answers":["7","٧","سبع","سبعة"]},
        {"q":"ما الكوكب المعروف بالكوكب الأحمر؟","answers":["المريخ","mars"]},
        {"q":"ما اسم النجم الأقرب إلى الأرض؟","answers":["الشمس","sun"]},
        {"q":"ما الغاز الذي تحتاجه النار للاشتعال؟","answers":["الأكسجين","اكسجين","oxygen"]},
        {"q":"كم عدد أيام الأسبوع؟","answers":["7","٧","سبعة","سبع"]},
        {"q":"ما عاصمة السعودية؟","answers":["الرياض","riyadh"]},
        {"q":"ما أكبر محيط في العالم؟","answers":["الهادي","المحيط الهادي","pacific"]}
      ]'::jsonb;
      v_index := floor(random() * jsonb_array_length(v_questions))::integer;
      v_public := v_public || jsonb_build_object(
        'phase','question',
        'round',1,
        'roundLimit',v_count - 1,
        'question',(v_questions -> v_index) - 'answers',
        'qualified','[]'::jsonb,
        'skipped','[]'::jsonb,
        'eliminated','[]'::jsonb,
        'winners','[]'::jsonb
      );
      v_private := jsonb_build_object(
        'questions', v_questions,
        'remaining', v_questions - v_index,
        'answerAliases', (v_questions -> v_index) -> 'answers'
      );
    end if;
    update public.milan_rooms set status='playing', state=jsonb_build_object('public',v_public,'private',v_private), updated_at=now() where room_id=v_room.room_id;
    return public.milan_room_snapshot(v_room.room_code);
  end if;

  if p_action in ('outsider_timeout', 'mafia_timeout') and v_room.status <> 'playing' then
    return public.milan_room_snapshot(v_room.room_code);
  end if;

  if v_room.status <> 'playing' then raise exception 'لا توجد جولة قيد اللعب'; end if;

  if p_action = 'kick_player' then
    if v_uid <> v_room.host_id then raise exception 'مضيف الغرفة فقط يستطيع إخراج لاعب من المباراة'; end if;
    begin v_target := (p_payload ->> 'playerId')::uuid; exception when others then raise exception 'اللاعب المحدد غير صالح'; end;
    if v_target = v_room.host_id
      or not exists (
        select 1 from public.milan_room_players
        where room_id = v_room.room_id and user_id = v_target
      ) then raise exception 'لا يمكن إخراج هذا اللاعب من المباراة'; end if;
    if coalesce(v_public -> 'kicked', '[]'::jsonb) ? v_target::text then
      raise exception 'تم إخراج هذا اللاعب من المباراة بالفعل';
    end if;

    select count(*) into v_count
    from public.milan_room_players p
    where p.room_id = v_room.room_id
      and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text);
    v_count := v_count - 1;
    if (v_room.game_id = 'mafia' and v_count < 2)
      or (v_room.game_id = 'outsider' and v_count < 3)
      or (v_room.game_id = 'codenames' and v_count < 4)
      or (v_room.game_id = 'guess' and v_count < 3) then
      raise exception 'لا يمكن إخراج اللاعب؛ سيصبح عدد المشاركين أقل من الحد الأدنى للعبة';
    end if;

    v_secret := coalesce(v_private -> v_target::text, '{}'::jsonb);
    if v_room.game_id = 'codenames' then
      select count(*) into v_count
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and v_private -> p.user_id::text ->> 'team' = v_secret ->> 'team'
        and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text);
      if v_count <= 1 then raise exception 'لا يمكن إخراج آخر لاعب في الفريق'; end if;
      if coalesce((v_secret ->> 'spymaster')::boolean, false) then
        select p.user_id into v_id
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and p.user_id <> v_target
          and v_private -> p.user_id::text ->> 'team' = v_secret ->> 'team'
          and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text)
        order by p.joined_at
        limit 1;
        if v_id is null then raise exception 'لا يوجد لاعب بديل لقائد الفريق'; end if;
        v_secret := coalesce(v_private -> v_id::text, '{}'::jsonb);
        v_secret := jsonb_set(v_secret, '{spymaster}', 'true'::jsonb, true);
        v_secret := jsonb_set(v_secret, '{key}', coalesce(v_private -> v_target::text -> 'key', 'null'::jsonb), true);
        v_private := jsonb_set(v_private, array[v_id::text], v_secret, true);
      end if;
    end if;

    v_public := jsonb_set(
      v_public,
      '{kicked}',
      coalesce(v_public -> 'kicked', '[]'::jsonb) || to_jsonb(v_target::text),
      true
    );
    if v_room.game_id in ('mafia', 'guess')
      and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? v_target::text) then
      v_public := jsonb_set(
        v_public,
        '{eliminated}',
        coalesce(v_public -> 'eliminated', '[]'::jsonb) || to_jsonb(v_target::text),
        true
      );
    end if;

    if v_room.game_id = 'mafia' then
      v_public := jsonb_set(v_public, '{votes}', '{}'::jsonb, true);
      if v_public ->> 'phase' = 'vote' then
        v_public := v_public - 'voteResult';
      end if;
      if v_public ->> 'phase' = 'reveal' then
        select count(*), count(*) filter (where coalesce((v_private -> p.user_id::text ->> 'ready')::boolean, false))
        into v_count, v_active_count
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text);
        v_public := jsonb_set(v_public, '{readyCount}', to_jsonb(v_active_count), true);
        if v_count > 0 and v_active_count = v_count then
          v_public := jsonb_set(v_public, '{phase}', '"night"'::jsonb, true);
          v_public := jsonb_set(v_public, '{round}', '1'::jsonb, true);
          v_public := jsonb_set(v_public, '{phaseEndsAt}', to_jsonb(clock_timestamp() + interval '20 seconds'), true);
        end if;
      elsif v_public ->> 'phase' = 'night' then
        v_private := v_private - '_night';
        v_public := jsonb_set(v_public, '{phaseEndsAt}', to_jsonb(clock_timestamp() + interval '20 seconds'), true);
        for v_player in
          select p.user_id from public.milan_room_players p
          where p.room_id = v_room.room_id
            and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text)
        loop
          v_secret := coalesce(v_private -> v_player.user_id::text, '{}'::jsonb) - 'actedRound';
          v_private := jsonb_set(v_private, array[v_player.user_id::text], v_secret, true);
        end loop;
      end if;

      select count(*) into v_count
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
        and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text);
      select count(*) into v_active
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
        and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text)
        and v_private -> p.user_id::text ->> 'role' = 'mafia';
      if v_active = 0 then
        v_winner := 'town';
      elsif v_count <= 2 then
        v_winner := case when v_active >= v_count - v_active then 'mafia' else 'town' end;
      end if;
    elsif v_room.game_id = 'outsider' then
      if v_public ->> 'phase' = 'spy_guess' and v_public ->> 'guessingSpy' = v_target::text then
        v_winner := 'crew';
      elsif v_public ->> 'phase' = 'vote' then
        v_public := jsonb_set(v_public, '{votes}', '{}'::jsonb, true);
        v_public := jsonb_set(v_public, '{phaseEndsAt}', to_jsonb(clock_timestamp() + interval '15 seconds'), true);
      end if;
    elsif v_room.game_id = 'guess' then
      v_public := jsonb_set(v_public, '{qualified}', '[]'::jsonb, true);
      v_public := jsonb_set(v_public, '{skipped}', '[]'::jsonb, true);
      select count(*) into v_count
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
        and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text);
      if v_count = 1 then
        select p.user_id into v_id
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
          and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text)
        limit 1;
        v_public := jsonb_set(v_public, '{winners}', jsonb_build_array(v_id::text), true);
        v_public := jsonb_set(v_public, '{phase}', '"result"'::jsonb, true);
        v_winner := 'quiz';
      end if;
    end if;

    update public.milan_rooms
    set state = jsonb_build_object('public', v_public, 'private', v_private),
        updated_at = now()
    where room_id = v_room.room_id;
    if v_winner is not null then
      perform public.milan_finish_room(v_room.room_id, v_winner);
    end if;
    return public.milan_room_snapshot(v_room.room_code);
  end if;

  if coalesce(v_public -> 'kicked', '[]'::jsonb) ? v_uid::text
    and p_action not in ('mafia_timeout', 'outsider_timeout') then
    raise exception 'تم إخراجك من المباراة، يمكنك متابعة اللعب كمشاهد';
  end if;

  if p_action in ('ready', 'night_action', 'mafia_timeout') then
    if v_room.game_id <> 'mafia' then raise exception 'هذا الإجراء مخصص للمافيا'; end if;
    if p_action = 'ready' then
      if v_public ->> 'phase' <> 'reveal' then raise exception 'مرحلة قراءة الأدوار انتهت'; end if;
      if coalesce((v_secret ->> 'ready')::boolean, false) then raise exception 'أنت جاهز بالفعل'; end if;
      v_secret := jsonb_set(v_secret, '{ready}', 'true'::jsonb, true);
      v_private := jsonb_set(v_private, array[v_uid::text], v_secret, true);
      select count(*), count(*) filter (where coalesce((v_private -> p.user_id::text ->> 'ready')::boolean, false))
      into v_count, v_active_count
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text);
      v_public := jsonb_set(v_public, '{readyCount}', to_jsonb(v_active_count), true);
      if v_active_count = v_count then
        v_public := jsonb_set(v_public, '{phase}', '"night"'::jsonb, true);
        v_public := jsonb_set(v_public, '{round}', '1'::jsonb, true);
        v_public := jsonb_set(v_public, '{phaseEndsAt}', to_jsonb(clock_timestamp() + interval '20 seconds'), true);
      end if;
    elsif p_action = 'night_action' then
      if v_public ->> 'phase' <> 'night' then raise exception 'لا توجد مرحلة ليلية مفتوحة'; end if;
      if coalesce(v_public -> 'eliminated', '[]'::jsonb) ? v_uid::text then raise exception 'اللاعب المقصى لا يشارك في الليل'; end if;
      v_role := v_secret ->> 'role';
      if v_role not in ('mafia', 'doctor', 'detective') then raise exception 'ليس لديك إجراء ليلي'; end if;
      if v_secret ->> 'actedRound' = v_public ->> 'round' then raise exception 'سجلت إجراءك لهذه الليلة بالفعل'; end if;
      if coalesce((v_public ->> 'phaseEndsAt')::timestamptz, 'infinity'::timestamptz) <= clock_timestamp() then
        raise exception 'انتهى وقت الليل';
      end if;
      begin v_target := (p_payload ->> 'target')::uuid; exception when others then raise exception 'اللاعب المحدد غير صالح'; end;
      if not exists (
        select 1 from public.milan_room_players p
        where p.room_id = v_room.room_id
          and p.user_id = v_target
          and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
      ) then raise exception 'اختر لاعبًا موجودًا وما زال في الجولة'; end if;
      if v_role = 'mafia' and (
        v_target = v_uid or v_private -> v_target::text ->> 'role' = 'mafia'
      ) then raise exception 'المافيا تختار لاعبًا من أهل المدينة'; end if;
      if v_role = 'detective' and v_target = v_uid then raise exception 'اختر لاعبًا آخر للتحقق منه'; end if;

      v_night := coalesce(v_private -> '_night', '{}'::jsonb);
      if v_role = 'mafia' then
        v_mafia_votes := coalesce(v_night -> 'mafiaVotes', '{}'::jsonb);
        v_night := jsonb_set(v_night, '{mafiaVotes}', v_mafia_votes || jsonb_build_object(v_uid::text, v_target::text), true);
      elsif v_role = 'doctor' then
        v_night := jsonb_set(
          v_night,
          '{doctorVotes}',
          coalesce(v_night -> 'doctorVotes', '{}'::jsonb) || jsonb_build_object(v_uid::text, v_target::text),
          true
        );
      else
        v_night := jsonb_set(
          v_night,
          '{detectiveVotes}',
          coalesce(v_night -> 'detectiveVotes', '{}'::jsonb) || jsonb_build_object(v_uid::text, v_target::text),
          true
        );
        v_secret := jsonb_set(v_secret, '{lastInvestigation}', jsonb_build_object(
          'round', (v_public ->> 'round')::integer,
          'target', v_target::text,
          'role', v_private -> v_target::text ->> 'role'
        ), true);
      end if;
      v_secret := jsonb_set(v_secret, '{actedRound}', to_jsonb((v_public ->> 'round')::integer), true);
      v_private := jsonb_set(v_private, array[v_uid::text], v_secret, true);
      v_private := jsonb_set(v_private, '{_night}', v_night, true);
    else
      if v_public ->> 'phase' not in ('reveal', 'night', 'morning') then
        return public.milan_room_snapshot(v_room.room_code);
      end if;
      if coalesce((v_public ->> 'phaseEndsAt')::timestamptz, clock_timestamp()) > clock_timestamp() then
        return public.milan_room_snapshot(v_room.room_code);
      end if;
      if v_public ->> 'phase' = 'reveal' then
        v_public := jsonb_set(v_public, '{phase}', '"night"'::jsonb, true);
        v_public := jsonb_set(v_public, '{round}', '1'::jsonb, true);
        v_public := jsonb_set(v_public, '{phaseEndsAt}', to_jsonb(clock_timestamp() + interval '20 seconds'), true);
      elsif v_public ->> 'phase' = 'night' then
        v_night := coalesce(v_private -> '_night', '{}'::jsonb);
        v_mafia_votes := coalesce(v_night -> 'mafiaVotes', '{}'::jsonb);
        v_top := null;
        v_top_count := null;
        v_tie := false;
        select vote_target::uuid, count(*)::integer into v_top, v_top_count
        from jsonb_each_text(v_mafia_votes) as vote(voter, vote_target)
        group by vote_target
        order by count(*) desc
        limit 1;
        select count(*) > 1 into v_tie
        from (
          select count(*) as votes
          from jsonb_each_text(v_mafia_votes)
          group by value
          having count(*) = v_top_count
        ) as tied_targets;
        select exists (
          select 1 from jsonb_each_text(coalesce(v_night -> 'doctorVotes', '{}'::jsonb)) doctor_vote(actor, target)
          where target = v_top::text
        ) into v_protected;
        v_target := null;
        if v_top is not null and not coalesce(v_tie, false) and not v_protected then
          v_target := v_top;
          v_public := jsonb_set(
            v_public,
            '{eliminated}',
            coalesce(v_public -> 'eliminated', '[]'::jsonb) || to_jsonb(v_target::text),
            true
          );
        end if;
        v_outcome := case
          when v_top is null then 'quiet'
          when coalesce(v_tie, false) then 'tie'
          when v_protected then 'saved'
          else 'killed'
        end;
        v_mafia_log := coalesce(v_private -> '_mafiaLog', '[]'::jsonb);
        v_log_entry := jsonb_build_object(
          'type', 'night',
          'round', (v_public ->> 'round')::integer,
          'mafiaVotes', v_mafia_votes,
          'mafiaTarget', v_top,
          'doctorVotes', coalesce(v_night -> 'doctorVotes', '{}'::jsonb),
          'detectiveVotes', coalesce(v_night -> 'detectiveVotes', '{}'::jsonb),
          'outcome', v_outcome,
          'killed', v_target
        );
        v_private := jsonb_set(v_private, '{_mafiaLog}', v_mafia_log || jsonb_build_array(v_log_entry), true);
        v_public := jsonb_set(v_public, '{phase}', '"morning"'::jsonb, true);
        v_public := jsonb_set(v_public, '{phaseEndsAt}', to_jsonb(clock_timestamp() + interval '5 seconds'), true);
        v_public := jsonb_set(v_public, '{morningResult}', jsonb_build_object('type', v_outcome, 'playerId', v_target), true);
        v_public := v_public - 'voteResult';
        v_private := v_private - '_night';
      else
        select count(*) into v_count
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text);
        select count(*) into v_active
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
          and v_private -> p.user_id::text ->> 'role' = 'mafia';
        if v_active = 0 then
          v_winner := 'town';
        elsif v_count <= 2 then
          v_winner := case when v_active >= v_count - v_active then 'mafia' else 'town' end;
        else
          v_public := jsonb_set(v_public, '{phase}', '"vote"'::jsonb, true);
          v_public := jsonb_set(v_public, '{votes}', '{}'::jsonb, true);
          v_public := v_public - 'phaseEndsAt' - 'morningResult';
        end if;
      end if;
    end if;

  elsif p_action = 'begin_vote' then
    if v_uid <> v_room.host_id then raise exception 'صاحب الغرفة فقط يبدأ التصويت'; end if;
    if v_room.game_id = 'mafia' then
      raise exception 'النهار ينتقل للتصويت بعد انتهاء المؤقت أو موافقة الجميع على التخطي';
    end if;
    if v_room.game_id <> 'outsider' or v_public ->> 'phase' <> 'discussion' then
      raise exception 'لا يمكن بدء التصويت الآن';
    end if;
    v_public := jsonb_set(
      jsonb_set(
        jsonb_set(v_public,'{phase}','"vote"'::jsonb,true),
        '{votes}','{}'::jsonb,true
      ),
      '{phaseEndsAt}',
      to_jsonb(clock_timestamp() + interval '15 seconds'),
      true
    );

  elsif p_action = 'outsider_timeout' then
    if v_room.game_id <> 'outsider' then raise exception 'هذا المؤقت مخصص للعبة برا السالفة'; end if;
    if v_public ->> 'phase' not in ('dealing', 'vote') then
      return public.milan_room_snapshot(v_room.room_code);
    end if;
    if coalesce((v_public ->> 'phaseEndsAt')::timestamptz, clock_timestamp()) > clock_timestamp() then
      return public.milan_room_snapshot(v_room.room_code);
    end if;
    if v_public ->> 'phase' = 'dealing' then
      v_public := jsonb_set(v_public, '{phase}', '"discussion"'::jsonb, true);
      v_public := v_public - 'phaseEndsAt';
    else
      v_resolution := public.milan_resolve_outsider_vote(v_public, v_private);
      v_public := v_resolution -> 'public';
      v_winner := v_resolution ->> 'winner';
    end if;

  elsif p_action = 'vote' then
    if v_public ->> 'phase' <> 'vote' then raise exception 'التصويت غير مفتوح'; end if;
    if v_room.game_id = 'outsider'
      and coalesce((v_public ->> 'phaseEndsAt')::timestamptz, clock_timestamp()) <= clock_timestamp() then
      raise exception 'انتهى وقت التصويت';
    end if;
    if v_public -> 'votes' ? v_uid::text then raise exception 'لقد صوّت بالفعل'; end if;
    if v_room.game_id = 'mafia' then
      if coalesce(v_public -> 'eliminated', '[]'::jsonb) ? v_uid::text then
        raise exception 'اللاعب المقصى لا يشارك في التصويت';
      end if;
      v_target_text := trim(coalesce(p_payload ->> 'target', ''));
      if v_target_text <> 'skip' then
        begin v_target := v_target_text::uuid; exception when others then raise exception 'اللاعب المحدد غير صالح'; end;
        if v_target = v_uid
          or not exists (
            select 1 from public.milan_room_players p
            where p.room_id = v_room.room_id
              and p.user_id = v_target
              and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text)
              and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
          ) then raise exception 'اختر لاعبًا آخر ما زال في الجولة'; end if;
      end if;
      v_votes := coalesce(v_public -> 'votes', '{}'::jsonb) || jsonb_build_object(v_uid::text, v_target_text);
      v_public := jsonb_set(v_public, '{votes}', v_votes, true);
      select count(*) into v_count
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text);
      select count(*) into v_active_count from jsonb_object_keys(v_votes);
      if v_active_count >= v_count then
        select vote_target, count(*)::integer into v_target_text, v_top_count
        from jsonb_each_text(v_votes) as vote(voter, vote_target)
        group by vote_target
        order by count(*) desc
        limit 1;
        select count(*) > 1 into v_tie
        from (
          select count(*) as votes
          from jsonb_each_text(v_votes)
          group by value
          having count(*) = v_top_count
        ) as tied_targets;
        if not coalesce(v_tie, false) and v_target_text <> 'skip' then
          v_target := v_target_text::uuid;
          v_public := jsonb_set(
            v_public,
            '{eliminated}',
            coalesce(v_public -> 'eliminated', '[]'::jsonb) || to_jsonb(v_target::text),
            true
          );
        else
          v_target := null;
        end if;
        v_outcome := case
          when coalesce(v_tie, false) then 'tie'
          when v_target_text = 'skip' then 'skipped'
          else 'eliminated'
        end;
        v_mafia_log := coalesce(v_private -> '_mafiaLog', '[]'::jsonb);
        v_log_entry := jsonb_build_object(
          'type', 'day_vote',
          'round', coalesce((v_public ->> 'round')::integer, 1),
          'votes', v_votes,
          'eliminated', v_target,
          'outcome', v_outcome
        );
        v_private := jsonb_set(v_private, '{_mafiaLog}', v_mafia_log || jsonb_build_array(v_log_entry), true);
        if v_outcome = 'tie' then
          v_public := jsonb_set(v_public, '{voteResult}', '"tie"'::jsonb, true);
        end if;
        select count(*) into v_count
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text);
        select count(*) into v_active
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
          and v_private -> p.user_id::text ->> 'role' = 'mafia';
        if v_active = 0 then
          v_winner := 'town';
        elsif v_count <= 2 then
          v_winner := case when v_active >= v_count - v_active then 'mafia' else 'town' end;
        else
          v_public := jsonb_set(v_public, '{phase}', '"night"'::jsonb, true);
          v_public := jsonb_set(v_public, '{round}', to_jsonb(coalesce((v_public ->> 'round')::integer, 1) + 1), true);
          v_public := jsonb_set(v_public, '{phaseEndsAt}', to_jsonb(clock_timestamp() + interval '20 seconds'), true);
          v_public := jsonb_set(v_public, '{votes}', '{}'::jsonb, true);
          v_public := v_public - 'morningResult';
          v_private := v_private - '_night';
        end if;
      end if;
    else
      begin v_target := (p_payload ->> 'target')::uuid; exception when others then raise exception 'اللاعب المحدد غير صالح'; end;
      if not exists (
        select 1 from public.milan_room_players p
        where p.room_id = v_room.room_id
          and p.user_id = v_target
          and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text)
      )
        or v_target = v_uid then raise exception 'اختر لاعباً آخر في الغرفة'; end if;
      v_votes := coalesce(v_public -> 'votes', '{}'::jsonb) || jsonb_build_object(v_uid::text, v_target::text);
      v_public := jsonb_set(v_public, '{votes}', v_votes, true);
      select count(*) into v_count
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'kicked', '[]'::jsonb) ? p.user_id::text);
      select count(*) into v_active_count from jsonb_object_keys(v_votes);
      if v_active_count >= v_count then
        v_resolution := public.milan_resolve_outsider_vote(v_public, v_private);
        v_public := v_resolution -> 'public';
        v_winner := v_resolution ->> 'winner';
      end if;
    end if;

  elsif p_action = 'guess_word' then
    if v_room.game_id <> 'outsider'
      or v_public ->> 'phase' <> 'spy_guess'
      or v_public ->> 'guessingSpy' <> v_uid::text
      or not coalesce((v_secret ->> 'spy')::boolean,false) then
      raise exception 'اللاعب المخوّل فقط يخمن الكلمة';
    end if;
    if not coalesce(
      (v_private -> '_meta' -> 'wordOptions') ? trim(coalesce(p_payload ->> 'word', '')),
      false
    ) then
      raise exception 'اختر واحدة من الكلمات الأربع المعروضة';
    end if;
    v_key := v_private -> '_meta' ->> 'word';
    if lower(trim(coalesce(p_payload ->> 'word',''))) = lower(trim(coalesce(v_key,''))) then
      v_winner := 'spy';
    else
      v_winner := 'crew';
    end if;

  elsif p_action = 'clue' then
    if v_room.game_id <> 'codenames' or v_public ->> 'phase' <> 'clue' or not coalesce((v_secret ->> 'spymaster')::boolean,false) or v_secret ->> 'team' <> v_public ->> 'turn' then raise exception 'الدور ليس لك لإعطاء تلميح'; end if;
    v_count := (p_payload ->> 'count')::integer;
    if char_length(trim(coalesce(p_payload ->> 'text',''))) < 1 or v_count < 1 or v_count > 4 then raise exception 'التلميح أو العدد غير صالح'; end if;
    v_public := jsonb_set(jsonb_set(jsonb_set(v_public,'{phase}','"guess"'::jsonb,true),'{clue}',jsonb_build_object('text',left(trim(p_payload ->> 'text'),40),'count',v_count),true),'{guessesLeft}',to_jsonb(v_count+1),true);

  elsif p_action = 'guess_card' then
    if v_room.game_id <> 'codenames' or v_public ->> 'phase' <> 'guess' or coalesce((v_secret ->> 'spymaster')::boolean,false) or v_secret ->> 'team' <> v_public ->> 'turn' then raise exception 'ليس دور فريقك في التخمين'; end if;
    v_index := (p_payload ->> 'index')::integer;
    if v_index < 0 or v_index >= jsonb_array_length(v_public -> 'cards') then raise exception 'الكلمة المحددة غير صالحة'; end if;
    v_card := v_public -> 'cards' -> v_index;
    if coalesce((v_card ->> 'revealed')::boolean,false) then raise exception 'تم كشف هذه الكلمة سابقاً'; end if;
    v_color := v_card ->> 'color';
    v_public := jsonb_set(v_public,array['cards',v_index::text,'revealed'],'true'::jsonb,true);
    if v_color = 'assassin' then
      v_winner := case when v_public ->> 'turn'='red' then 'blue' else 'red' end;
    elsif v_color in ('red','blue') then
      v_key := case when v_color='red' then 'redRemaining' else 'blueRemaining' end;
      v_count := greatest(0,(v_public ->> v_key)::integer - 1);
      v_public := jsonb_set(v_public,array[v_key],to_jsonb(v_count),true);
      if v_count=0 then
        v_winner := v_color;
      elsif v_color <> v_public ->> 'turn' then
        v_public := jsonb_set(jsonb_set(v_public,'{turn}',to_jsonb(v_color),true),'{phase}','"clue"'::jsonb,true);
      else
        v_count := (v_public ->> 'guessesLeft')::integer - 1;
        v_public := jsonb_set(v_public,'{guessesLeft}',to_jsonb(v_count),true);
        if v_count <= 0 then v_public := jsonb_set(jsonb_set(v_public,'{turn}',to_jsonb(case when v_color='red' then 'blue' else 'red' end),true),'{phase}','"clue"'::jsonb,true); end if;
      end if;
    else
      v_public := jsonb_set(jsonb_set(v_public,'{turn}',to_jsonb(case when v_color='red' then 'blue' else 'red' end),true),'{phase}','"clue"'::jsonb,true);
    end if;

  elsif p_action = 'answer' then
    if v_room.game_id <> 'guess' or v_public ->> 'phase' <> 'question' then raise exception 'لا يوجد سؤال مفتوح'; end if;
    if coalesce(v_public -> 'eliminated','[]'::jsonb) ? v_uid::text then raise exception 'خرجت من المنافسة ويمكنك متابعة الجولة كمشاهد'; end if;
    if coalesce(v_public -> 'qualified','[]'::jsonb) ? v_uid::text then raise exception 'تأهلت بالفعل وتتابع الجولة كمشاهد'; end if;
    if coalesce(v_public -> 'skipped','[]'::jsonb) ? v_uid::text then raise exception 'تخطيت هذا السؤال بالفعل'; end if;
    v_answer := trim(coalesce(p_payload ->> 'answer', ''));
    v_aliases := v_private -> 'answerAliases';
    if not public.milan_answer_matches(v_answer, v_aliases) then raise exception 'الإجابة غير صحيحة، حاول مرة أخرى'; end if;

    v_public := jsonb_set(
      v_public,
      '{qualified}',
      coalesce(v_public -> 'qualified', '[]'::jsonb) || to_jsonb(v_uid::text),
      true
    );
    select count(*) into v_active_count
    from public.milan_room_players p
    where p.room_id = v_room.room_id
      and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text);
    if jsonb_array_length(v_public -> 'qualified') >= v_active_count - 1 then
      select p.user_id into v_target
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
        and not (coalesce(v_public -> 'qualified', '[]'::jsonb) ? p.user_id::text)
      order by p.joined_at
      limit 1;
      if v_target is null then raise exception 'تعذر تحديد اللاعب الأخير في هذه الجولة'; end if;
      v_public := jsonb_set(
        v_public,
        '{eliminated}',
        coalesce(v_public -> 'eliminated', '[]'::jsonb) || to_jsonb(v_target::text),
        true
      );
      v_public := jsonb_set(v_public, '{lastEliminated}', to_jsonb(v_target::text), true);
      if v_active_count <= 2 then
        select p.user_id into v_target
        from public.milan_room_players p
        where p.room_id = v_room.room_id
          and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
        limit 1;
        v_public := jsonb_set(v_public, '{winners}', jsonb_build_array(v_target::text), true);
        v_public := jsonb_set(v_public, '{phase}', '"result"'::jsonb, true);
        v_winner := 'quiz';
      else
        v_public := jsonb_set(v_public, '{phase}', '"round_result"'::jsonb, true);
      end if;
    end if;

  elsif p_action = 'skip_answer' then
    if v_room.game_id <> 'guess' or v_public ->> 'phase' <> 'question' then raise exception 'لا يوجد سؤال مفتوح لتخطيه'; end if;
    if coalesce(v_public -> 'eliminated','[]'::jsonb) ? v_uid::text then raise exception 'خرجت من المنافسة'; end if;
    if coalesce(v_public -> 'qualified','[]'::jsonb) ? v_uid::text then raise exception 'تأهلت بالفعل لهذا السؤال'; end if;
    if coalesce(v_public -> 'skipped','[]'::jsonb) ? v_uid::text then raise exception 'تخطيت هذا السؤال بالفعل'; end if;
    v_public := jsonb_set(
      v_public,
      '{skipped}',
      coalesce(v_public -> 'skipped', '[]'::jsonb) || to_jsonb(v_uid::text),
      true
    );

  elsif p_action = 'resolve_quiz_round' then
    if v_uid <> v_room.host_id or v_room.game_id <> 'guess' or v_public ->> 'phase' <> 'question' then
      raise exception 'صاحب الغرفة فقط يحسم السؤال المفتوح';
    end if;
    begin v_target := (p_payload ->> 'target')::uuid; exception when others then raise exception 'اللاعب المحدد غير صالح'; end;
    if not exists (
      select 1 from public.milan_room_players p
      where p.room_id = v_room.room_id
        and p.user_id = v_target
        and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
        and not (coalesce(v_public -> 'qualified', '[]'::jsonb) ? p.user_id::text)
    ) then raise exception 'اختر لاعبًا نشطًا لم يتأهل'; end if;
    select count(*) into v_active_count
    from public.milan_room_players p
    where p.room_id = v_room.room_id
      and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text);
    v_public := jsonb_set(
      v_public,
      '{eliminated}',
      coalesce(v_public -> 'eliminated', '[]'::jsonb) || to_jsonb(v_target::text),
      true
    );
    v_public := jsonb_set(v_public, '{lastEliminated}', to_jsonb(v_target::text), true);
    if v_active_count <= 2 then
      select p.user_id into v_target
      from public.milan_room_players p
      where p.room_id = v_room.room_id
        and not (coalesce(v_public -> 'eliminated', '[]'::jsonb) ? p.user_id::text)
      limit 1;
      v_public := jsonb_set(v_public, '{winners}', jsonb_build_array(v_target::text), true);
      v_public := jsonb_set(v_public, '{phase}', '"result"'::jsonb, true);
      v_winner := 'quiz';
    else
      v_public := jsonb_set(v_public, '{phase}', '"round_result"'::jsonb, true);
    end if;

  elsif p_action = 'next_question' then
    if v_uid <> v_room.host_id or v_room.game_id <> 'guess' or v_public ->> 'phase' <> 'round_result' then raise exception 'صاحب الغرفة فقط ينتقل للجولة التالية'; end if;
    v_count := (v_public ->> 'round')::integer + 1;
    v_questions := v_private -> 'remaining';
    if jsonb_array_length(v_questions) = 0 then raise exception 'نفدت الأسئلة المتاحة لهذه الجولة'; end if;
    v_index := floor(random() * jsonb_array_length(v_questions))::integer;
    v_public := jsonb_set(v_public, '{round}', to_jsonb(v_count), true);
    v_public := jsonb_set(v_public, '{question}', (v_questions -> v_index) - 'answers', true);
    v_public := jsonb_set(v_public, '{qualified}', '[]'::jsonb, true);
    v_public := jsonb_set(v_public, '{skipped}', '[]'::jsonb, true);
    v_public := jsonb_set(v_public, '{phase}', '"question"'::jsonb, true);
    v_public := v_public - 'lastEliminated';
    v_private := jsonb_set(v_private,'{remaining}',v_questions - v_index,true);
    v_private := jsonb_set(v_private,'{answerAliases}',(v_questions -> v_index) -> 'answers',true);
  else
    raise exception 'الأمر غير معروف';
  end if;

  if exists (select 1 from public.milan_rooms where room_id=v_room.room_id and status='playing') then
    update public.milan_rooms
    set state=jsonb_build_object('public',v_public,'private',v_private),
        updated_at=now()
    where room_id=v_room.room_id;
  end if;
  if v_winner is not null then
    perform public.milan_finish_room(v_room.room_id, v_winner);
  end if;
  return public.milan_room_snapshot(v_room.room_code);
end;
$$;

revoke all on function public.milan_create_profile() from public, anon, authenticated;
revoke all on function public.milan_normalize_answer(text) from public, anon, authenticated;
revoke all on function public.milan_edit_distance(text,text) from public, anon, authenticated;
revoke all on function public.milan_answer_matches(text,jsonb) from public, anon, authenticated;
revoke all on function public.milan_finish_room(uuid,text) from public, anon, authenticated;
revoke all on function public.milan_room_snapshot(text) from public, anon;
revoke all on function public.milan_resolve_outsider_vote(jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.milan_room_command(text,text,text,integer,text,jsonb) from public, anon;
grant execute on function public.milan_room_snapshot(text) to authenticated;
grant execute on function public.milan_room_command(text,text,text,integer,text,jsonb) to authenticated;
