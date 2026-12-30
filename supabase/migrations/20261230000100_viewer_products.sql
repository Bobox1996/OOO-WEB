-- Private per-account libraries. Reuse the site's Auth users, never a public media bucket.
begin;

create function public.viewer_can_sync() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.email is not null
      and (
        exists (select 1 from public.admin_users a where lower(a.email) = lower(u.email))
        or exists (select 1 from public.app_users a
                   where lower(a.email) = lower(u.email) and a.stopped is not true)
      )
  );
$$;
revoke all on function public.viewer_can_sync() from public;
-- The restrictive storage policy can also be evaluated on unrelated, public buckets.
grant execute on function public.viewer_can_sync() to anon, authenticated;

create table public.viewer_products (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (id in ('bloom','chair','pavilion') or
      id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  filename text not null check (length(filename) between 4 and 512 and right(lower(filename),4) = '.glb'),
  bytes bigint not null check (bytes > 0),
  thumb text not null check (length(thumb) <= 524288 and thumb ~ '^data:image/(png|webp|jpeg);base64,'),
  settings jsonb not null check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 4096),
  view jsonb not null check (jsonb_typeof(view) = 'object' and pg_column_size(view) < 4096),
  saved_at timestamptz not null default now(),
  revision uuid not null default gen_random_uuid(),
  primary key (user_id, id)
);
create index viewer_products_recent on public.viewer_products (user_id, saved_at desc, id);
alter table public.viewer_products enable row level security;
revoke all on public.viewer_products from public, anon, authenticated;
grant select, insert, update, delete on public.viewer_products to authenticated;
create policy viewer_products_owner on public.viewer_products
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.viewer_can_sync()))
  with check (user_id = (select auth.uid()) and (select public.viewer_can_sync()));

-- Fail rather than reuse an existing bucket with unknown publicity or contents.
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('ooo-viewer', 'ooo-viewer', false, array['model/gltf-binary','application/octet-stream']);

-- Existing permissive rules on storage.objects are ORed. Enforce isolation even if
-- an unrelated policy grants all authenticated users access to every bucket.
create policy viewer_guard on storage.objects as restrictive for all to public
  using (bucket_id <> 'ooo-viewer' or (
    (select public.viewer_can_sync()) and split_part(name,'/',1) = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]glb$'
  ))
  with check (bucket_id <> 'ooo-viewer' or (
    (select public.viewer_can_sync()) and split_part(name,'/',1) = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]glb$'
  ));
create policy viewer_owner on storage.objects for all to authenticated
  using (bucket_id = 'ooo-viewer' and split_part(name,'/',1) = (select auth.uid())::text)
  with check (bucket_id = 'ooo-viewer' and split_part(name,'/',1) = (select auth.uid())::text);

commit;
