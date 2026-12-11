-- AUTOZEN · Lot 11 · migration 23 : corrections issues de l'audit (conseillers Supabase, 2026-11-03)
--
-- 1. Sécurité : reservation_occupe() avait un chemin de recherche modifiable par l'appelant. On le fige
--    (la fonction n'utilise que now(), toujours accessible).
-- 2. Performance : index manquants sur quatre clés étrangères (jointures et suppressions en cascade).
-- Les autres avertissements sont voulus et documentés dans DECISIONS.md (fonctions publiques, fonctions
-- réservées à l'admin ou au propriétaire, table tentatives sans politique).

alter function public.reservation_occupe(text, timestamptz) set search_path = '';

create index if not exists favoris_vehicule_id_idx on public.favoris (vehicule_id);
create index if not exists journal_admin_admin_id_idx on public.journal_admin (admin_id);
create index if not exists reservations_code_promo_idx on public.reservations (code_promo);
create index if not exists vehicules_zone_id_idx on public.vehicules (zone_id);
