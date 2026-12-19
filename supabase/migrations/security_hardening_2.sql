-- Audit sécurité Kosmos (tâche 51) — 2e partie : anti-énumération des comptes
-- 1) Mot de passe oublié (WhatsApp) : la réponse est TOUJOURS la même (« demande reçue »),
--    que le compte existe ou non, qu'il ait un WhatsApp ou non, ou qu'il ait dépassé sa limite.
--    Un pirate ne peut plus tester une liste d'e-mails / numéros pour savoir lesquels sont clients.
create or replace function public.request_password_reset_whatsapp(p_identifier text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_uid uuid; v_prof public.profiles; v_dest text; v_recent int;
begin
  if (select count(*) from public.whatsapp_requests w where w.kind = 'reset_password' and w.created_at > now() - interval '10 minutes') >= 30 then
    perform private.log_security('rate_limit_reset_global', null, 'Trop de demandes de code mot de passe en 10 min');
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT'); -- limite globale : ne révèle rien sur un compte
  end if;
  v_uid := public.resolve_account(left(coalesce(p_identifier, ''), 160));
  if v_uid is null then return jsonb_build_object('ok', true); end if;
  select * into v_prof from public.profiles where id = v_uid;
  v_dest := coalesce(v_prof.contact_phone, v_prof.phone);
  if v_dest is null then return jsonb_build_object('ok', true); end if;
  select count(*) into v_recent from public.whatsapp_requests where user_id = v_uid and kind = 'reset_password' and created_at > now() - interval '1 hour';
  if v_recent >= 3 then
    perform private.log_security('rate_limit_reset', v_uid, 'Plus de 3 demandes de code en 1 h');
    return jsonb_build_object('ok', true); -- réponse neutre
  end if;
  update public.whatsapp_requests set status = 'annule', handled_at = now()
   where user_id = v_uid and kind = 'reset_password' and status in ('en_attente','envoye');
  insert into public.whatsapp_requests (kind, user_id, phone, customer_name, payload)
  values ('reset_password', v_uid, v_dest, nullif(trim(coalesce(v_prof.first_name,'') || ' ' || coalesce(v_prof.last_name,'')), ''),
          jsonb_build_object('via', case when position('@' in p_identifier) > 0 then 'email' else 'telephone' end));
  return jsonb_build_object('ok', true);
end $function$;

-- 2) Abonnement aux nouveautés : un inconnu ne peut plus renommer l'abonnement de quelqu'un d'autre
create or replace function public.news_subscribe(p_email text default null, p_phone text default null, p_name text default null)
returns text language plpgsql security definer set search_path to 'public' as $function$
declare v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
        v_phone text := public.ci_phone(p_phone);
        v_name text := nullif(left(trim(coalesce(p_name, '')), 60), '');
begin
  if v_email is not null and (char_length(v_email) > 160 or v_email !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$') then raise exception 'INVALID_EMAIL'; end if;
  if p_phone is not null and trim(p_phone) <> '' and v_phone is null then raise exception 'INVALID_PHONE'; end if;
  if v_email is null and v_phone is null then raise exception 'EMPTY'; end if;
  if (select count(*) from public.news_subscribers where created_at > now() - interval '1 minute') >= 40 then
    perform private.log_security('rate_limit_news', null, 'Plus de 40 abonnements en 1 min');
    raise exception 'RATE_LIMIT';
  end if;
  if v_email is not null then
    insert into public.news_subscribers (email, name) values (v_email, v_name)
    on conflict (email) do update set unsubscribed_at = null, name = coalesce(news_subscribers.name, excluded.name);
  end if;
  if v_phone is not null then
    insert into public.news_subscribers (phone, name) values (v_phone, v_name)
    on conflict (phone) do update set unsubscribed_at = null, name = coalesce(news_subscribers.name, excluded.name);
  end if;
  return 'ok';
end $function$;
