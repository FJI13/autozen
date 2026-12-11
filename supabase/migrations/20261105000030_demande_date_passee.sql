-- AUTOZEN v2 · migration 30 : on ne peut plus ACCEPTER une demande dont la location aurait déjà dû commencer
-- Trouvé en testant /espace : une demande restée sans réponse (début le 31 octobre) pouvait être acceptée le
-- 5 novembre, et le client aurait eu 2 h pour payer une location passée. Le refus reste possible (il libère les dates).
-- Jour courant pris à Abidjan (Africa/Abidjan), comme le barème d'annulation (migration 26).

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
    if r.debut < (now() at time zone 'Africa/Abidjan')::date then
      raise exception 'La date de début est passée : cette demande ne peut plus être acceptée' using errcode = '22023';
    end if;
    update public.reservations set statut = 'en_attente_paiement', expire_le = now() + interval '2 hours' where id = r.id;
    return 'acceptee';
  end if;
  if char_length(coalesce(trim(p_motif), '')) < 3 then raise exception 'Indiquez le motif du refus' using errcode = '22023'; end if;
  update public.reservations set statut = 'refusee', motif_refus = trim(p_motif), expire_le = null where id = r.id;
  return 'refusee';
end $$;
revoke execute on function public.repondre_demande(text, boolean, text) from public, anon;
grant execute on function public.repondre_demande(text, boolean, text) to authenticated;
