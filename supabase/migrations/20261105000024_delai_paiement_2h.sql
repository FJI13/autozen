-- AUTOZEN v2 · migration 24 : délai de paiement après acceptation du propriétaire = 2 h (au lieu de 24 h)
-- Décision du porteur, 2026-11-05 (DECISIONS.md) : 30 min trop court avec le Mobile Money, 24 h bloque le véhicule
-- sans garantie. Inchangés : 24 h pour que le propriétaire réponde à une demande, 30 min pour payer une
-- réservation instantanée (creer_reservation). Seule la ligne « expire_le = now() + interval '2 hours' » change.

create or replace function public.repondre_demande(p_reference text, p_accepter boolean, p_motif text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  r public.reservations;
begin
  select * into r from public.reservations
   where reference = p_reference and proprietaire_id in (select public.mes_proprietaires())
   for update;
  if not found then raise exception 'Demande introuvable' using errcode = 'P0002'; end if;
  if r.statut <> 'en_attente_proprietaire' then raise exception 'Cette demande a déjà été traitée' using errcode = '22023'; end if;
  if r.expire_le is not null and r.expire_le <= now() then raise exception 'Le délai de réponse de 24 h est dépassé' using errcode = '22023'; end if;
  if p_accepter then
    update public.reservations set statut = 'en_attente_paiement', expire_le = now() + interval '2 hours' where id = r.id;
    return 'acceptee';
  end if;
  if char_length(coalesce(trim(p_motif), '')) < 3 then raise exception 'Indiquez le motif du refus' using errcode = '22023'; end if;
  update public.reservations set statut = 'refusee', motif_refus = trim(p_motif), expire_le = null where id = r.id;
  return 'refusee';
end $$;
revoke execute on function public.repondre_demande(text, boolean, text) from public, anon;
grant execute on function public.repondre_demande(text, boolean, text) to authenticated;
