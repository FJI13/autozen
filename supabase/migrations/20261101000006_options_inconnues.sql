-- AUTOZEN · Lot 4 · migration 6 : une option inconnue est refusée (elle était ignorée en silence)

create or replace function public.calculer_prix(
  p_vehicule uuid, p_debut date, p_fin date,
  p_chauffeur boolean default false, p_hors_abidjan boolean default false,
  p_options text[] default '{}', p_livraison text default null, p_recuperation boolean default false,
  p_code text default null, p_client uuid default null
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.vehicules;
  pf public.plateforme;
  jours integer := p_fin - p_debut;
  semaines integer;
  prix_semaine integer;
  location integer;
  chauffeur integer := 0;
  hebergement integer := 0;
  opts integer := 0;
  lignes jsonb := '[]'::jsonb;
  o record;
  frais integer := 0;
  livraison integer := 0;
  remise integer := 0;
  promo public.codes_promo;
  base integer;
  commission integer;
  total integer;
  avec_chauffeur boolean;
begin
  select * into v from public.vehicules where id = p_vehicule and statut = 'publie';
  if not found then raise exception 'Véhicule introuvable' using errcode = 'P0002'; end if;
  if jours < 1 then raise exception 'La location dure au moins un jour' using errcode = '22023'; end if;
  if jours > 60 then raise exception '60 jours au maximum par réservation' using errcode = '22023'; end if;
  select * into pf from public.plateforme;

  -- Location : tarif semaine par tranche de 7 jours, prix jour pour le reste
  prix_semaine := coalesce(v.prix_semaine_fcfa, round(v.prix_jour_fcfa * 7 * (100 - pf.remise_semaine_pourcent) / 100)::int);
  semaines := jours / 7;
  location := semaines * prix_semaine + (jours % 7) * v.prix_jour_fcfa;
  lignes := lignes || jsonb_build_object('libelle',
    case when semaines > 0 then format('Location %s jours (%s semaine%s + %s jour%s)', jours, semaines, case when semaines > 1 then 's' else '' end, jours % 7, case when jours % 7 > 1 then 's' else '' end)
         else format('Location %s jour%s × %s FCFA', jours, case when jours > 1 then 's' else '' end, v.prix_jour_fcfa) end,
    'montant', location);

  -- Chauffeur : imposé, proposé ou non proposé par le propriétaire
  avec_chauffeur := v.chauffeur_mode = 'obligatoire' or (p_chauffeur and v.chauffeur_mode = 'optionnel');
  if p_chauffeur and v.chauffeur_mode = 'non' then raise exception 'Ce véhicule est proposé sans chauffeur' using errcode = '22023'; end if;
  if avec_chauffeur then
    chauffeur := jours * v.chauffeur_prix_jour_fcfa;
    lignes := lignes || jsonb_build_object('libelle', format('Chauffeur %s jour%s × %s FCFA', jours, case when jours > 1 then 's' else '' end, v.chauffeur_prix_jour_fcfa), 'montant', chauffeur);
    if p_hors_abidjan then
      hebergement := jours * pf.hebergement_chauffeur_nuit_fcfa;
      lignes := lignes || jsonb_build_object('libelle', format('Hébergement du chauffeur hors d''Abidjan, %s nuit%s', jours, case when jours > 1 then 's' else '' end), 'montant', hebergement);
    end if;
  end if;

  -- Options : seulement celles que le propriétaire propose sur ce véhicule
  if exists (select 1 from unnest(coalesce(p_options, '{}')) x where x not in (select id from public.options)) then
    raise exception 'Option inconnue' using errcode = '22023';
  end if;
  for o in select op.* from public.options op where op.id = any(coalesce(p_options, '{}')) loop
    if not (o.id = any(v.options)) then raise exception 'Option non proposée pour ce véhicule : %', o.nom using errcode = '22023'; end if;
    frais := case when o.unite = 'jour' then o.prix_fcfa * jours else o.prix_fcfa end;
    opts := opts + frais;
    lignes := lignes || jsonb_build_object('libelle', o.nom || case when o.unite = 'jour' then format(' (%s jour%s)', jours, case when jours > 1 then 's' else '' end) else '' end, 'montant', frais);
  end loop;

  -- Code promo : actif ; « première réservation » vérifiée sur l'historique du client ; s'applique à la location
  if nullif(trim(p_code), '') is not null then
    select * into promo from public.codes_promo where code = upper(trim(p_code)) and actif;
    if not found then raise exception 'Code promo invalide ou expiré' using errcode = '22023'; end if;
    if promo.condition ilike 'première réservation%' and p_client is not null
       and exists (select 1 from public.reservations r where r.client_id = p_client and r.statut in ('confirmee', 'en_cours', 'terminee')) then
      raise exception 'Ce code est réservé à une première réservation' using errcode = '22023';
    end if;
    remise := round(location * promo.remise_pourcent / 100.0)::int;
    lignes := lignes || jsonb_build_object('libelle', format('Code %s (−%s %% sur la location)', promo.code, promo.remise_pourcent), 'montant', -remise);
  end if;

  -- Livraison : par zone, si le propriétaire la propose ; 100 % pour lui
  if p_livraison is not null then
    if not v.livraison_possible then raise exception 'Livraison non proposée pour ce véhicule' using errcode = '22023'; end if;
    select f.montant_fcfa into frais from public.frais_livraison f where f.id = p_livraison;
    if not found then raise exception 'Zone de livraison inconnue' using errcode = '22023'; end if;
    livraison := frais * case when p_recuperation then 2 else 1 end;
    lignes := lignes || jsonb_build_object('libelle', case when p_recuperation then 'Livraison et récupération' else 'Livraison' end, 'montant', livraison);
  end if;

  base := location + chauffeur + hebergement + opts - remise;
  commission := round(base * pf.commission_pourcent / 100.0)::int;
  total := base + livraison;
  return jsonb_build_object(
    'jours', jours, 'location', location, 'chauffeur', chauffeur, 'hebergement', hebergement, 'options', opts,
    'remise', remise, 'livraison', livraison, 'total', total, 'commission', commission,
    'versement_proprietaire', total - commission, 'avec_chauffeur', avec_chauffeur,
    'caution', v.caution_fcfa, 'lignes', lignes
  );
end $$;
