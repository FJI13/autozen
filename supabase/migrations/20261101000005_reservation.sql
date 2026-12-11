-- AUTOZEN · Lot 4 · migration 5 : réservation et calcul du prix
-- Règles : CAHIER_DES_CHARGES.md §2.1 et §2.2 ; décisions du porteur : DECISIONS.md « Lot 4 »
-- (jours + heure de remise, 30 minutes pour payer). Le prix n'est JAMAIS fourni par le navigateur :
-- calculer_prix() est la seule source, creer_reservation() l'appelle et enregistre le résultat.

alter table public.reservations
  add column heure_depart time,
  add column heure_retour time,
  add column expire_le timestamptz,            -- fin du délai (paiement 30 min, réponse propriétaire 24 h)
  add column code_promo text references public.codes_promo(code),
  add column details_prix jsonb;               -- lignes du récapitulatif, figées au moment de la réservation

create sequence public.reservations_numero start 20000;

-- Statuts qui occupent le véhicule, en tenant compte des attentes dépassées
create or replace function public.reservation_occupe(p_statut text, p_expire timestamptz)
returns boolean
language sql stable
as $$
  select p_statut in ('confirmee', 'en_cours', 'terminee')
      or (p_statut in ('en_attente_paiement', 'en_attente_proprietaire') and (p_expire is null or p_expire > now()))
$$;

-- Passe en « expiree » les attentes dépassées (pg_cron chaque minute + avant chaque création)
create or replace function public.expirer_reservations(p_vehicule uuid default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare n integer;
begin
  update public.reservations
     set statut = 'expiree'
   where statut in ('en_attente_paiement', 'en_attente_proprietaire')
     and expire_le is not null and expire_le <= now()
     and (p_vehicule is null or vehicule_id = p_vehicule);
  get diagnostics n = row_count;
  return n;
end $$;

-- La disponibilité ignore désormais les attentes dépassées (même avant le passage du nettoyage)
create or replace function public.vehicule_disponible(p_vehicule uuid, p_debut date, p_fin date)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_fin > p_debut
    and exists (select 1 from public.vehicules v where v.id = p_vehicule and v.statut = 'publie')
    and not exists (select 1 from public.reservations r
                    where r.vehicule_id = p_vehicule and r.periode && daterange(p_debut, p_fin, '[)')
                      and public.reservation_occupe(r.statut, r.expire_le))
    and not exists (select 1 from public.indisponibilites i
                    where i.vehicule_id = p_vehicule and i.periode && daterange(p_debut, p_fin, '[)'))
$$;

-- ============================================================
-- Calcul du prix : SEULE source du montant
-- ============================================================
-- p_livraison : null (retrait chez le propriétaire) | 'meme_commune' | 'abidjan' | 'aeroport'
-- p_recuperation : le véhicule est aussi récupéré chez le client en fin de location (mêmes frais)
-- Commission : sur location + chauffeur + hébergement + options − remise ; la livraison va à 100 % au propriétaire.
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

-- ============================================================
-- Création de la réservation (client connecté)
-- ============================================================
create or replace function public.creer_reservation(
  p_vehicule uuid, p_debut date, p_fin date, p_heure_depart time, p_heure_retour time,
  p_chauffeur boolean default false, p_hors_abidjan boolean default false,
  p_options text[] default '{}', p_livraison text default null, p_adresse text default null,
  p_recuperation boolean default false, p_code text default null
)
returns table (reference text, statut text, expire_le timestamptz, total integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  le_client uuid;
  v public.vehicules;
  prix jsonb;
  ref text;
  st text;
  exp timestamptz;
begin
  select c.id into le_client from public.clients c where c.user_id = auth.uid();
  if le_client is null then raise exception 'Seul un compte client peut réserver' using errcode = '42501'; end if;
  select * into v from public.vehicules where id = p_vehicule and vehicules.statut = 'publie';
  if not found then raise exception 'Véhicule introuvable' using errcode = 'P0002'; end if;
  if p_debut < (now() at time zone 'Africa/Abidjan')::date then raise exception 'La date de début est passée' using errcode = '22023'; end if;
  if p_debut > (now() at time zone 'Africa/Abidjan')::date + 365 then raise exception 'Réservation possible jusqu''à un an à l''avance' using errcode = '22023'; end if;
  -- heures de remise : 7 h à 21 h, par pas de 30 minutes
  if p_heure_depart is null or p_heure_retour is null
     or p_heure_depart not between '07:00' and '21:00' or p_heure_retour not between '07:00' and '21:00'
     or extract(minute from p_heure_depart)::int % 30 <> 0 or extract(minute from p_heure_retour)::int % 30 <> 0 then
    raise exception 'Heures de remise entre 7 h et 21 h, par demi-heure' using errcode = '22023';
  end if;
  if p_livraison is not null and char_length(coalesce(trim(p_adresse), '')) < 5 then
    raise exception 'Indiquez l''adresse de livraison' using errcode = '22023';
  end if;

  perform public.expirer_reservations(p_vehicule); -- libère les attentes dépassées de ce véhicule
  prix := public.calculer_prix(p_vehicule, p_debut, p_fin, p_chauffeur, p_hors_abidjan, p_options, p_livraison, p_recuperation, p_code, le_client);

  if v.mode_reservation = 'instantanee' then
    st := 'en_attente_paiement';
    exp := now() + interval '30 minutes';
  else
    st := 'en_attente_proprietaire';
    exp := now() + interval '24 hours';
  end if;
  ref := format('AZ-%s-%s', to_char(now() at time zone 'Africa/Abidjan', 'YYYY'), lpad(nextval('public.reservations_numero')::text, 5, '0'));

  -- La contrainte d'exclusion et le contrôle croisé refusent tout chevauchement (erreur 23P01)
  insert into public.reservations (
    reference, vehicule_id, client_id, debut, fin, heure_depart, heure_retour, avec_chauffeur, options, livraison,
    montant_total_fcfa, commission_fcfa, versement_proprietaire_fcfa, statut, paiement, expire_le, code_promo, details_prix
  ) values (
    ref, p_vehicule, le_client, p_debut, p_fin, p_heure_depart, p_heure_retour, (prix->>'avec_chauffeur')::boolean,
    to_jsonb(coalesce(p_options, '{}')),
    case when p_livraison is null then null else jsonb_build_object('type', p_livraison, 'adresse', trim(p_adresse), 'recuperation', p_recuperation, 'frais_fcfa', (prix->>'livraison')::int) end,
    (prix->>'total')::int, (prix->>'commission')::int, (prix->>'versement_proprietaire')::int,
    st, 'non_commence', exp, nullif(upper(trim(p_code)), ''), prix
  );
  return query select ref, st, exp, (prix->>'total')::int;
end $$;

-- Droits : calcul et création appelables par les comptes connectés uniquement (le site est fermé aux visiteurs)
revoke execute on function public.calculer_prix(uuid, date, date, boolean, boolean, text[], text, boolean, text, uuid) from public, anon;
grant execute on function public.calculer_prix(uuid, date, date, boolean, boolean, text[], text, boolean, text, uuid) to authenticated;
revoke execute on function public.creer_reservation(uuid, date, date, time, time, boolean, boolean, text[], text, text, boolean, text) from public, anon;
grant execute on function public.creer_reservation(uuid, date, date, time, time, boolean, boolean, text[], text, text, boolean, text) to authenticated;
revoke execute on function public.expirer_reservations(uuid) from public, anon, authenticated;

-- Nettoyage automatique chaque minute
create extension if not exists pg_cron;
select cron.schedule('autozen-expirer-reservations', '* * * * *', $$ select public.expirer_reservations() $$);
