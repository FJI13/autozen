-- AUTOZEN · Lot 2 · migration 1 : schéma, contraintes, RLS
-- Source des règles : CAHIER_DES_CHARGES.md §2 et §8. Montants en FCFA, entiers.
-- Les comptes (Supabase Auth) arrivent au lot 3 : propriétaires et clients ont un user_id facultatif,
-- ce qui permet d'importer les données simulées sans créer de faux comptes.

create extension if not exists btree_gist with schema extensions;

-- ============================================================
-- Référentiels (lecture publique, écriture admin)
-- ============================================================

create table public.plateforme (
  id boolean primary key default true check (id), -- une seule ligne
  nom text not null,
  signature text not null,
  email text not null,
  telephone text not null,
  whatsapp text not null,
  commission_pourcent numeric(5,2) not null check (commission_pourcent between 0 and 50),
  remise_semaine_pourcent numeric(5,2) not null check (remise_semaine_pourcent between 0 and 50),
  age_minimum smallint not null,
  age_minimum_prestige smallint not null,
  anciennete_permis_ans smallint not null,
  km_supplementaire_fcfa integer not null check (km_supplementaire_fcfa >= 0),
  penalite_annulation_proprietaire_pourcent numeric(5,2) not null default 10,
  hebergement_chauffeur_nuit_fcfa integer not null default 10000,
  moyens_paiement text[] not null,
  textes jsonb not null default '{}'::jsonb, -- explications affichées (caution, commission, carburant…)
  modifie_le timestamptz not null default now()
);

create table public.villes (
  id text primary key,
  nom text not null,
  ordre smallint not null default 0,
  active boolean not null default true
);

create table public.zones (
  id text primary key,
  ville_id text not null references public.villes(id) on update cascade,
  nom text not null,
  quartiers text[] not null default '{}',
  ordre smallint not null default 0
);
create index on public.zones (ville_id);

create table public.categories (
  id text primary key,
  nom text not null,
  accroche text not null,
  vitrine text not null,
  ordre smallint not null default 0,
  km_inclus_jour smallint not null default 250,
  chauffeur_impose boolean not null default false
);

create table public.equipements (
  id text primary key,
  nom text not null
);

create table public.options (
  id text primary key,
  nom text not null,
  prix_fcfa integer not null check (prix_fcfa >= 0),
  unite text not null check (unite in ('jour', 'location')),
  note text
);

create table public.politiques_annulation (
  id text primary key,
  nom text not null,
  resume text not null,
  paliers jsonb not null -- [{condition, remboursement_pourcent}]
);

create table public.frais_livraison (
  id text primary key check (id in ('meme_commune', 'abidjan', 'aeroport')),
  nom text not null,
  montant_fcfa integer not null check (montant_fcfa >= 0)
);

-- ============================================================
-- Acteurs
-- ============================================================

-- Administrateurs : permissions fines (cahier §8), rattachés à un compte Auth
create table public.administrateurs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  permissions text[] not null default '{}',
  cree_le timestamptz not null default now()
);

create table public.proprietaires (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  slug text not null unique,
  type text not null check (type in ('particulier', 'agence')),
  nom text not null,
  initiales text not null,
  ville_id text references public.villes(id) on update cascade,
  zone_id text references public.zones(id) on update cascade,
  statut_verification text not null default 'en_attente'
    check (statut_verification in ('en_attente', 'verifie', 'refuse', 'suspendu')),
  motif_refus text,
  justificatifs text[] not null default '{}', -- libellés ; les fichiers iront dans un bucket privé (lot 6)
  membre_depuis date not null default current_date,
  temps_reponse text,
  taux_acceptation_pourcent smallint check (taux_acceptation_pourcent between 0 and 100),
  cree_le timestamptz not null default now()
);
create index on public.proprietaires (zone_id);
create index on public.proprietaires (ville_id);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  nom_affiche text not null, -- « Prénom N. »
  commune text,
  telephone text,
  date_naissance date,
  permis_depuis date,
  cree_le timestamptz not null default now()
);

-- ============================================================
-- Véhicules et disponibilités
-- ============================================================

