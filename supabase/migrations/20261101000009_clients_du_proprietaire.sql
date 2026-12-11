-- AUTOZEN · Lot 6 · migration 9 : un propriétaire voit les clients qui ont réservé UN DE SES véhicules
-- (nom pour les demandes, téléphone affiché par l'interface seulement une fois la réservation confirmée)
create policy "le propriétaire voit ses clients" on public.clients for select to authenticated
  using (id in (select r.client_id from public.reservations r where r.proprietaire_id in (select public.mes_proprietaires())));
