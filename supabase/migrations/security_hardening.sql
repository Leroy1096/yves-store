-- ════════════════════════════════════════════════════════════════════════
-- Kosmos — durcissement de sécurité (audit pentest)
-- Appliquée sur le projet Supabase zgxsjvqepjwuzhyskeve (ne pas rejouer).
-- ════════════════════════════════════════════════════════════════════════

-- ── 1. Moindre privilège sur les tables ─────────────────────────────────
-- Avant : anon/authenticated avaient TRUNCATE, DELETE, UPDATE… sur la plupart
-- des tables (seul le RLS protégeait ; TRUNCATE n'est PAS soumis au RLS).
revoke all on all tables in schema public from anon, authenticated;

grant select on public.catalog_categories, public.catalog_products, public.payment_methods to anon, authenticated;
grant select on public.orders, public.profiles, public.product_reviews, public.admins,
               public.announcements, public.ai_actions_log, public.news_subscribers,
               public.password_reset_log, public.stock_movements, public.whatsapp_requests to authenticated;
-- Commande : le trigger orders_before_insert recalcule TOUT (prix, remise, total, statut)
grant insert on public.orders to authenticated;
-- Profil : uniquement les champs modifiables par le client (pas id, phone, signup_method, news_token…)
grant update (first_name, last_name, email, city, commune, address, birth_year, birth_date, contact_phone, newsletter)
  on public.profiles to authenticated;

-- GraphQL non utilisé par l'appli : on ferme cette porte d'entrée
revoke usage on schema graphql_public from anon, authenticated;

-- ── 2. Fonctions de trigger : jamais appelables directement ─────────────
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.profiles_sync_birth_year() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- Vérification « numéro déjà inscrit » : permettait de lister les numéros des clients.
-- L'inscription refuse déjà les doublons (identifiant de connexion unique).
revoke execute on function public.phone_exists(text) from public, anon, authenticated;

-- ── 3. Élévation de privilèges : invitation gérant automatique supprimée ─
-- Les e-mails ne sont pas vérifiés (confirmation automatique) : quiconque
-- s'inscrivait avec une adresse invitée devenait gérant. Désormais, seul un
-- gérant connecté peut nommer un autre gérant (admin_set_admin).
drop trigger if exists on_auth_user_grant_admin on auth.users;
drop function if exists public.grant_admin_from_invite();
drop table if exists public.admin_invites;

-- ── 4. Journal de sécurité ──────────────────────────────────────────────
create table if not exists public.security_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (char_length(event) <= 40),
  user_id uuid,
  detail text check (detail is null or char_length(detail) <= 300)
);
create index if not exists security_log_created_idx on public.security_log (created_at desc);
alter table public.security_log enable row level security;
revoke all on public.security_log from anon, authenticated;
grant select on public.security_log to authenticated;
drop policy if exists security_log_admin_read on public.security_log;
create policy security_log_admin_read on public.security_log for select to authenticated using (public.is_admin());

create or replace function private.log_security(p_event text, p_user uuid, p_detail text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.security_log (event, user_id, detail) values (left(p_event, 40), p_user, left(p_detail, 300));
  -- purge : on garde 90 jours
  delete from public.security_log where created_at < now() - interval '90 days';
exception when others then null; -- le journal ne doit jamais bloquer l'action
end $$;
-- Schéma privé : aucune fonction appelable directement par les visiteurs ou les clients
revoke execute on all functions in schema private from public, anon, authenticated;

-- ── 5. Profils : tailles maximales (anti-remplissage / injection de gros textes) ─
alter table public.profiles drop constraint if exists profiles_text_lengths;
alter table public.profiles add constraint profiles_text_lengths check (
  (first_name is null or char_length(first_name) <= 60) and (last_name is null or char_length(last_name) <= 60)
  and (city is null or char_length(city) <= 80) and (commune is null or char_length(commune) <= 80)
  and (address is null or char_length(address) <= 300)
  and (email is null or (char_length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'))
);

-- ── 6. Inscription : le numéro n'est accepté que s'il correspond à l'identifiant ─
-- Avant : on pouvait s'inscrire par e-mail en « réservant » le numéro d'un autre.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_method text := case when new.raw_user_meta_data->>'signup_method' = 'phone' then 'phone' else 'email' end;
  v_phone text := public.ci_phone(new.raw_user_meta_data->>'phone');
begin
  if v_method <> 'phone' or v_phone is null or lower(coalesce(new.email, '')) <> substr(v_phone, 2) || '@tel.yvesstore.ci' then
    v_phone := null;
    v_method := 'email';
  end if;
  insert into public.profiles (id, first_name, last_name, email, phone, signup_method, newsletter)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data->>'first_name', '')), 60),
    left(btrim(coalesce(new.raw_user_meta_data->>'last_name', '')), 60),
    case when v_method = 'email' then left(lower(new.email), 160) else null end,
    v_phone,
    v_method,
    coalesce(new.raw_user_meta_data->>'newsletter', '') = 'true'
  );
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ── 7. Commandes : anti-fraude, anti-spam, validation des données client ─
create or replace function public.orders_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  l jsonb; p record; v_qty int; v_img text; g jsonb; c jsonb; v_pick text; v_opts jsonb; v_delta int; v_found boolean;
  v_lines jsonb := '[]'::jsonb; v_sub int := 0; v_disc int := 0; v_ship int := 0; v_code text;
  v_need record; v_first text; v_last text; v_email text; v_city text;
