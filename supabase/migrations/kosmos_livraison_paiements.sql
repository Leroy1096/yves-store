-- Kosmos — livraison et paiements
-- 1) Plus de livraison offerte dès 50 000 FCFA ni de tarifs Abidjan / intérieur / retrait :
--    une seule option « livraison » partout en Côte d'Ivoire, frais confirmés par WhatsApp.
-- 2) Moyens de paiement électroniques gérés par le gérant (désactivés par défaut).
--    Le paiement à la livraison reste toujours disponible.

create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  network text not null check (network in ('orange', 'mtn', 'moov', 'wave', 'autre')),
  label text not null check (char_length(btrim(label)) between 2 and 40),
  number text check (number is null or char_length(number) <= 30),
  account_name text check (account_name is null or char_length(account_name) <= 60),
  active boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists payment_methods_label_key on public.payment_methods (lower(label));
alter table public.payment_methods enable row level security;
drop policy if exists payment_methods_read on public.payment_methods;
-- Les clients ne voient que les moyens ACTIVÉS ; le gérant voit tout
create policy payment_methods_read on public.payment_methods for select to anon, authenticated
  using (active or public.is_admin());
revoke insert, update, delete on public.payment_methods from anon, authenticated;

-- Ajouter / modifier / activer un moyen (gérant uniquement)
create or replace function public.admin_save_payment_method(
  p_id uuid, p_network text, p_label text, p_number text, p_account_name text, p_active boolean
) returns public.payment_methods
language plpgsql security definer set search_path to ''
as $$
declare r public.payment_methods;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = 'P0001'; end if;
  if p_network not in ('orange', 'mtn', 'moov', 'wave', 'autre') then raise exception 'INVALID_NETWORK' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_label, ''))) < 2 then raise exception 'INVALID_LABEL' using errcode = 'P0001'; end if;
  if lower(btrim(p_label)) = lower('Paiement à la livraison') then raise exception 'INVALID_LABEL' using errcode = 'P0001'; end if;
  if p_id is null then
    insert into public.payment_methods (network, label, number, account_name, active, sort)
    values (p_network, left(btrim(p_label), 40), left(nullif(btrim(p_number), ''), 30), left(nullif(btrim(p_account_name), ''), 60), coalesce(p_active, false),
            coalesce((select max(sort) + 1 from public.payment_methods), 0))
    returning * into r;
  else
    update public.payment_methods set network = p_network, label = left(btrim(p_label), 40),
      number = left(nullif(btrim(p_number), ''), 30), account_name = left(nullif(btrim(p_account_name), ''), 60),
      active = coalesce(p_active, active), updated_at = now()
    where id = p_id returning * into r;
    if r.id is null then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  end if;
  return r;
exception when unique_violation then
  raise exception 'DUPLICATE_LABEL' using errcode = 'P0001';
end;
$$;

create or replace function public.admin_delete_payment_method(p_id uuid) returns boolean
language plpgsql security definer set search_path to ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = 'P0001'; end if;
  delete from public.payment_methods where id = p_id;
  return found;
end;
$$;

revoke all on function public.admin_save_payment_method(uuid, text, text, text, text, boolean) from public, anon;
revoke all on function public.admin_delete_payment_method(uuid) from public, anon;
grant execute on function public.admin_save_payment_method(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_delete_payment_method(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.orders_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  l jsonb; p record; v_qty int; v_img text; g jsonb; c jsonb; v_pick text; v_opts jsonb; v_delta int; v_found boolean;
  v_lines jsonb := '[]'::jsonb; v_sub int := 0; v_disc int := 0; v_ship int := 0; v_code text;
  v_need record;
begin
  new.created_at := now();
  new.status := 'confirmee';
  new.cancelled_at := null;
  new.cancel_reason := null;

  -- Kosmos : une seule option, livraison partout en Côte d'Ivoire (frais confirmés par WhatsApp)
  if new.shipping is distinct from 'livraison' then
    raise exception 'INVALID_SHIPPING' using errcode = 'P0001';
  end if;
  -- Paiement : à la livraison (toujours) ou un moyen activé par le gérant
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
      raise exception 'PRODUCT_UNAVAILABLE|%', coalesce(p.name, l->>'name', l->>'id') using errcode = 'P0001';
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
  elsif v_code = 'BIENVENUE' and v_sub >= 30000 then
    v_disc := 5000;
  else
    v_code := null; v_disc := 0;
  end if;

  -- Frais de livraison : non calculés en ligne, confirmés par WhatsApp et réglés à la réception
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

revoke truncate, references, trigger on public.payment_methods from anon, authenticated;
