-- AUTOZEN · Lot 7 · migration 18 : litiges sur une réservation (file d'attente de l'administrateur)
--
-- Un litige (incident : dégât, retard, carburant, véhicule non conforme…) est ouvert sur une réservation.
-- L'admin le résout en décidant du remboursement au client (0, 50 ou 100 %). Le remboursement suit la même règle
-- que l'annulation : un paiement reçu passe « à rembourser » (le virement réel se fait via l'agrégateur, lot 5).
-- Le client et le propriétaire concerné peuvent lire les litiges de LEURS réservations ; l'écriture est réservée à l'admin.
-- Les signalements venant du client ou du propriétaire viendront avec leurs écrans (lot 9).

create table public.litiges (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  motif text not null check (char_length(trim(motif)) between 3 and 500),
  statut text not null default 'ouvert' check (statut in ('ouvert', 'resolu')),
  remboursement_pourcent smallint check (remboursement_pourcent between 0 and 100),
  decision text check (char_length(decision) <= 500),
  ouvert_le timestamptz not null default now(),
  resolu_le timestamptz,
  constraint resolution_complete check (statut = 'ouvert' or (remboursement_pourcent is not null and decision is not null))
);
create index on public.litiges (reservation_id);
create index on public.litiges (statut);
alter table public.litiges enable row level security;
create policy "admin gère les litiges" on public.litiges for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));
create policy "client et propriétaire lisent leurs litiges" on public.litiges for select to authenticated
  using (reservation_id in (
    select r.id from public.reservations r
    where r.client_id in (select c.id from public.clients c where c.user_id = (select auth.uid()))
       or r.proprietaire_id in (select public.mes_proprietaires())));

create or replace function public.ouvrir_litige(p_reservation uuid, p_motif text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_motif text := trim(coalesce(p_motif, ''));
  v_id uuid;
begin
  perform public.exiger_admin();
  if char_length(v_motif) < 3 or char_length(v_motif) > 500 then raise exception 'Motif : 3 à 500 caractères' using errcode = '22023'; end if;
  if not exists (select 1 from public.reservations where id = p_reservation) then raise exception 'Réservation introuvable' using errcode = 'P0002'; end if;
  insert into public.litiges (reservation_id, motif) values (p_reservation, v_motif) returning id into v_id;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'litige_ouvert', 'reservation', p_reservation::text, v_motif);
  return v_id;
end $$;

create or replace function public.resoudre_litige(p_litige uuid, p_remboursement integer, p_decision text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  l public.litiges;
  r public.reservations;
  v_decision text := trim(coalesce(p_decision, ''));
begin
  perform public.exiger_admin();
  select * into l from public.litiges where id = p_litige for update;
  if not found then raise exception 'Litige introuvable' using errcode = 'P0002'; end if;
  if l.statut <> 'ouvert' then raise exception 'Ce litige est déjà résolu' using errcode = '22023'; end if;
  if p_remboursement is null or p_remboursement not between 0 and 100 then
    raise exception 'Remboursement : entre 0 et 100 (pourcentage)' using errcode = '22023';
  end if;
  if char_length(v_decision) < 3 or char_length(v_decision) > 500 then raise exception 'Décrivez la décision (3 à 500 caractères)' using errcode = '22023'; end if;

  select * into r from public.reservations where id = l.reservation_id for update;
  update public.litiges set statut = 'resolu', remboursement_pourcent = p_remboursement, decision = v_decision, resolu_le = now() where id = l.id;
  -- Remboursement : même effet que l'annulation admin (migration 14)
  if r.paiement = 'confirme' and p_remboursement > 0 then
    update public.reservations set
      paiement = case when p_remboursement = 100 then 'rembourse' else 'rembourse_partiel' end,
      remboursement_pourcent = greatest(coalesce(remboursement_pourcent, 0), p_remboursement)
     where id = r.id;
    update public.paiements set statut = 'a_rembourser', motif = 'Litige : remboursement de ' || p_remboursement || ' %'
     where reservation_id = r.id and statut = 'reussi';
  end if;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'litige_resolu', 'reservation', r.id::text, p_remboursement || ' % remboursés · ' || v_decision);
  return 'resolu';
end $$;

revoke execute on function public.ouvrir_litige(uuid, text), public.resoudre_litige(uuid, integer, text) from public, anon;
grant execute on function public.ouvrir_litige(uuid, text), public.resoudre_litige(uuid, integer, text) to authenticated;
