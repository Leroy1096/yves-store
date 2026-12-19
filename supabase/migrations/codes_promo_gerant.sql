-- Codes promo gérés par le gérant (fin des codes fixes KOSMOS10 / BIENVENUE)
-- • Le gérant crée, active, désactive ou supprime ses codes (Espace gérant → Codes promo).
-- • Les clients ne peuvent PAS lister les codes : ils saisissent seulement celui qu'on leur a donné.
-- • Le serveur recalcule toujours la réduction au moment de la commande.

create table if not exists public.promo_codes (
  code text primary key check (code ~ '^[A-Z0-9]{4,20}$'),
  kind text not null check (kind in ('percent', 'fixed')),
  value int not null check (value > 0 and value <= 1000000),
  min_subtotal int not null default 0 check (min_subtotal >= 0),
  max_discount int check (max_discount is null or max_discount > 0),
  first_order_only boolean not null default false,
  once_per_customer boolean not null default true,
  max_uses int check (max_uses is null or max_uses > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promo_percent_max check (kind <> 'percent' or value <= 90),
  constraint promo_dates check (starts_at is null or ends_at is null or ends_at > starts_at)
);
alter table public.promo_codes enable row level security;
revoke all on public.promo_codes from anon, authenticated;
drop policy if exists promo_admin_read on public.promo_codes;
create policy promo_admin_read on public.promo_codes for select to authenticated using (public.is_admin());

-- Essais de codes (anti-devinette : 10 essais ratés / 10 min par client)
create table if not exists private.promo_attempts (user_id uuid not null, at timestamptz not null default now());
create index if not exists promo_attempts_user_at on private.promo_attempts (user_id, at);
revoke all on private.promo_attempts from anon, authenticated;

-- Calcul de la réduction (utilisé par la commande ET par la vérification du panier)
create or replace function private.promo_eval(p_code text, p_user uuid, p_sub int,
  out o_code text, out o_discount int, out o_error text, out o_label text)
language plpgsql stable security definer set search_path to '' as $function$
declare r public.promo_codes; v_code text := upper(nullif(btrim(coalesce(p_code, '')), ''));
begin
  o_code := null; o_discount := 0; o_error := null; o_label := null;
  if v_code is null then return; end if;
  select * into r from public.promo_codes pc where pc.code = v_code;
  if not found or not r.active or (r.starts_at is not null and now() < r.starts_at) then o_error := 'INVALID'; return; end if;
  if r.ends_at is not null and now() > r.ends_at then o_error := 'EXPIRED'; return; end if;
  if coalesce(p_sub, 0) < r.min_subtotal then o_error := 'MIN|' || r.min_subtotal; return; end if;
  if r.first_order_only and exists (select 1 from public.orders o where o.user_id = p_user and o.status <> 'annulee') then o_error := 'FIRST_ORDER'; return; end if;
  if r.once_per_customer and exists (select 1 from public.orders o where o.user_id = p_user and o.promo_code = r.code and o.status <> 'annulee') then o_error := 'ALREADY_USED'; return; end if;
  if r.max_uses is not null and (select count(*) from public.orders o where o.promo_code = r.code and o.status <> 'annulee') >= r.max_uses then o_error := 'EXHAUSTED'; return; end if;
  o_discount := case when r.kind = 'percent' then round(p_sub * r.value / 100.0)::int else r.value end;
  if r.max_discount is not null then o_discount := least(o_discount, r.max_discount); end if;
  o_discount := greatest(0, least(o_discount, p_sub));
  o_code := r.code;
  o_label := case when r.kind = 'percent' then '-' || r.value || ' %' else '-' || to_char(r.value, 'FM999G999G999') || ' FCFA' end;
end $function$;
revoke all on function private.promo_eval(text, uuid, int) from public, anon, authenticated;

-- Vérification d'un code par le client connecté (aperçu dans le panier)
create or replace function public.check_promo_code(p_code text, p_subtotal int)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid := auth.uid(); e record;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'NOT_AUTH'); end if;
  if (select count(*) from private.promo_attempts a where a.user_id = v_uid and a.at > now() - interval '10 minutes') >= 10 then
    perform private.log_security('rate_limit_promo', v_uid, 'Plus de 10 codes promo erronés en 10 min');
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMIT');
  end if;
  select * into e from private.promo_eval(left(coalesce(p_code, ''), 30), v_uid, greatest(0, least(coalesce(p_subtotal, 0), 100000000)));
  if e.o_code is null then
    insert into private.promo_attempts (user_id) values (v_uid);
    delete from private.promo_attempts a where a.at < now() - interval '1 day';
    return jsonb_build_object('ok', false, 'error', coalesce(e.o_error, 'INVALID'));
  end if;
  return jsonb_build_object('ok', true, 'code', e.o_code, 'discount', e.o_discount, 'label', e.o_label);
end $function$;
revoke all on function public.check_promo_code(text, int) from public, anon;
grant execute on function public.check_promo_code(text, int) to authenticated;

-- Gérant : liste avec nombre d'utilisations
create or replace function public.admin_list_promo_codes()
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(pc) || jsonb_build_object(
      'uses', (select count(*) from public.orders o where o.promo_code = pc.code and o.status <> 'annulee'),
      'total_discount', (select coalesce(sum(o.discount), 0) from public.orders o where o.promo_code = pc.code and o.status <> 'annulee'))
    order by pc.active desc, pc.created_at desc) from public.promo_codes pc), '[]'::jsonb);
end $function$;

