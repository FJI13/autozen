-- AUTOZEN · Lot 9 · migration 20 : demande de devis d'événement depuis le site (visiteur ou client connecté)
--
-- Le formulaire de /evenements envoie la demande à la conciergerie (évènements suivis par l'admin, migration 19).
-- Garde-fous en base : téléphone +225, date à venir, 3 demandes au plus par téléphone en 24 h (anti-spam),
-- le client connecté est rattaché à sa demande, le visiteur non.

create or replace function public.demander_devis_evenement(
  p_nom text, p_telephone text, p_type text, p_date date, p_lieu text,
  p_nombre integer, p_budget integer, p_besoins text
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_ref text;
  v_client uuid;
begin
  if p_date is null or p_date < current_date or p_date > current_date + 730 then
    raise exception 'La date doit être dans les deux ans à venir' using errcode = '22023';
  end if;
  if (select count(*) from public.evenements e where e.contact_telephone = p_telephone and e.cree_le > now() - interval '24 hours') >= 3 then
    raise exception 'Trop de demandes avec ce numéro aujourd’hui : écrivez-nous sur WhatsApp' using errcode = '22023';
  end if;
  select c.id into v_client from public.clients c where c.user_id = (select auth.uid());
  insert into public.evenements (client_id, contact_nom, contact_telephone, type, date_evenement, lieu, nombre_vehicules, budget_fcfa, besoins)
  values (v_client, trim(p_nom), p_telephone, p_type, p_date, trim(p_lieu), p_nombre, nullif(p_budget, 0), nullif(trim(coalesce(p_besoins, '')), ''))
  returning reference into v_ref;
  return v_ref;
end $$;

revoke execute on function public.demander_devis_evenement(text, text, text, date, text, integer, integer, text) from public;
grant execute on function public.demander_devis_evenement(text, text, text, date, text, integer, integer, text) to anon, authenticated;
