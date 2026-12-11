-- AUTOZEN v2 · migration 25 : conditions du conducteur vérifiées EN BASE au moment de réserver
-- Règle validée (2026-10-27, DECISIONS.md) : 21 ans minimum (25 en Prestige), permis depuis 2 ans, lues dans
-- public.plateforme. Jusqu'ici seule la page les contrôlait (contournable). Sans objet quand un chauffeur conduit.
-- Seul ajout à creer_reservation : le bloc « conducteur » après le calcul du prix ; le reste est identique à la
-- version en ligne (relue le 2026-11-05).

create or replace function public.creer_reservation(p_vehicule uuid, p_debut date, p_fin date, p_heure_depart time without time zone, p_heure_retour time without time zone, p_chauffeur boolean default false, p_hors_abidjan boolean default false, p_options text[] default '{}'::text[], p_livraison text default null::text, p_adresse text default null::text, p_recuperation boolean default false, p_code text default null::text)
returns table(reference text, statut text, expire_le timestamp with time zone, total integer)
language plpgsql security definer set search_path to ''
as $function$
#variable_conflict use_column
declare
  le_client uuid;
  v public.vehicules;
  prix jsonb;
  ref text;
  st text;
  exp timestamptz;
  naissance date;
  permis date;
  age_requis int;
  anciennete int;
begin
  select c.id, c.date_naissance, c.permis_depuis into le_client, naissance, permis from public.clients c where c.user_id = auth.uid();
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

  -- Conducteur (migration 25) : seulement si le client conduit lui-même
  if not coalesce((prix->>'avec_chauffeur')::boolean, false) then
    select case when v.categorie_id = 'prestige' then pf.age_minimum_prestige else pf.age_minimum end, pf.anciennete_permis_ans
      into age_requis, anciennete from public.plateforme pf limit 1;
    if naissance is null or permis is null then
      raise exception 'Indiquez la date de naissance et la date du permis du conducteur' using errcode = '22023';
    end if;
    if naissance > p_debut - make_interval(years => age_requis) then
      raise exception 'Le conducteur doit avoir au moins % ans au début de la location', age_requis using errcode = '22023';
    end if;
    if permis > p_debut - make_interval(years => anciennete) then
      raise exception 'Le permis doit avoir au moins % ans au début de la location', anciennete using errcode = '22023';
    end if;
  end if;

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
end $function$;