-- Gérant : créer / modifier
create or replace function public.admin_save_promo_code(p_code text, p_kind text, p_value int, p_min_subtotal int default 0,
  p_max_discount int default null, p_first_order_only boolean default false, p_once_per_customer boolean default true,
  p_max_uses int default null, p_starts_at timestamptz default null, p_ends_at timestamptz default null,
  p_active boolean default true, p_note text default null, p_is_new boolean default true)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_code text := upper(btrim(coalesce(p_code, ''))); r public.promo_codes;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if v_code !~ '^[A-Z0-9]{4,20}$' then raise exception 'INVALID_CODE' using errcode = 'P0001'; end if;
  if p_kind not in ('percent', 'fixed') then raise exception 'INVALID_KIND' using errcode = 'P0001'; end if;
  if p_value is null or p_value <= 0 or (p_kind = 'percent' and p_value > 90) or p_value > 1000000 then raise exception 'INVALID_VALUE' using errcode = 'P0001'; end if;
  if p_starts_at is not null and p_ends_at is not null and p_ends_at <= p_starts_at then raise exception 'INVALID_DATES' using errcode = 'P0001'; end if;
  if p_is_new and exists (select 1 from public.promo_codes pc where pc.code = v_code) then raise exception 'DUPLICATE_CODE' using errcode = 'P0001'; end if;
  insert into public.promo_codes as pc (code, kind, value, min_subtotal, max_discount, first_order_only, once_per_customer, max_uses, starts_at, ends_at, active, note)
  values (v_code, p_kind, p_value, greatest(0, coalesce(p_min_subtotal, 0)), nullif(p_max_discount, 0), coalesce(p_first_order_only, false),
          coalesce(p_once_per_customer, true), nullif(p_max_uses, 0), p_starts_at, p_ends_at, coalesce(p_active, true), nullif(left(btrim(coalesce(p_note, '')), 200), ''))
  on conflict (code) do update set kind = excluded.kind, value = excluded.value, min_subtotal = excluded.min_subtotal,
    max_discount = excluded.max_discount, first_order_only = excluded.first_order_only, once_per_customer = excluded.once_per_customer,
    max_uses = excluded.max_uses, starts_at = excluded.starts_at, ends_at = excluded.ends_at, active = excluded.active,
    note = excluded.note, updated_at = now()
  returning * into r;
  perform private.log_security('promo_saved', auth.uid(), r.code || case when r.active then ' (actif)' else ' (désactivé)' end);
  return to_jsonb(r);
end $function$;

create or replace function public.admin_set_promo_active(p_code text, p_active boolean)
returns boolean language plpgsql security definer set search_path to '' as $function$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.promo_codes set active = coalesce(p_active, false), updated_at = now() where code = upper(btrim(coalesce(p_code, '')));
  if found then perform private.log_security('promo_saved', auth.uid(), upper(btrim(p_code)) || case when p_active then ' (activé)' else ' (désactivé)' end); end if;
  return found;
end $function$;

create or replace function public.admin_delete_promo_code(p_code text)
returns boolean language plpgsql security definer set search_path to '' as $function$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from public.promo_codes where code = upper(btrim(coalesce(p_code, '')));
  if found then perform private.log_security('promo_deleted', auth.uid(), upper(btrim(p_code))); end if;
  return found;
end $function$;

revoke all on function public.admin_list_promo_codes() from public, anon;
revoke all on function public.admin_save_promo_code(text, text, int, int, int, boolean, boolean, int, timestamptz, timestamptz, boolean, text, boolean) from public, anon;
revoke all on function public.admin_set_promo_active(text, boolean) from public, anon;
revoke all on function public.admin_delete_promo_code(text) from public, anon;
grant execute on function public.admin_list_promo_codes() to authenticated;
grant execute on function public.admin_save_promo_code(text, text, int, int, int, boolean, boolean, int, timestamptz, timestamptz, boolean, text, boolean) to authenticated;
grant execute on function public.admin_set_promo_active(text, boolean) to authenticated;
grant execute on function public.admin_delete_promo_code(text) to authenticated;

-- Commande : la réduction vient UNIQUEMENT des codes créés par le gérant
create or replace function public.orders_before_insert()
returns trigger language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_column
declare
  l jsonb; p record; v_qty int; v_img text; g jsonb; c jsonb; v_pick text; v_opts jsonb; v_delta int; v_found boolean;
  v_lines jsonb := '[]'::jsonb; v_sub int := 0; v_disc int := 0; v_ship int := 0; v_code text; v_pr record;
  v_need record; v_first text; v_last text; v_email text; v_city text;
begin
  new.created_at := now();
  new.status := 'confirmee';
  new.cancelled_at := null;
  new.cancel_reason := null;

  if new.id is null or new.id !~ '^[A-Z]{2}-[A-Z0-9]{4,12}$' then
    raise exception 'INVALID_ORDER_ID' using errcode = 'P0001';
  end if;
  if exists (select 1 from auth.users u where u.id = new.user_id and u.banned_until is not null and u.banned_until > now()) then
    raise exception 'ACCOUNT_BLOCKED' using errcode = 'P0001';
  end if;
  if (select count(*) from public.orders o where o.user_id = new.user_id and o.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  if (select count(*) from public.orders o where o.user_id = new.user_id and o.status = 'confirmee') >= 10 then
    raise exception 'TOO_MANY_PENDING' using errcode = 'P0001';
  end if;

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

  -- Code promo : uniquement les codes créés et activés par le gérant
  if nullif(btrim(coalesce(new.promo_code, '')), '') is not null then
    select * into v_pr from private.promo_eval(left(new.promo_code, 30), new.user_id, v_sub);
    if v_pr.o_code is null then
      raise exception 'PROMO_INVALID|%', coalesce(v_pr.o_error, 'INVALID') using errcode = 'P0001';
    end if;
    v_code := v_pr.o_code; v_disc := v_pr.o_discount;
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
$function$;
