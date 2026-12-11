-- AUTOZEN · Lot 7 · migration 19 : demandes d'événements et devis (conciergerie)
--
-- Un événement (mariage, anniversaire, entreprise, tournage…) réunit plusieurs véhicules. L'administrateur (service
-- conciergerie) reçoit la demande, sollicite les agences et envoie un devis (cahier §5). Le client la voit dans
-- son espace (lecture seule) ; le formulaire de demande côté client arrive au lot 9.
-- Transitions autorisées :
--   nouvelle        → devis_envoye   (envoi du devis)
--   devis_envoye    → acceptee | refusee | annulee
--   acceptee        → realisee | annulee
-- Le devis a un montant, un détail et une date de validité (jamais dans le passé).

alter table public.journal_admin drop constraint if exists journal_admin_cible_type_check;
alter table public.journal_admin add constraint journal_admin_cible_type_check
  check (cible_type in ('vehicule', 'justificatif', 'proprietaire', 'reservation', 'versement', 'code_promo', 'referentiel', 'evenement'));

create sequence if not exists public.evenements_seq;

create table public.evenements (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('EV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.evenements_seq')::text, 5, '0')),
  client_id uuid references public.clients(id) on delete set null,
  contact_nom text not null check (char_length(trim(contact_nom)) between 2 and 80),
  contact_telephone text not null check (contact_telephone ~ '^\+225[0-9]{10}$'),
  type text not null check (type in ('mariage', 'anniversaire', 'entreprise', 'tournage', 'autre')),
  date_evenement date not null,
  lieu text not null check (char_length(trim(lieu)) between 3 and 160),
  nombre_vehicules smallint not null check (nombre_vehicules between 1 and 50),
  budget_fcfa integer check (budget_fcfa is null or budget_fcfa > 0),
  besoins text check (char_length(coalesce(besoins, '')) <= 1000),
  statut text not null default 'nouvelle' check (statut in ('nouvelle', 'devis_envoye', 'acceptee', 'refusee', 'realisee', 'annulee')),
  devis_montant_fcfa integer check (devis_montant_fcfa is null or devis_montant_fcfa > 0),
  devis_detail text check (char_length(coalesce(devis_detail, '')) <= 2000),
  devis_valide_jusqu date,
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);
create index on public.evenements (statut);
create index on public.evenements (client_id);
alter table public.evenements enable row level security;
create policy "admin gère les événements" on public.evenements for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));
create policy "client lit ses événements" on public.evenements for select to authenticated
  using (client_id in (select c.id from public.clients c where c.user_id = (select auth.uid())));

create or replace function public.enregistrer_demande_evenement(
  p_nom text, p_telephone text, p_type text, p_date date, p_lieu text,
  p_nombre integer, p_budget integer, p_besoins text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.exiger_admin();
  if p_date is null or p_date < current_date then raise exception 'La date de l''événement doit être à venir' using errcode = '22023'; end if;
  insert into public.evenements (contact_nom, contact_telephone, type, date_evenement, lieu, nombre_vehicules, budget_fcfa, besoins)
  values (trim(p_nom), p_telephone, p_type, p_date, trim(p_lieu), p_nombre, nullif(p_budget, 0), nullif(trim(coalesce(p_besoins, '')), ''))
  returning id into v_id;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'evenement_enregistre', 'evenement', v_id::text, p_type || ' · ' || p_nombre || ' véhicule(s)');
  return v_id;
end $$;

create or replace function public.envoyer_devis(p_evenement uuid, p_montant integer, p_detail text, p_valide_jusqu date)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  e public.evenements;
  detail text := trim(coalesce(p_detail, ''));
begin
  perform public.exiger_admin();
  select * into e from public.evenements where id = p_evenement for update;
  if not found then raise exception 'Événement introuvable' using errcode = 'P0002'; end if;
  if e.statut not in ('nouvelle', 'devis_envoye') then raise exception 'Un devis ne peut plus être envoyé pour cet événement' using errcode = '22023'; end if;
  if p_montant is null or p_montant <= 0 then raise exception 'Montant du devis : supérieur à 0' using errcode = '22023'; end if;
  if char_length(detail) < 3 or char_length(detail) > 2000 then raise exception 'Détaillez le devis (3 à 2000 caractères)' using errcode = '22023'; end if;
  if p_valide_jusqu is null or p_valide_jusqu < current_date then raise exception 'La validité du devis doit être à venir' using errcode = '22023'; end if;
  update public.evenements set statut = 'devis_envoye', devis_montant_fcfa = p_montant, devis_detail = detail,
    devis_valide_jusqu = p_valide_jusqu, modifie_le = now()
   where id = e.id;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'devis_envoye', 'evenement', e.id::text, p_montant || ' FCFA · valable jusqu''au ' || p_valide_jusqu);
  return 'devis_envoye';
end $$;

create or replace function public.changer_statut_evenement(p_evenement uuid, p_statut text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  e public.evenements;
begin
  perform public.exiger_admin();
  select * into e from public.evenements where id = p_evenement for update;
  if not found then raise exception 'Événement introuvable' using errcode = 'P0002'; end if;
  if not (
       (e.statut = 'devis_envoye' and p_statut in ('acceptee', 'refusee', 'annulee'))
    or (e.statut = 'acceptee' and p_statut in ('realisee', 'annulee'))
  ) then
    raise exception 'Changement de statut non autorisé (% vers %)', e.statut, p_statut using errcode = '22023';
  end if;
  update public.evenements set statut = p_statut, modifie_le = now() where id = e.id;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'evenement_' || p_statut, 'evenement', e.id::text, null);
  return p_statut;
end $$;

revoke execute on function public.enregistrer_demande_evenement(text, text, text, date, text, integer, integer, text),
  public.envoyer_devis(uuid, integer, text, date), public.changer_statut_evenement(uuid, text) from public, anon;
grant execute on function public.enregistrer_demande_evenement(text, text, text, date, text, integer, integer, text),
  public.envoyer_devis(uuid, integer, text, date), public.changer_statut_evenement(uuid, text) to authenticated;
