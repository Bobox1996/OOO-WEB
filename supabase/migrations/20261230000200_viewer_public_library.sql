-- Only the OOO studio publishes to the website. Resolve it once so changing
-- an email cannot transfer publication rights to another account.
begin;

create table public.viewer_studio (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
insert into public.viewer_studio (user_id)
values ((select id from auth.users where lower(email) = 'office@out-of-office.design'));

alter table public.viewer_studio enable row level security;
revoke all on public.viewer_studio from public, anon, authenticated;
grant select on public.viewer_studio to anon, authenticated;
create policy viewer_studio_read on public.viewer_studio
  for select to anon, authenticated using (true);

grant select on public.viewer_products to anon;
create policy viewer_products_studio_read on public.viewer_products
  for select to anon, authenticated
  using (user_id = (select user_id from public.viewer_studio));

-- Keep the bucket private. Only published rows resolve to guest-readable files,
-- so uploads in progress, failed uploads and deleted entries stay inaccessible.
create function public.viewer_published_glb(object_name text) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.viewer_products p
    join public.viewer_studio s on s.user_id = p.user_id
    where p.id = split_part(split_part(object_name, '/', 2), '.', 1)
      and length(p.id) = 36
      and object_name = p.user_id::text || '/' || p.id || '.glb'
  );
$$;
create function public.viewer_owns_glb(object_name text) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select split_part(object_name,'/',1) = (select auth.uid())::text
    and object_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]glb$'
    and (select public.viewer_can_sync());
$$;
revoke all on function public.viewer_published_glb(text), public.viewer_owns_glb(text) from public;
grant execute on function public.viewer_published_glb(text), public.viewer_owns_glb(text) to anon, authenticated;

-- Split the former FOR ALL guard: a guest SELECT must never imply permission
-- to UPDATE or DELETE, even if a legacy storage policy is overly permissive.
drop policy viewer_guard on storage.objects;
create policy viewer_read_guard on storage.objects as restrictive for select to public
  using (bucket_id <> 'ooo-viewer' or public.viewer_owns_glb(name) or public.viewer_published_glb(name));
create policy viewer_studio_download on storage.objects for select to anon, authenticated
  using (bucket_id = 'ooo-viewer' and public.viewer_published_glb(name));
create policy viewer_insert_guard on storage.objects as restrictive for insert to public
  with check (bucket_id <> 'ooo-viewer' or public.viewer_owns_glb(name));
create policy viewer_update_guard on storage.objects as restrictive for update to public
  using (bucket_id <> 'ooo-viewer' or public.viewer_owns_glb(name))
  with check (bucket_id <> 'ooo-viewer' or public.viewer_owns_glb(name));
create policy viewer_delete_guard on storage.objects as restrictive for delete to public
  using (bucket_id <> 'ooo-viewer' or public.viewer_owns_glb(name));

notify pgrst, 'reload schema';
commit;