create table public.vehicules (
  id uuid primary key default gen_random_uuid(),
  ancien_id text unique, -- identifiant des données simulées (v001…), utile à l'import
  slug text not null unique,
  proprietaire_id uuid not null references public.proprietaires(id) on delete restrict,
  statut text not null default 'en_attente'
    check (statut in ('brouillon', 'en_attente', 'publie', 'suspendu', 'refuse')),
  motif_refus text,
  categorie_id text not null references public.categories(id) on update cascade,
  marque text not null,
  modele text not null,
  annee smallint not null check (annee between 1990 and 2100),
  transmission text not null check (transmission in ('manuelle', 'automatique')),
  carburant text not null check (carburant in ('essence', 'diesel', 'hybride', 'electrique')),
  places smallint not null check (places between 1 and 60),
  equipements text[] not null default '{}',
  prix_jour_fcfa integer not null check (prix_jour_fcfa > 0),
  prix_semaine_fcfa integer check (prix_semaine_fcfa > 0),
  caution_fcfa integer not null default 0 check (caution_fcfa >= 0),
  chauffeur_mode text not null default 'non' check (chauffeur_mode in ('non', 'optionnel', 'obligatoire')),
  chauffeur_prix_jour_fcfa integer not null default 0 check (chauffeur_prix_jour_fcfa >= 0),
  km_inclus_jour smallint not null default 250 check (km_inclus_jour > 0),
  mode_reservation text not null default 'sur_demande' check (mode_reservation in ('instantanee', 'sur_demande')),
  politique_annulation_id text not null default 'moderee' references public.politiques_annulation(id),
  ville_id text not null references public.villes(id) on update cascade,
  zone_id text references public.zones(id) on update cascade,
  lieu_recuperation text not null,
  livraison_possible boolean not null default false,
  options text[] not null default '{}',
  photo_principale text not null,
  galerie text[] not null default '{}',
  description text not null default '',
  badges text[] not null default '{}', -- « recommande » est choisi par l'admin ; populaire / récent sont calculés
  mis_en_ligne_le date,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now(),
  constraint chauffeur_prix_coherent check (chauffeur_mode = 'non' or chauffeur_prix_jour_fcfa > 0)
);
create index on public.vehicules (proprietaire_id);
create index on public.vehicules (categorie_id);
create index on public.vehicules (ville_id, zone_id);
create index on public.vehicules (politique_annulation_id);
create index on public.vehicules (statut);

-- Indisponibilités posées par le propriétaire (entretien, usage perso). Période [début, fin) en jours.
create table public.indisponibilites (
  id uuid primary key default gen_random_uuid(),
  vehicule_id uuid not null references public.vehicules(id) on delete cascade,
  debut date not null,
  fin date not null,
  periode daterange generated always as (daterange(debut, fin, '[)')) stored,
  motif text,
  cree_le timestamptz not null default now(),
  check (fin > debut),
  constraint indisponibilites_sans_chevauchement exclude using gist (vehicule_id with =, periode with &&)
);

-- ============================================================
-- Réservations, avis, codes promo
-- ============================================================

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (reference ~ '^AZ-[0-9]{4}-[0-9]{5}$'),
  vehicule_id uuid not null references public.vehicules(id) on delete restrict,
  proprietaire_id uuid not null references public.proprietaires(id) on delete restrict, -- rempli par déclencheur
  client_id uuid not null references public.clients(id) on delete restrict,
  debut date not null,
  fin date not null, -- jour de restitution : la période est [début, fin)
  periode daterange generated always as (daterange(debut, fin, '[)')) stored,
  jours integer generated always as (fin - debut) stored,
  avec_chauffeur boolean not null default false,
  options jsonb not null default '[]'::jsonb,
  livraison jsonb, -- {type, adresse, frais_fcfa} ; frais 100 % propriétaire
  montant_total_fcfa integer not null check (montant_total_fcfa >= 0),
  commission_fcfa integer not null check (commission_fcfa >= 0),
  versement_proprietaire_fcfa integer not null check (versement_proprietaire_fcfa >= 0),
  statut text not null check (statut in (
    'en_attente_proprietaire', 'en_attente_paiement', 'confirmee', 'en_cours',
    'terminee', 'annulee', 'refusee', 'expiree', 'echouee')),
  paiement text not null default 'non_commence' check (paiement in (
    'non_commence', 'en_attente', 'confirme', 'echoue', 'rembourse', 'rembourse_partiel')),
  moyen_paiement text,
  annulee_par text check (annulee_par in ('client', 'proprietaire', 'admin')),
  remboursement_pourcent smallint check (remboursement_pourcent between 0 and 100),
  note text,
  cree_le timestamptz not null default now(),
  check (fin > debut),
  -- Anti double réservation (cahier §8) : jamais deux réservations qui occupent le véhicule sur les mêmes jours
  constraint reservations_sans_chevauchement exclude using gist (vehicule_id with =, periode with &&)
    where (statut in ('en_attente_proprietaire', 'en_attente_paiement', 'confirmee', 'en_cours', 'terminee'))
);
create index on public.reservations (vehicule_id);
create index on public.reservations (proprietaire_id);
create index on public.reservations (client_id);
create index on public.reservations (statut);

