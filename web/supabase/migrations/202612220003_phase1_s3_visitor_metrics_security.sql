-- Phase 1 / S3: never accept a visitor identity from an untrusted client parameter.
-- Cloudflare's edge overwrites CF-Connecting-IP; if that trusted header is absent,
-- do not record a visit rather than falling back to client-supplied forwarding headers.
drop function if exists public.record_site_visit(text);

create or replace function public.record_site_visit()
returns void
language plpgsql
security definer
set search_path = public, ua_private, extensions, pg_temp
as $function$
declare
  request_headers jsonb;
  trusted_ip text;
  normalized_ip inet;
  visitor_secret bytea;
begin
  request_headers := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb,
    '{}'::jsonb
  );

  trusted_ip := nullif(trim(request_headers ->> 'cf-connecting-ip'), '');
  if trusted_ip is null then
    return;
  end if;

  begin
    normalized_ip := trusted_ip::inet;
  exception when invalid_text_representation then
    return;
  end;

  select secret into visitor_secret
  from ua_private.site_visit_salt
  where singleton = true;

  if visitor_secret is null then
    raise exception 'Visitor metric hashing is not configured.';
  end if;

  insert into public.site_unique_visitors(visitor_hash)
  values (extensions.hmac(normalized_ip::text, visitor_secret, 'sha256'))
  on conflict (visitor_hash) do nothing;
end;
$function$;

revoke all on function public.record_site_visit() from public;
grant execute on function public.record_site_visit() to anon, authenticated;
