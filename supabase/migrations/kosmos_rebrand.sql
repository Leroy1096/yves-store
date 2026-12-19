-- Kosmos : changement de nom de la boutique (ancienne « YVES STORE »)
-- 1) Le code promo -10 % devient KOSMOS10 (YVES10 n'est plus accepté).
-- 2) Le catalogue de départ est vidé : le gérant ajoute lui-même ses articles
--    depuis l'espace gérant. Les 5 catégories de base sont conservées.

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

  if new.shipping not in ('abidjan', 'interieur', 'retrait') then
    raise exception 'INVALID_SHIPPING' using errcode = 'P0001';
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

  if new.shipping = 'retrait' or v_sub - v_disc >= 50000 then v_ship := 0;
  elsif new.shipping = 'abidjan' then v_ship := 2000;
  else v_ship := 3500;
  end if;

  new.lines := v_lines;
  new.promo_code := v_code;
  new.subtotal := v_sub;
  new.discount := v_disc;
  new.shipping_cost := v_ship;
  new.total := greatest(0, v_sub - v_disc + v_ship);
  return new;
end;
$function$;

-- Catalogue vide (sauvegarde des 32 anciens articles faite avant l'opération)
delete from public.catalog_products;
