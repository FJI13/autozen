-- AUTOZEN v2 · migration 26 : annulation par le CLIENT, avec le barème de la politique du véhicule
-- Barèmes (table politiques_annulation, validés le 2026-10-27) :
--   flexible : plus de 24 h avant le début 100 %, moins de 24 h 50 %, après le début 0 %
--   modérée  : plus de 5 jours 100 %, entre 5 jours et 24 h 50 %, moins de 24 h 0 %
--   stricte  : plus de 7 jours 50 %, moins de 7 jours 0 %
-- Le pourcentage est TOUJOURS calculé ici (jamais envoyé par le navigateur). Rien d'encaissé (demande en
-- attente, paiement non fait) : annulation sans frais. Une location en cours (clés remises) ne s'annule pas
-- ici : le client passe par l'assistance (litige, lot admin). Même effet sur le paiement que l'annulation admin
-- (migration 14) : un paiement reçu passe « à rembourser », le virement se fait chez l'agrégateur.

-- Pourcentage remboursé selon la politique et le nombre d'heures avant le début de la location
create or replace function public.pourcentage_annulation(p_politique text, p_heures numeric)
returns integer
language sql immutable set search_path = ''
as $$
  select case p_politique
    when 'flexible' then case when p_heures > 24 then 100 when p_heures > 0 then 50 else 0 end
    when 'moderee'  then case when p_heures > 120 then 100 when p_heures > 24 then 50 else 0 end
    when 'stricte'  then case when p_heures > 168 then 50 else 0 end
    else 0 end
$$;

-- Réservation du client connecté (verrouillée), avec la politique et le délai avant le départ
create or replace function public.ma_reservation_annulable(p_reference text)
returns table (id uuid, statut text, paiement text, total integer, politique text, heures numeric)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.statut, r.paiement, r.montant_total_fcfa, v.politique_annulation_id,
         extract(epoch from (((r.debut + coalesce(r.heure_depart, time '09:00'))::timestamp at time zone 'Africa/Abidjan') - now())) / 3600
    from public.reservations r
    join public.vehicules v on v.id = r.vehicule_id
    join public.clients c on c.id = r.client_id
   where r.reference = p_reference and c.user_id = auth.uid()
$$;
revoke execute on function public.ma_reservation_annulable(text) from public, anon, authenticated;

/** Aperçu pour la fenêtre de confirmation : rien n'est modifié. */
create or replace function public.apercu_annulation(p_reference text)
returns table (annulable boolean, pourcentage integer, montant_rembourse integer, deja_paye integer, politique text, raison text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  r record;
  pct integer;
  paye integer;
begin
  select * into r from public.ma_reservation_annulable(p_reference);
  if not found then raise exception 'Réservation introuvable' using errcode = 'P0002'; end if;
  if r.statut not in ('en_attente_proprietaire', 'en_attente_paiement', 'confirmee') then
    return query select false, 0, 0, 0, r.politique,
      case when r.statut = 'en_cours' then 'La location a commencé : contactez l''assistance.' else 'Cette réservation ne peut plus être annulée.' end;
    return;
  end if;
  paye := case when r.paiement = 'confirme' then r.total else 0 end;
  pct := case when paye = 0 then 0 else public.pourcentage_annulation(r.politique, r.heures) end;
  return query select true, pct, round(paye * pct / 100.0)::int, paye, r.politique, null::text;
end $$;
revoke execute on function public.apercu_annulation(text) from public, anon;
grant execute on function public.apercu_annulation(text) to authenticated;

/** Annulation par le client : renvoie le pourcentage et le montant remboursés. */
create or replace function public.annuler_reservation(p_reference text)
returns table (pourcentage integer, montant_rembourse integer)
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  pct integer;
  paye integer;
begin
  select * into r from public.ma_reservation_annulable(p_reference);
  if not found then raise exception 'Réservation introuvable' using errcode = 'P0002'; end if;
  perform 1 from public.reservations where id = r.id for update;
  if r.statut = 'en_cours' then raise exception 'La location a commencé : contactez l''assistance' using errcode = '22023'; end if;
  if r.statut not in ('en_attente_proprietaire', 'en_attente_paiement', 'confirmee') then
    raise exception 'Cette réservation ne peut plus être annulée' using errcode = '22023';
  end if;
  paye := case when r.paiement = 'confirme' then r.total else 0 end;
  pct := case when paye = 0 then 0 else public.pourcentage_annulation(r.politique, r.heures) end;

  update public.reservations set
    statut = 'annulee',
    annulee_par = 'client',
    note = 'Annulée par le client',
    remboursement_pourcent = pct,
    expire_le = null,
    paiement = case
      when paiement <> 'confirme' then paiement
      when pct = 100 then 'rembourse'
      when pct > 0 then 'rembourse_partiel'
      else paiement end
  where id = r.id;
  -- Un paiement déjà reçu passe « à rembourser » tant que le virement n'est pas fait chez l'agrégateur
  if paye > 0 and pct > 0 then
    update public.paiements set statut = 'a_rembourser', motif = 'Remboursement de ' || pct || ' % (annulation par le client)'
     where reservation_id = r.id and statut = 'reussi';
  end if;
  return query select pct, round(paye * pct / 100.0)::int;
end $$;
revoke execute on function public.annuler_reservation(text) from public, anon;
grant execute on function public.annuler_reservation(text) to authenticated;
