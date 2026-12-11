-- AUTOZEN · Lot 9 · migration 22 : signalements du client et du propriétaire
--
-- Un client (sur sa réservation) ou un propriétaire (sur une location de son véhicule) signale un incident.
-- Cela ouvre un litige que l'admin voit dans sa file (/admin/litiges). Seul l'admin le clôt et décide du remboursement.
-- Un seul litige ouvert par réservation : un nouveau signalement est refusé tant que le précédent n'est pas clos.

alter table public.litiges add column ouvert_par text not null default 'admin' check (ouvert_par in ('admin', 'client', 'proprietaire'));

create or replace function public.signaler_incident(p_reservation uuid, p_motif text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_motif text := trim(coalesce(p_motif, ''));
  r public.reservations;
  v_par text;
  v_id uuid;
begin
  if char_length(v_motif) < 10 or char_length(v_motif) > 500 then
    raise exception 'Décrivez le problème (10 à 500 caractères)' using errcode = '22023';
  end if;
  select * into r from public.reservations where id = p_reservation;
  if not found then raise exception 'Réservation introuvable' using errcode = 'P0002'; end if;
  -- Le client de la réservation, ou le propriétaire du véhicule : personne d'autre
  if r.client_id in (select c.id from public.clients c where c.user_id = (select auth.uid())) then
    v_par := 'client';
  elsif r.proprietaire_id in (select public.mes_proprietaires()) then
    v_par := 'proprietaire';
  else
    raise exception 'Vous ne pouvez signaler que vos propres réservations' using errcode = '42501';
  end if;
  if r.statut not in ('confirmee', 'en_cours', 'terminee') then
    raise exception 'Un incident ne se signale que pour une location confirmée, en cours ou terminée' using errcode = '22023';
  end if;
  if exists (select 1 from public.litiges l where l.reservation_id = r.id and l.statut = 'ouvert') then
    raise exception 'Un litige est déjà ouvert pour cette réservation' using errcode = '23505';
  end if;
  insert into public.litiges (reservation_id, motif, ouvert_par) values (r.id, v_motif, v_par) returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.signaler_incident(uuid, text) from public, anon;
grant execute on function public.signaler_incident(uuid, text) to authenticated;
