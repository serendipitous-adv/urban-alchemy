-- Fix visitor hashing under the SECURITY DEFINER function's restricted search_path.
-- Supabase commonly installs pgcrypto in the extensions schema. The previous
-- function omitted that schema, so hmac() could fail at runtime after the
-- RPC was called, leaving the visitor table empty.

create or replace function public.record_site_visit(visitor_ip text)
returns void
language plpgsql
security definer
set search_path = public, ua_private, extensions, pg_temp
as $$
declare
  request_headers jsonb;
  candidate_ip text;
  normalized_ip inet;
  visitor_secret bytea;
begin
  request_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  candidate_ip := coalesce(
    nullif(trim(visitor_ip), ''),
    nullif(trim(request_headers ->> 'cf-connecting-ip'), ''),
    nullif(trim(split_part(coalesce(request_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
    nullif(trim(request_headers ->> 'x-real-ip'), '')
  );

  if candidate_ip is null then
    return;
  end if;

  begin
    normalized_ip := candidate_ip::inet;
  exception when invalid_text_representation then
    return;
  end;

  select secret into visitor_secret
  from ua_private.site_visit_salt
  where singleton = true;

  insert into public.site_unique_visitors (visitor_hash)
  values (hmac(normalized_ip::text, visitor_secret, 'sha256'))
  on conflict (visitor_hash) do nothing;
end;
$$;

revoke all on function public.record_site_visit(text) from public;
grant execute on function public.record_site_visit(text) to anon, authenticated;
