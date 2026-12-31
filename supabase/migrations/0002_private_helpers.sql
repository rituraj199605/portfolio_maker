-- 0002_private_helpers.sql  Portfolio Maker
-- Move the two storage-quota helpers out of the API-exposed `public` schema into
-- a `private` schema, so they are no longer executable as PostgREST RPCs. This
-- clears two of the `authenticated_security_definer_function_executable` security
-- advisor warnings. EXECUTE stays granted to `authenticated` so the storage INSERT
-- policy can still call the quota check (policies run in the caller's role).
--
-- The remaining 4 warnings (username_status, publish_portfolio, unpublish_portfolio,
-- delete_account) are intentional: those are the app's RPC surface. Accepted by design
-- (see docs/design-spec.md K).
--
-- Prepared by Ritu Raj; apply only with owner approval. Project ref erjaapjvrwvwkyjoyimt.

create schema if not exists private;
grant usage on schema private to authenticated;

-- 1. Recreate the helpers in `private`.
create or replace function private.storage_bytes_used()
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

create or replace function private.storage_quota_ok()
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select private.storage_bytes_used() < 26214400;   -- 25 MB; may overshoot by at most one file (<= 5 MB)
$$;

revoke execute on function private.storage_bytes_used() from public, anon;
revoke execute on function private.storage_quota_ok()   from public, anon;
grant  execute on function private.storage_bytes_used() to authenticated;
grant  execute on function private.storage_quota_ok()   to authenticated;

-- 2. Point the storage INSERT policy at the private function, then drop the public ones.
drop policy if exists "portfolio-images: owner can upload" on storage.objects;

create policy "portfolio-images: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and lower(storage.extension(name)) in ('jpg','jpeg','png','webp','gif')
              and private.storage_quota_ok());

drop function if exists public.storage_quota_ok();
drop function if exists public.storage_bytes_used();
