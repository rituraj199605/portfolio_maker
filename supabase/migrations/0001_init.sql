-- 0001_init.sql  Portfolio Maker v1
-- Project ref: erjaapjvrwvwkyjoyimt. No service-role usage anywhere; all writes go through RLS or SECURITY DEFINER RPCs.

-------------------------------------------------------------------------------
-- 1. Username rules
-------------------------------------------------------------------------------
create or replace function public.is_reserved_username(u text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select u = any (array[
    'login','logout','signin','sign-in','signup','sign-up','register','auth','callback','verify',
    'reset','reset-password','forgot-password','account','settings','profile','dashboard','editor',
    'edit','start','new','preview','publish','templates','template','samples','api','admin',
    'administrator','root','system','app','www','mail','email','support','help','docs','about',
    'terms','privacy','legal','contact','pricing','blog','status','health','download','export',
    'static','assets','public','images','img','fonts','css','js','cdn','_next','_vercel','vercel',
    'supabase','null','undefined','me','user','users','u','p','portfolio','portfolios','robots',
    'sitemap','favicon'
  ]::text[]);
$$;

create or replace function public.is_valid_username(u text)
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select u ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' and position('--' in u) = 0;
$$;

-------------------------------------------------------------------------------
-- 2. Drafts: portfolios (one per user, owner-only)
-------------------------------------------------------------------------------
create table public.portfolios (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null unique default auth.uid()
                      references auth.users (id) on delete cascade,
  username          text unique,
  source            text not null default '',
  template          text not null default 'minimal',
  version           integer not null default 1,
  published_version integer,
  published_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint portfolios_username_valid    check (username is null or public.is_valid_username(username)),
  constraint portfolios_username_reserved check (username is null or not public.is_reserved_username(username)),
  constraint portfolios_template_valid    check (template in ('sketchbook','minimal','bento','editorial')),
  constraint portfolios_source_size       check (octet_length(source) <= 262144)
);
comment on table public.portfolios is 'Draft portfolio source. Owner-only. Never publicly readable.';

create or replace function public.portfolios_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id         := old.id;
  new.owner_id   := old.owner_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  if new.source is distinct from old.source then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end;
$$;

create trigger portfolios_before_update
  before update on public.portfolios
  for each row execute function public.portfolios_before_update();

alter table public.portfolios enable row level security;

revoke all on table public.portfolios from anon, authenticated;
grant select, delete                  on table public.portfolios to authenticated;
grant insert (source, template)       on table public.portfolios to authenticated;
grant update (source, template, username) on table public.portfolios to authenticated;

create policy "portfolios: owner can select" on public.portfolios
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "portfolios: owner can insert" on public.portfolios
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "portfolios: owner can update" on public.portfolios
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "portfolios: owner can delete" on public.portfolios
  for delete to authenticated using ((select auth.uid()) = owner_id);

-------------------------------------------------------------------------------
-- 3. Published snapshots (public read, written only by RPCs)
-------------------------------------------------------------------------------
create table public.published_pages (
  portfolio_id uuid primary key references public.portfolios (id) on delete cascade,
  username     text not null unique
                 references public.portfolios (username) on update cascade,
  source       text not null,
  template     text not null,
  published_at timestamptz not null default now(),
  constraint published_pages_source_size check (octet_length(source) <= 262144)
);
comment on table public.published_pages is 'Public snapshot of a published portfolio. Written only by publish_portfolio()/unpublish_portfolio().';

alter table public.published_pages enable row level security;

revoke all on table public.published_pages from anon, authenticated;
grant select (username, source, template, published_at) on table public.published_pages to anon, authenticated;

create policy "published_pages: anyone can read" on public.published_pages
  for select to anon, authenticated using (true);
-- no insert/update/delete policies: only SECURITY DEFINER functions below can write.

-------------------------------------------------------------------------------
-- 4. RPCs
-------------------------------------------------------------------------------
create or replace function public.username_status(candidate text)
returns text            -- 'ok' | 'invalid' | 'reserved' | 'taken'
language sql stable
security definer
set search_path = ''
as $$
  select case
    when candidate is null or not public.is_valid_username(candidate) then 'invalid'
    when public.is_reserved_username(candidate) then 'reserved'
    when exists (select 1 from public.portfolios p
                 where p.username = candidate and p.owner_id <> (select auth.uid())) then 'taken'
    else 'ok'
  end;
$$;

create or replace function public.publish_portfolio()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.portfolios%rowtype;
  ts timestamptz := now();
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into p from public.portfolios where owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'no portfolio' using errcode = 'P0002';
  end if;
  if p.username is null then
    raise exception 'username required' using errcode = 'P0001', hint = 'choose_username';
  end if;

  insert into public.published_pages (portfolio_id, username, source, template, published_at)
  values (p.id, p.username, p.source, p.template, ts)
  on conflict (portfolio_id) do update
    set username = excluded.username, source = excluded.source,
        template = excluded.template, published_at = excluded.published_at;

  update public.portfolios
     set published_version = p.version, published_at = ts
   where id = p.id;

  return jsonb_build_object('username', p.username, 'published_at', ts, 'published_version', p.version);
end;
$$;

create or replace function public.unpublish_portfolio()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.published_pages pp
   using public.portfolios p
   where pp.portfolio_id = p.id and p.owner_id = (select auth.uid());
  update public.portfolios
     set published_version = null, published_at = null
   where owner_id = (select auth.uid());
end;
$$;

-- Should (S-AU-4). Client deletes its Storage files first (Storage API), then calls this.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = (select auth.uid());   -- cascades to portfolios -> published_pages
end;
$$;

revoke execute on function public.username_status(text)   from public, anon;
revoke execute on function public.publish_portfolio()     from public, anon;
revoke execute on function public.unpublish_portfolio()   from public, anon;
revoke execute on function public.delete_account()        from public, anon;
grant  execute on function public.username_status(text)   to authenticated;
grant  execute on function public.publish_portfolio()     to authenticated;
grant  execute on function public.unpublish_portfolio()   to authenticated;
grant  execute on function public.delete_account()        to authenticated;

-------------------------------------------------------------------------------
-- 5. Storage: bucket + owner-folder policies + quota
-------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-images', 'portfolio-images', true, 5242880,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.storage_bytes_used()
returns bigint
language sql stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
    from storage.objects o
   where o.bucket_id = 'portfolio-images'
     and o.owner_id = (select auth.uid())::text;
$$;

create or replace function public.storage_quota_ok()
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select public.storage_bytes_used() < 26214400;   -- 25 MB; may overshoot by at most one file (<= 5 MB)
$$;

revoke execute on function public.storage_bytes_used() from public, anon;
revoke execute on function public.storage_quota_ok()   from public, anon;
grant  execute on function public.storage_bytes_used() to authenticated;
grant  execute on function public.storage_quota_ok()   to authenticated;

-- Public bucket: files are readable by URL without a select policy.
-- The select policy below only allows owners to LIST their own folder (settings / delete account).
create policy "portfolio-images: owner can list" on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "portfolio-images: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and lower(storage.extension(name)) in ('jpg','jpeg','png','webp','gif')
              and public.storage_quota_ok());

create policy "portfolio-images: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'portfolio-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'portfolio-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "portfolio-images: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
