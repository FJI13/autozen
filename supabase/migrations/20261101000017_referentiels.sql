-- AUTOZEN · Lot 7 · migration 17 : villes, zones et catégories gérées par l'administrateur
--
-- Périmètre volontairement réduit (ce qui ne peut pas casser une annonce publiée) :
--   - activer / désactiver une ville (une ville désactivée n'est plus proposée au formulaire d'annonce) ;
--   - ajouter une zone (commune) à une ville, ou modifier son nom et ses quartiers ;
--   - modifier les kilomètres inclus par jour d'une catégorie (100 à 1 000).
-- Le chauffeur imposé d'une catégorie n'est PAS modifiable ici : il changerait les annonces déjà publiées.
-- Chaque changement est noté dans journal_admin.

-- Le journal garde l'identifiant tel quel : certains référentiels ont des identifiants texte (« abidjan », « citadine »)
alter table public.journal_admin alter column cible_id type text using cible_id::text;
alter table public.journal_admin drop constraint if exists journal_admin_cible_type_check;
alter table public.journal_admin add constraint journal_admin_cible_type_check
  check (cible_type in ('vehicule', 'justificatif', 'proprietaire', 'reservation', 'versement', 'code_promo', 'referentiel'));

create or replace function public.basculer_ville(p_ville text, p_actif boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.exiger_admin();
  update public.villes set active = p_actif where id = p_ville;
  if not found then raise exception 'Ville inconnue' using errcode = 'P0002'; end if;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), case when p_actif then 'ville_activee' else 'ville_desactivee' end, 'referentiel', p_ville, null);
  return p_ville;
end $$;

create or replace function public.enregistrer_zone(p_ville text, p_id text, p_nom text, p_quartiers text[])
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  nom text := trim(coalesce(p_nom, ''));
  identifiant text := lower(trim(coalesce(p_id, '')));
begin
  perform public.exiger_admin();
  if not exists (select 1 from public.villes where id = p_ville) then raise exception 'Ville inconnue' using errcode = 'P0002'; end if;
  if char_length(nom) < 2 or char_length(nom) > 60 then raise exception 'Nom de la commune : 2 à 60 caractères' using errcode = '22023'; end if;
  if identifiant !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(identifiant) > 60 then
    raise exception 'Identifiant : lettres sans accent, chiffres et tirets (ex. cocody-riviera)' using errcode = '22023';
  end if;
  insert into public.zones (id, ville_id, nom, quartiers, ordre)
  values (identifiant, p_ville, nom, coalesce(p_quartiers, '{}'), (select coalesce(max(ordre), 0) + 1 from public.zones where ville_id = p_ville))
  on conflict (id) do update set nom = excluded.nom, quartiers = excluded.quartiers, ville_id = excluded.ville_id;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'zone_enregistree', 'referentiel', identifiant, p_ville || ' · ' || nom);
  return identifiant;
end $$;

create or replace function public.modifier_km_categorie(p_categorie text, p_km integer)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.exiger_admin();
  if p_km is null or p_km not between 100 and 1000 then raise exception 'Kilomètres inclus : entre 100 et 1 000 par jour' using errcode = '22023'; end if;
  update public.categories set km_inclus_jour = p_km where id = p_categorie;
  if not found then raise exception 'Catégorie inconnue' using errcode = 'P0002'; end if;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'categorie_km_modifie', 'referentiel', p_categorie, p_km || ' km par jour');
  return p_categorie;
end $$;

revoke execute on function public.basculer_ville(text, boolean), public.enregistrer_zone(text, text, text, text[]), public.modifier_km_categorie(text, integer)
  from public, anon;
grant execute on function public.basculer_ville(text, boolean), public.enregistrer_zone(text, text, text, text[]), public.modifier_km_categorie(text, integer)
  to authenticated;