create table public.avis (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null unique references public.reservations(id) on delete cascade,
  vehicule_id uuid not null references public.vehicules(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  auteur text not null, -- « Prénom N. »
  initiales text not null,
  commune text,
  note smallint not null check (note between 1 and 5),
  texte text not null check (char_length(texte) between 3 and 1000),
  date date not null default current_date
);
create index on public.avis (vehicule_id);
create index on public.avis (client_id);

create table public.codes_promo (
  code text primary key check (code = upper(code)),
  remise_pourcent smallint not null check (remise_pourcent between 1 and 90),
  condition text,
  actif boolean not null default true
);

-- ============================================================
-- Fonctions et déclencheurs
-- ============================================================

create or replace function public.est_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.administrateurs a where a.user_id = (select auth.uid())) $$;

-- Propriétaires liés au compte connecté (un compte = un propriétaire, mais la fonction reste générale)
create or replace function public.mes_proprietaires()
returns setof uuid
language sql stable security definer set search_path = ''
as $$ select p.id from public.proprietaires p where p.user_id = (select auth.uid()) $$;

create or replace function public.mes_clients()
returns setof uuid
language sql stable security definer set search_path = ''
as $$ select c.id from public.clients c where c.user_id = (select auth.uid()) $$;

-- Le propriétaire de la réservation est toujours celui du véhicule (jamais fourni par le navigateur)
create or replace function public.reservation_proprietaire()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  select v.proprietaire_id into new.proprietaire_id from public.vehicules v where v.id = new.vehicule_id;
  return new;
end $$;
create trigger reservations_proprietaire before insert or update of vehicule_id on public.reservations
  for each row execute function public.reservation_proprietaire();

-- Réservation et indisponibilité ne doivent pas se chevaucher non plus (deux tables : contrôle par déclencheur,
-- avec verrou sur le véhicule pour éviter deux écritures simultanées)
create or replace function public.controle_chevauchement_croise()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  p daterange := daterange(new.debut, new.fin, '[)'); -- la colonne générée « periode » n'est pas encore calculée ici
begin
  perform 1 from public.vehicules v where v.id = new.vehicule_id for update;
  if tg_table_name = 'reservations' then
    if new.statut in ('en_attente_proprietaire', 'en_attente_paiement', 'confirmee', 'en_cours')
       and exists (select 1 from public.indisponibilites i
                   where i.vehicule_id = new.vehicule_id and i.periode && p) then
      raise exception 'Véhicule indisponible sur ces dates' using errcode = '23P01';
    end if;
  else
    if exists (select 1 from public.reservations r
               where r.vehicule_id = new.vehicule_id and r.periode && p
                 and r.statut in ('en_attente_proprietaire', 'en_attente_paiement', 'confirmee', 'en_cours')) then
      raise exception 'Une réservation existe déjà sur ces dates' using errcode = '23P01';
    end if;
  end if;
  return new;
end $$;
create trigger reservations_croise before insert or update of debut, fin, statut, vehicule_id on public.reservations
  for each row execute function public.controle_chevauchement_croise();
create trigger indisponibilites_croise before insert or update of debut, fin, vehicule_id on public.indisponibilites
  for each row execute function public.controle_chevauchement_croise();

