-- AUTOZEN v2 · migration 29 : historique des clients pour l'espace propriétaire
-- La maquette v2-proprio-v1 aide le propriétaire à décider (« 3 locations terminées sur AUTOZEN » ou
-- « Première location sur AUTOZEN »). Le propriétaire ne voit que SES réservations (RLS) : cette fonction
-- renvoie seulement un NOMBRE, et seulement pour les clients qui ont une réservation chez lui.

create or replace function public.historique_clients()
returns table (client_id uuid, locations_terminees integer)
language sql stable security definer set search_path = ''
as $$
  select c.client_id, (select count(*)::int from public.reservations x where x.client_id = c.client_id and x.statut = 'terminee')
    from (select distinct r.client_id from public.reservations r
           where r.proprietaire_id in (select public.mes_proprietaires())) c
$$;
revoke execute on function public.historique_clients() from public, anon;
grant execute on function public.historique_clients() to authenticated;