begin
  new.created_at := now();
  new.status := 'confirmee';
  new.cancelled_at := null;
  new.cancel_reason := null;

  -- Identifiant de commande au format attendu (KS-XXXXXXX)
  if new.id is null or new.id !~ '^[A-Z]{2}-[A-Z0-9]{4,12}$' then
    raise exception 'INVALID_ORDER_ID' using errcode = 'P0001';
  end if;
  -- Compte bloqué par le gérant (même si son jeton n'a pas encore expiré)
  if exists (select 1 from auth.users u where u.id = new.user_id and u.banned_until is not null and u.banned_until > now()) then
    raise exception 'ACCOUNT_BLOCKED' using errcode = 'P0001';
  end if;
  -- Anti-spam : 5 commandes / heure et 10 commandes non traitées maximum par client
  if (select count(*) from public.orders o where o.user_id = new.user_id and o.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  if (select count(*) from public.orders o where o.user_id = new.user_id and o.status = 'confirmee') >= 10 then
    raise exception 'TOO_MANY_PENDING' using errcode = 'P0001';
  end if;

  -- Données client : seuls les champs connus, tailles limitées, téléphone ivoirien valide
  if jsonb_typeof(new.customer) is distinct from 'object' or jsonb_typeof(coalesce(new.address, '{}'::jsonb)) <> 'object' then
    raise exception 'INVALID_CUSTOMER' using errcode = 'P0001';
  end if;
  v_first := left(btrim(coalesce(new.customer->>'firstName', '')), 60);
  v_last := left(btrim(coalesce(new.customer->>'lastName', '')), 60);
  v_email := nullif(left(lower(btrim(coalesce(new.customer->>'email', ''))), 160), '');
  if char_length(v_first) < 1 or public.ci_phone(new.customer->>'phone') is null then
    raise exception 'INVALID_CUSTOMER' using errcode = 'P0001';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then v_email := null; end if;
  new.customer := jsonb_strip_nulls(jsonb_build_object('firstName', v_first, 'lastName', v_last,
    'phone', left(btrim(new.customer->>'phone'), 30), 'email', v_email));
  v_city := left(btrim(coalesce(new.address->>'city', '')), 80);
  if char_length(v_city) < 2 then
    raise exception 'INVALID_ADDRESS' using errcode = 'P0001';
  end if;
  new.address := jsonb_strip_nulls(jsonb_build_object(
    'city', v_city,
    'commune', nullif(left(btrim(coalesce(new.address->>'commune', '')), 80), ''),
    'details', nullif(left(btrim(coalesce(new.address->>'details', '')), 300), ''),
    'note', nullif(left(btrim(coalesce(new.address->>'note', '')), 200), ''),
    'mm_phone', nullif(left(btrim(coalesce(new.address->>'mm_phone', '')), 30), '')));

  if new.shipping is distinct from 'livraison' then
    raise exception 'INVALID_SHIPPING' using errcode = 'P0001';
  end if;
  if new.payment is distinct from 'Paiement à la livraison'
     and not exists (select 1 from public.payment_methods m where m.active and m.label = new.payment) then
    raise exception 'PAYMENT_UNAVAILABLE' using errcode = 'P0001';
  end if;
  if jsonb_typeof(new.lines) <> 'array' or jsonb_array_length(new.lines) = 0 then
    raise exception 'EMPTY_CART' using errcode = 'P0001';
  end if;

  for l in select * from jsonb_array_elements(new.lines) loop
    begin v_qty := (l->>'qty')::int; exception when others then v_qty := null; end;
    if v_qty is null or v_qty < 1 or v_qty > 99 then
      raise exception 'INVALID_QTY' using errcode = 'P0001';
    end if;
    select id, name, price, active, stock, images, price_options into p
      from public.catalog_products where id = l->>'id' for update;
    if not found or not p.active then
      raise exception 'PRODUCT_UNAVAILABLE|%', left(coalesce(p.name, l->>'name', l->>'id'), 80) using errcode = 'P0001';
    end if;
    v_opts := null; v_delta := 0;
    if p.price_options is not null and jsonb_typeof(p.price_options) = 'array' then
      v_opts := '{}'::jsonb;
      for g in select * from jsonb_array_elements(p.price_options) loop
        v_pick := l->'options'->>(g->>'group'); v_found := false;
        for c in select * from jsonb_array_elements(g->'choices') loop
          if c->>'label' = v_pick then v_found := true; v_delta := v_delta + (c->>'delta')::int; v_opts := v_opts || jsonb_build_object(g->>'group', c->>'label'); end if;
        end loop;
        if not v_found then
          raise exception 'OPTION_REQUIRED|%|%', p.name, g->>'group' using errcode = 'P0001';
        end if;
      end loop;
    end if;
    v_img := coalesce(p.images[1], l->>'image');
    if v_img is not null and (char_length(v_img) > 500 or not (v_img ~ '^(https://|/|\./|assets/|data:image/)')) then
      v_img := null;
    end if;
    v_lines := v_lines || (jsonb_build_object(
      'id', p.id, 'name', p.name, 'qty', v_qty, 'price', p.price + v_delta, 'image', v_img,
      'size', left(nullif(l->>'size', ''), 40), 'color', left(nullif(l->>'color', ''), 40))
      || case when v_opts is null then '{}'::jsonb else jsonb_build_object('options', v_opts) end);
    v_sub := v_sub + (p.price + v_delta) * v_qty;
  end loop;

  for v_need in
    select x->>'id' as id, x->>'name' as name, sum((x->>'qty')::int) as qty
      from jsonb_array_elements(v_lines) x group by 1, 2
  loop
    select stock into p from public.catalog_products where id = v_need.id;
    if p.stock < v_need.qty then
      raise exception 'OUT_OF_STOCK|%|%', v_need.name, p.stock using errcode = 'P0001';
    end if;
  end loop;

  v_code := upper(nullif(trim(new.promo_code), ''));
  if v_code = 'KOSMOS10' then
    v_disc := round(v_sub * 0.1);
  elsif v_code = 'BIENVENUE' and v_sub >= 30000
        -- cadeau de bienvenue : une seule fois, sur la PREMIÈRE commande (non annulée)
        and not exists (select 1 from public.orders o where o.user_id = new.user_id and o.status <> 'annulee') then
    v_disc := 5000;
  else
    v_code := null; v_disc := 0;
  end if;

  v_ship := 0;
  new.lines := v_lines;
  new.promo_code := v_code;
  new.subtotal := v_sub;
  new.discount := v_disc;
  new.shipping_cost := v_ship;
  new.total := greatest(0, v_sub - v_disc + v_ship);
  return new;
end;
$$;
revoke execute on function public.orders_before_insert() from public, anon, authenticated;

-- ── 8. Demandes WhatsApp / mot de passe : plafonds globaux + journal ────
create or replace function public.request_order_whatsapp(p_kind text, p_order_id text, p_phone text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_order public.orders; v_prof public.profiles; v_dest text; v_name text; v_payload jsonb; v_id uuid;
  v_motif text := coalesce(p_payload->>'motif', case when p_kind = 'order_cancel' then 'confirmation' else 'suivi' end);
begin
  if p_kind not in ('order_tracking','order_cancel') then return jsonb_build_object('ok', false, 'error', 'BAD_KIND'); end if;
  if v_motif not in ('suivi','confirmation','aide') then v_motif := 'aide'; end if;
  if p_order_id is null or length(p_order_id) > 40 then return jsonb_build_object('ok', false, 'error', 'BAD_ORDER'); end if;
  if length(coalesce(p_payload::text,'')) > 8000 then return jsonb_build_object('ok', false, 'error', 'PAYLOAD_TOO_LARGE'); end if;
  -- Visiteurs non connectés : 20 demandes / 10 min pour toute la boutique (anti-inondation du gérant)
  if v_uid is null and (select count(*) from public.whatsapp_requests w where w.user_id is null and w.created_at > now() - interval '10 minutes') >= 20 then
    perform private.log_security('rate_limit_whatsapp_global', null, 'Trop de demandes WhatsApp anonymes en 10 min');
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
  end if;
  if v_uid is not null then
    select * into v_order from public.orders where id = p_order_id and user_id = v_uid;
    select * into v_prof from public.profiles where id = v_uid;
  end if;
  if v_order.id is not null then
    v_dest := coalesce(public.ci_phone(p_phone), v_prof.contact_phone, v_prof.phone, public.ci_phone(v_order.customer->>'phone'));
    v_name := trim(coalesce(v_order.customer->>'firstName','') || ' ' || coalesce(v_order.customer->>'lastName',''));
    v_payload := jsonb_build_object('status', v_order.status, 'total', v_order.total, 'lines', v_order.lines, 'shipping', v_order.shipping,
      'address', v_order.address, 'payment', v_order.payment, 'created_at', v_order.created_at, 'cancelled_at', v_order.cancelled_at,
      'cancel_reason', v_order.cancel_reason, 'source', 'compte');
  else
    v_dest := public.ci_phone(p_phone);
    v_name := nullif(left(trim(coalesce(p_payload->>'name','')), 80), '');
    v_payload := coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('source', 'invite');
  end if;
  v_payload := v_payload || jsonb_build_object('motif', v_motif, 'note', left(coalesce(p_payload->>'note',''), 300));
  if v_dest is null then return jsonb_build_object('ok', false, 'error', 'NO_PHONE'); end if;
  select id into v_id from public.whatsapp_requests where order_id = p_order_id and kind = p_kind and status = 'en_attente'
    and payload->>'motif' = v_motif and created_at > now() - interval '10 minutes' limit 1;
  if v_id is not null then return jsonb_build_object('ok', true, 'phone', v_dest, 'duplicate', true); end if;
  if (select count(*) from public.whatsapp_requests where phone = v_dest and created_at > now() - interval '1 hour') >= 10 then
    perform private.log_security('rate_limit_whatsapp', v_uid, 'Plus de 10 demandes en 1 h pour ' || left(v_dest, 9) || '…');
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
  end if;
  insert into public.whatsapp_requests (kind, user_id, phone, customer_name, order_id, payload)
  values (p_kind, v_uid, v_dest, nullif(v_name,''), p_order_id, v_payload);
  return jsonb_build_object('ok', true, 'phone', v_dest);
end $$;

create or replace function public.request_password_reset_whatsapp(p_identifier text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_prof public.profiles; v_dest text; v_recent int;
begin
  -- Plafond global : 30 demandes / 10 min (robots qui testent des milliers de comptes)
  if (select count(*) from public.whatsapp_requests w where w.kind = 'reset_password' and w.created_at > now() - interval '10 minutes') >= 30 then
    perform private.log_security('rate_limit_reset_global', null, 'Trop de demandes de code mot de passe en 10 min');
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
  end if;
  v_uid := public.resolve_account(left(coalesce(p_identifier, ''), 160));
  if v_uid is null then return jsonb_build_object('ok', true); end if; -- réponse neutre
  select * into v_prof from public.profiles where id = v_uid;
  v_dest := coalesce(v_prof.contact_phone, v_prof.phone);
  if v_dest is null then return jsonb_build_object('ok', true, 'no_whatsapp', true); end if;
  select count(*) into v_recent from public.whatsapp_requests where user_id = v_uid and kind = 'reset_password' and created_at > now() - interval '1 hour';
  if v_recent >= 3 then
    perform private.log_security('rate_limit_reset', v_uid, 'Plus de 3 demandes de code en 1 h');
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
  end if;
  update public.whatsapp_requests set status = 'annule', handled_at = now()
   where user_id = v_uid and kind = 'reset_password' and status in ('en_attente','envoye');
  insert into public.whatsapp_requests (kind, user_id, phone, customer_name, payload)
  values ('reset_password', v_uid, v_dest, nullif(trim(coalesce(v_prof.first_name,'') || ' ' || coalesce(v_prof.last_name,'')), ''),
          jsonb_build_object('via', case when position('@' in p_identifier) > 0 then 'email' else 'telephone' end));
  return jsonb_build_object('ok', true);
end $$;

-- Code WhatsApp : on journalise les blocages (5 essais ratés)
create or replace function public.consume_reset_code(p_identifier text, p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid; v_req public.whatsapp_requests;
begin
  v_uid := public.resolve_account(p_identifier);
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'INVALID_CODE'); end if;
  select * into v_req from public.whatsapp_requests
   where user_id = v_uid and kind = 'reset_password' and status = 'envoye' and code_hash is not null
   order by sent_at desc limit 1 for update;
  if v_req.id is null then return jsonb_build_object('ok', false, 'error', 'NO_CODE'); end if;
  if v_req.code_expires_at < now() then return jsonb_build_object('ok', false, 'error', 'EXPIRED'); end if;
  if v_req.attempts >= 5 then return jsonb_build_object('ok', false, 'error', 'TOO_MANY_ATTEMPTS'); end if;
  if extensions.crypt(coalesce(p_code,''), v_req.code_hash) <> v_req.code_hash then
    update public.whatsapp_requests set attempts = attempts + 1 where id = v_req.id;
    if v_req.attempts + 1 >= 5 then perform private.log_security('reset_code_locked', v_uid, '5 codes WhatsApp incorrects : code bloqué'); end if;
    return jsonb_build_object('ok', false, 'error', 'INVALID_CODE', 'left', greatest(0, 4 - v_req.attempts));
  end if;
  update public.whatsapp_requests set status = 'traite', handled_at = now(), code_hash = null where id = v_req.id;
  return jsonb_build_object('ok', true, 'user_id', v_uid);
end $$;
revoke execute on function public.consume_reset_code(text, text) from public, anon, authenticated;

-- ── 9. Actions sensibles du gérant : journalisées ───────────────────────
create or replace function public.admin_set_admin(p_user uuid, p_admin boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user = auth.uid() and not p_admin then raise exception 'Vous ne pouvez pas retirer vos propres droits'; end if;
  if p_admin then insert into public.admins (user_id) values (p_user) on conflict do nothing;
  else delete from public.admins where user_id = p_user; end if;
  perform private.log_security(case when p_admin then 'admin_granted' else 'admin_revoked' end, p_user,
    'Par ' || coalesce(public.short_name(auth.uid()), 'gérant'));
end $$;

create or replace function public.admin_set_client_blocked(p_user uuid, p_blocked boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas bloquer votre propre compte'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then raise exception 'Retirez d’abord les droits gérant de ce compte'; end if;
  update auth.users set banned_until = case when p_blocked then now() + interval '100 years' else null end where id = p_user;
  if p_blocked then delete from auth.sessions where user_id = p_user; end if;
  perform private.log_security(case when p_blocked then 'client_blocked' else 'client_unblocked' end, p_user,
    coalesce(public.short_name(p_user), 'Client') || ' — par ' || coalesce(public.short_name(auth.uid()), 'gérant'));
end $$;

create or replace function public.admin_delete_client(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas supprimer votre propre compte'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then raise exception 'Retirez d’abord les droits gérant de ce compte'; end if;
  v_name := public.short_name(p_user);
  delete from auth.users where id = p_user;
  perform private.log_security('client_deleted', null, coalesce(v_name, 'Client') || ' — par ' || coalesce(public.short_name(auth.uid()), 'gérant'));
end $$;

-- ── 10. Double authentification (2FA) du gérant ─────────────────────────
-- Si le gérant a activé un code (application d'authentification), ses droits
-- ne sont reconnus QUE si la session a été validée avec ce code (niveau aal2).
-- Un mot de passe volé ne suffit donc plus pour entrer dans l'espace gérant.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
     and (coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'))
$$;