-- Un propriétaire ne peut ni publier lui-même, ni se valider : tout changement d'annonce repasse en modération
create or replace function public.vehicule_moderation()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.modifie_le := now();
  if not public.est_admin() and coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' then
      new.statut := case when new.statut = 'brouillon' then 'brouillon' else 'en_attente' end;
      new.badges := '{}';
    elsif new.statut is distinct from old.statut and new.statut not in ('brouillon', 'en_attente') then
      raise exception 'Seul l''administrateur publie, suspend ou refuse une annonce' using errcode = '42501';
    elsif new.badges is distinct from old.badges then
      raise exception 'Les badges sont attribués par l''administrateur' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger vehicules_moderation before insert or update on public.vehicules
  for each row execute function public.vehicule_moderation();

create or replace function public.proprietaire_protege()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not public.est_admin() and coalesce(auth.role(), '') = 'authenticated'
     and (new.statut_verification is distinct from old.statut_verification or new.user_id is distinct from old.user_id) then
    raise exception 'Vérification réservée à l''administrateur' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger proprietaires_protege before update on public.proprietaires
  for each row execute function public.proprietaire_protege();

-- Disponibilité d'un véhicule publié sur [début, fin) : utilisée par la réservation et par Zen (lot 8).
-- Ne révèle rien d'autre qu'un oui / non.
create or replace function public.vehicule_disponible(p_vehicule uuid, p_debut date, p_fin date)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_fin > p_debut
    and exists (select 1 from public.vehicules v where v.id = p_vehicule and v.statut = 'publie')
    and not exists (select 1 from public.reservations r
                    where r.vehicule_id = p_vehicule and r.periode && daterange(p_debut, p_fin, '[)')
                      and r.statut in ('en_attente_proprietaire', 'en_attente_paiement', 'confirmee', 'en_cours'))
    and not exists (select 1 from public.indisponibilites i
                    where i.vehicule_id = p_vehicule and i.periode && daterange(p_debut, p_fin, '[)'))
$$;

-- Compteur public de locations terminées par véhicule (la RLS des réservations cache les lignes aux visiteurs)
create or replace function public.locations_terminees(p_vehicule uuid)
returns integer
language sql stable security definer set search_path = ''
as $$ select count(*)::int from public.reservations r where r.vehicule_id = p_vehicule and r.statut = 'terminee' $$;

-- ============================================================
-- Vue publique du catalogue : chiffres calculés (jamais saisis à la main)
-- ============================================================

create view public.catalogue with (security_invoker = true) as
select
  v.*,
  p.slug as proprietaire_slug,
  p.nom as proprietaire_nom,
  p.type as proprietaire_type,
  a.note_moyenne,
  coalesce(a.nombre_avis, 0) as nombre_avis,
  public.locations_terminees(v.id) as nombre_locations
from public.vehicules v
join public.proprietaires p on p.id = v.proprietaire_id
left join lateral (
  select round(avg(x.note)::numeric, 1) as note_moyenne, count(*)::int as nombre_avis
  from public.avis x where x.vehicule_id = v.id
) a on true;

-- ============================================================
-- RLS : activée partout
-- ============================================================

alter table public.plateforme enable row level security;
alter table public.villes enable row level security;
alter table public.zones enable row level security;
alter table public.categories enable row level security;
alter table public.equipements enable row level security;
alter table public.options enable row level security;
alter table public.politiques_annulation enable row level security;
alter table public.frais_livraison enable row level security;
alter table public.administrateurs enable row level security;
alter table public.proprietaires enable row level security;
alter table public.clients enable row level security;
alter table public.vehicules enable row level security;
alter table public.indisponibilites enable row level security;
alter table public.reservations enable row level security;
alter table public.avis enable row level security;
alter table public.codes_promo enable row level security;

-- Référentiels : tout le monde lit, l'admin écrit
do $$
declare t text;
begin
  foreach t in array array['plateforme', 'villes', 'zones', 'categories', 'equipements', 'options', 'politiques_annulation', 'frais_livraison']
  loop
    execute format('create policy "lecture publique" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "admin écrit" on public.%I for all to authenticated using ((select public.est_admin())) with check ((select public.est_admin()))', t);
  end loop;
end $$;

create policy "admin lit les admins" on public.administrateurs for select to authenticated
  using ((select public.est_admin()) or user_id = (select auth.uid()));

