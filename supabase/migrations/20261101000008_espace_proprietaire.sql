-- AUTOZEN · Lot 6 · migration 8 : réponse du propriétaire aux demandes (réservation « sur demande »)
-- Acceptée → le client a 24 h pour payer (proposition de Claude, DECISIONS.md « Lot 6 ») ; refusée → « refusee ».

alter table public.reservations add column motif_refus text;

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
    update public.reservations set statut = 'en_attente_paiement', expire_le = now() + interval '24 hours' where id = r.id;
    return 'acceptee';
  end if;
  if char_length(coalesce(trim(p_motif), '')) < 3 then raise exception 'Indiquez le motif du refus' using errcode = '22023'; end if;
  update public.reservations set statut = 'refusee', motif_refus = trim(p_motif), expire_le = null where id = r.id;
  return 'refusee';
end $$;
revoke execute on function public.repondre_demande(text, boolean, text) from public, anon;
grant execute on function public.repondre_demande(text, boolean, text) to authenticated;
