-- AUTOZEN · Lot 3 · migration 4 : limitation des tentatives (connexion, inscription, mot de passe)
-- Compteur en base (et non en mémoire du serveur) : il reste juste avec plusieurs instances Vercel.
-- Appelé uniquement par le serveur avec la clé secrète ; aucune politique RLS : ni anon ni authenticated n'y accèdent.

create table public.tentatives (
  id bigint generated always as identity primary key,
  cle text not null,             -- ex. « connexion:ip:1.2.3.4 », « connexion:email:a@b.ci »
  cree_le timestamptz not null default now()
);
create index tentatives_cle_date on public.tentatives (cle, cree_le desc);
alter table public.tentatives enable row level security;

-- Enregistre une tentative et dit si elle est permise (au plus p_max sur les p_fenetre dernières secondes).
-- Nettoie au passage les traces de plus d'un jour.
create or replace function public.tentative_permise(p_cle text, p_max integer, p_fenetre integer)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.tentatives where cree_le < now() - interval '1 day';
  select count(*) into n from public.tentatives
    where cle = p_cle and cree_le > now() - make_interval(secs => p_fenetre);
  if n >= p_max then
    return false;
  end if;
  insert into public.tentatives (cle) values (p_cle);
  return true;
end $$;
revoke execute on function public.tentative_permise(text, integer, integer) from public, anon, authenticated;
grant execute on function public.tentative_permise(text, integer, integer) to service_role;
