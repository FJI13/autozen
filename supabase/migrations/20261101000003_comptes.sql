-- AUTOZEN · Lot 3 · migration 3 : comptes
-- Décisions du porteur (DECISIONS.md « Lot 3 ») : inscription séparée, un compte = un seul rôle
-- (client OU propriétaire). Les comptes sont créés par le serveur (inscriptions publiques fermées).

alter table public.proprietaires add column telephone text;
create unique index proprietaires_telephone_unique on public.proprietaires (telephone) where telephone is not null;
create unique index clients_telephone_unique on public.clients (telephone) where telephone is not null;

-- Un compte ne peut pas être à la fois client et propriétaire (contrôle en base, pas seulement dans le formulaire)
create or replace function public.un_seul_role()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  if tg_table_name = 'clients'
     and exists (select 1 from public.proprietaires p where p.user_id = new.user_id) then
    raise exception 'Ce compte est déjà un compte propriétaire' using errcode = '23505';
  end if;
  if tg_table_name = 'proprietaires'
     and exists (select 1 from public.clients c where c.user_id = new.user_id) then
    raise exception 'Ce compte est déjà un compte client' using errcode = '23505';
  end if;
  return new;
end $$;
create trigger clients_un_seul_role before insert or update of user_id on public.clients
  for each row execute function public.un_seul_role();
create trigger proprietaires_un_seul_role before insert or update of user_id on public.proprietaires
  for each row execute function public.un_seul_role();
revoke execute on function public.un_seul_role() from public, anon, authenticated;

-- Rôle du compte connecté : 'admin', 'proprietaire', 'client' ou null (compte sans profil)
create or replace function public.mon_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from public.administrateurs a where a.user_id = (select auth.uid())) then 'admin'
    when exists (select 1 from public.proprietaires p where p.user_id = (select auth.uid())) then 'proprietaire'
    when exists (select 1 from public.clients c where c.user_id = (select auth.uid())) then 'client'
  end
$$;
revoke execute on function public.mon_role() from public, anon;
grant execute on function public.mon_role() to authenticated;
