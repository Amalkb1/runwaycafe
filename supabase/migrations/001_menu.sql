create table if not exists public.categories (
  id text primary key,
  name text not null,
  display_order integer not null
);

create table if not exists public.menu_items (
  id text primary key,
  name text not null,
  description text not null default '',
  price integer not null,
  image_url text,
  category_id text not null references public.categories(id) on delete restrict,
  is_available boolean not null default true,
  featured boolean not null default false
);

create index if not exists menu_items_category_idx on public.menu_items(category_id);

alter table public.categories enable row level security;
alter table public.menu_items enable row level security;

drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories"
on public.categories
for select
to anon, authenticated
using (true);

drop policy if exists "Public can read menu items" on public.menu_items;
create policy "Public can read menu items"
on public.menu_items
for select
to anon, authenticated
using (true);

drop policy if exists "Admin can write categories" on public.categories;
create policy "Admin can write categories"
on public.categories
for all
to authenticated
using ((auth.jwt()->>'email') = '369amalkb@gmail.com')
with check ((auth.jwt()->>'email') = '369amalkb@gmail.com');

drop policy if exists "Admin can write menu items" on public.menu_items;
create policy "Admin can write menu items"
on public.menu_items
for all
to authenticated
using ((auth.jwt()->>'email') = '369amalkb@gmail.com')
with check ((auth.jwt()->>'email') = '369amalkb@gmail.com');

create or replace function public.replace_menu(
  p_categories jsonb,
  p_items jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (auth.jwt()->>'email') <> '369amalkb@gmail.com' then
    raise exception 'Admin authorization required';
  end if;

  if jsonb_typeof(p_categories) <> 'array' or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Menu categories and items must be arrays';
  end if;

  delete from public.menu_items
  where id not in (
    select value->>'id'
    from jsonb_array_elements(p_items)
  );

  insert into public.categories (id, name, display_order)
  select
    value->>'id',
    value->>'name',
    (value->>'display_order')::integer
  from jsonb_array_elements(p_categories)
  on conflict (id) do update
  set
    name = excluded.name,
    display_order = excluded.display_order;

  insert into public.menu_items (
    id,
    name,
    description,
    price,
    image_url,
    category_id,
    is_available,
    featured
  )
  select
    value->>'id',
    value->>'name',
    value->>'description',
    (value->>'price')::integer,
    nullif(value->>'image_url', ''),
    value->>'category_id',
    coalesce((value->>'is_available')::boolean, true),
    coalesce((value->>'featured')::boolean, false)
  from jsonb_array_elements(p_items)
  on conflict (id) do update
  set
    name = excluded.name,
    description = excluded.description,
    price = excluded.price,
    image_url = excluded.image_url,
    category_id = excluded.category_id,
    is_available = excluded.is_available,
    featured = excluded.featured;

  delete from public.categories
  where id not in (
    select value->>'id'
    from jsonb_array_elements(p_categories)
  );
end;
$$;

revoke all on function public.replace_menu(jsonb, jsonb) from public;
grant execute on function public.replace_menu(jsonb, jsonb) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'categories'
  ) then
    execute 'alter publication supabase_realtime add table public.categories';
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'menu_items'
  ) then
    execute 'alter publication supabase_realtime add table public.menu_items';
  end if;
end;
$$;
