-- Inscription : adresse e-mail OBLIGATOIRE (plus de comptes créés avec un numéro de téléphone).
-- Le numéro WhatsApp est ajouté ensuite par le client (Mon compte ou lors de la commande → contact_phone).
-- Le serveur refuse aussi les inscriptions « numéro » faites en contournant le site.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
  if lower(coalesce(new.email, '')) like '%@tel.yvesstore.ci' or coalesce(new.email, '') = '' then
    raise exception 'EMAIL_REQUIRED' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, first_name, last_name, email, phone, signup_method, newsletter)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data->>'first_name', '')), 60),
    left(btrim(coalesce(new.raw_user_meta_data->>'last_name', '')), 60),
    left(lower(new.email), 160),
    null,
    'email',
    coalesce(new.raw_user_meta_data->>'newsletter', '') = 'true'
  );
  return new;
end $function$;
