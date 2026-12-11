-- AUTOZEN · Lot 7 · migration 14 : gestion des réservations par l'administrateur
--
-- Transitions autorisées (le reste est refusé) :
--   confirmee            → en_cours    (remise des clés)
--   en_cours             → terminee    (restitution)
--   confirmee | en_cours → annulee     (avec remboursement en % : 0 à 100, cahier §5)
--   en_attente_*         → annulee     (avec remboursement en % : 0 à 100, rien n'a été encaissé)
-- Un remboursement partiel ou total met à jour le paiement affiché au client et dans les finances.
-- Chaque changement est noté dans journal_admin.

alter table public.journal_admin drop constraint if exists journal_admin_cible_type_check;
alter table public.journal_admin add constraint journal_admin_cible_type_check
  check (cible_type in ('vehicule', 'justificatif', 'proprietaire', 'reservation'));

create or replace function public.changer_statut_reservation(
  p_reservation uuid,
  p_statut text,
  p_remboursement_pourcent integer default null,
  p_motif text default null
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  r public.reservations;
  motif text;
  rembourse integer;
begin
  perform public.exiger_admin();
  select * into r from public.reservations where id = p_reservation for update;
  if not found then raise exception 'Réservation introuvable' using errcode = 'P0002'; end if;

  if p_statut = 'en_cours' then
    if r.statut <> 'confirmee' then raise exception 'Seule une réservation confirmée peut passer en cours' using errcode = '22023'; end if;
    update public.reservations set statut = 'en_cours' where id = r.id;
  elsif p_statut = 'terminee' then
    if r.statut <> 'en_cours' then raise exception 'Seule une location en cours peut être terminée' using errcode = '22023'; end if;
    update public.reservations set statut = 'terminee' where id = r.id;
  elsif p_statut = 'annulee' then
    if r.statut not in ('confirmee', 'en_cours', 'en_attente_paiement', 'en_attente_proprietaire') then
      raise exception 'Cette réservation ne peut plus être annulée' using errcode = '22023';
    end if;
    motif := public.motif_requis(p_motif);
    rembourse := coalesce(p_remboursement_pourcent, 0);
    if rembourse not between 0 and 100 then raise exception 'Remboursement : entre 0 et 100 (pourcentage)' using errcode = '22023'; end if;
    update public.reservations set
      statut = 'annulee',
      annulee_par = 'admin',
      note = motif,
      remboursement_pourcent = rembourse,
      paiement = case
        when r.paiement <> 'confirme' then r.paiement
        when rembourse = 100 then 'rembourse'
        when rembourse > 0 then 'rembourse_partiel'
        else r.paiement end
    where id = r.id;
    -- Un paiement déjà reçu passe « à rembourser » tant que le remboursement n'est pas fait
    if r.paiement = 'confirme' and rembourse > 0 then
      update public.paiements set statut = 'a_rembourser', motif = 'Remboursement de ' || rembourse || ' % (annulation admin)'
       where reservation_id = r.id and statut = 'reussi';
    end if;
  else
    raise exception 'Statut inconnu' using errcode = '22023';
  end if;

  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'reservation_' || p_statut, 'reservation', r.id,
    case when p_statut = 'annulee' then motif || ' (' || coalesce(p_remboursement_pourcent, 0) || ' % remboursés)' else null end);
  return p_statut;
end $$;

revoke execute on function public.changer_statut_reservation(uuid, text, integer, text) from public, anon;
grant execute on function public.changer_statut_reservation(uuid, text, integer, text) to authenticated;