-- Propriétaires : profils vérifiés publics ; chacun voit et modifie le sien ; l'admin tout
create policy "profils vérifiés publics" on public.proprietaires for select to anon
  using (statut_verification = 'verifie');
create policy "profils vérifiés, le sien, ou admin" on public.proprietaires for select to authenticated
  using (statut_verification = 'verifie' or user_id = (select auth.uid()) or (select public.est_admin()));
create policy "devenir propriétaire" on public.proprietaires for insert to authenticated
  with check (user_id = (select auth.uid()) and statut_verification = 'en_attente');
create policy "modifier son profil" on public.proprietaires for update to authenticated
  using (user_id = (select auth.uid()) or (select public.est_admin()))
  with check (user_id = (select auth.uid()) or (select public.est_admin()));

-- Clients : chacun le sien, l'admin tout
create policy "voir son profil client" on public.clients for select to authenticated
  using (user_id = (select auth.uid()) or (select public.est_admin()));
create policy "créer son profil client" on public.clients for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "modifier son profil client" on public.clients for update to authenticated
  using (user_id = (select auth.uid()) or (select public.est_admin()))
  with check (user_id = (select auth.uid()) or (select public.est_admin()));

-- Véhicules : publiés pour tous ; le propriétaire voit et gère les siens (modération par déclencheur) ; admin tout
create policy "annonces publiées" on public.vehicules for select to anon
  using (statut = 'publie');
create policy "annonces publiées, les siennes, ou admin" on public.vehicules for select to authenticated
  using (statut = 'publie' or proprietaire_id in (select public.mes_proprietaires()) or (select public.est_admin()));
create policy "ajouter son véhicule" on public.vehicules for insert to authenticated
  with check (proprietaire_id in (select public.mes_proprietaires()) or (select public.est_admin()));
create policy "modifier son véhicule" on public.vehicules for update to authenticated
  using (proprietaire_id in (select public.mes_proprietaires()) or (select public.est_admin()))
  with check (proprietaire_id in (select public.mes_proprietaires()) or (select public.est_admin()));
create policy "admin supprime" on public.vehicules for delete to authenticated
  using ((select public.est_admin()));

-- Indisponibilités : périodes visibles (calendrier public sans motif côté interface), gérées par le propriétaire
create policy "périodes visibles" on public.indisponibilites for select to anon, authenticated using (true);
create policy "gérer ses indisponibilités" on public.indisponibilites for all to authenticated
  using (vehicule_id in (select v.id from public.vehicules v where v.proprietaire_id in (select public.mes_proprietaires())) or (select public.est_admin()))
  with check (vehicule_id in (select v.id from public.vehicules v where v.proprietaire_id in (select public.mes_proprietaires())) or (select public.est_admin()));

-- Réservations : lues par le client, le propriétaire concerné et l'admin. Aucune écriture directe :
-- création, paiement et changements de statut passeront par le serveur (lots 4 et 5)
create policy "voir ses réservations" on public.reservations for select to authenticated
  using (client_id in (select public.mes_clients())
         or proprietaire_id in (select public.mes_proprietaires())
         or (select public.est_admin()));

-- Avis : publics ; écriture par le serveur après une location terminée (lot 4)
create policy "avis publics" on public.avis for select to anon, authenticated using (true);
create policy "admin modère les avis" on public.avis for delete to authenticated using ((select public.est_admin()));

-- Codes promo : vérifiés par le serveur uniquement, gérés par l'admin
create policy "admin gère les codes" on public.codes_promo for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));

-- Les fonctions SECURITY DEFINER ne sont appelables que là où il faut
revoke execute on function public.est_admin(), public.mes_proprietaires(), public.mes_clients() from public, anon;
grant execute on function public.est_admin(), public.mes_proprietaires(), public.mes_clients() to authenticated;
revoke execute on function public.vehicule_disponible(uuid, date, date), public.locations_terminees(uuid) from public;
grant execute on function public.vehicule_disponible(uuid, date, date), public.locations_terminees(uuid) to anon, authenticated;
revoke execute on function public.reservation_proprietaire(), public.controle_chevauchement_croise(),
  public.vehicule_moderation(), public.proprietaire_protege() from public, anon, authenticated;
