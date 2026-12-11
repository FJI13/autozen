-- AUTOZEN · Lot 2 · migration 2 : conseillers de sécurité Supabase
-- rls_auto_enable() est ajoutée d'office aux nouveaux projets et appelable par tous via /rest/v1/rpc :
-- on la retire de l'API (même traitement que crunchy-food, migration 10).
-- Avertissements ACCEPTÉS (voulus) : vehicule_disponible et locations_terminees (publics : disponibilité,
-- compteur de locations), est_admin / mes_proprietaires / mes_clients (utilisées par la RLS, ne renvoient
-- que les droits du compte connecté).
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
