-- AUTOZEN · Lot 9 · migration 21 : favoris du client
--
-- Un client connecté met des véhicules de côté. La lecture et l'écriture ne concernent que SES favoris.
-- Un favori peut viser un véhicule qui n'est plus publié : la page « Mes favoris » ne le montre pas.

create table public.favoris (
  client_id uuid not null references public.clients(id) on delete cascade,
  vehicule_id uuid not null references public.vehicules(id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (client_id, vehicule_id)
);
alter table public.favoris enable row level security;
create policy "favoris : lire les siens" on public.favoris for select to authenticated
  using (client_id in (select c.id from public.clients c where c.user_id = (select auth.uid())));
create policy "favoris : ajouter les siens" on public.favoris for insert to authenticated
  with check (client_id in (select c.id from public.clients c where c.user_id = (select auth.uid())));
create policy "favoris : retirer les siens" on public.favoris for delete to authenticated
  using (client_id in (select c.id from public.clients c where c.user_id = (select auth.uid())));
