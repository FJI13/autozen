-- AUTOZEN v2 · migration 28 : la table proprietaires ne livre plus que ses colonnes PUBLIQUES par l'API
-- Faille (DECISIONS.md, lot 3) : la politique « profils vérifiés publics » laissait un visiteur lire TOUTES les
-- colonnes des propriétaires vérifiés, dont le téléphone, le user_id (compte Auth) et le motif de refus.
-- Correction par droits de COLONNE (les politiques RLS sur les lignes ne changent pas) :
--   - anon et authenticated ne lisent que les colonnes ci-dessous (affichées sur la fiche, l'accueil, le catalogue) ;
--   - une colonne ajoutée plus tard est PRIVÉE par défaut (aucun droit tant qu'on ne l'ajoute pas ici) ;
--   - le propriétaire lit SA fiche complète par mon_profil_proprietaire() ; l'admin passera par le serveur (lot 7).
-- Sans effet sur : la vue catalogue (droits de son propriétaire), les politiques des autres tables (elles passent
-- par mes_proprietaires(), security definer), les écritures (INSERT / UPDATE gardent leurs droits).
-- Conséquence pour le code : ne plus filtrer proprietaires par user_id ou telephone avec le client utilisateur
-- (utiliser mon_profil_proprietaire(), ou le client serveur pour les vérifications d'inscription).

revoke select on public.proprietaires from anon, authenticated;
grant select (id, slug, type, nom, initiales, ville_id, zone_id, statut_verification, membre_depuis,
              temps_reponse, taux_acceptation_pourcent, justificatifs)
  on public.proprietaires to anon, authenticated;

/** Fiche complète du propriétaire connecté (téléphone, statut, motif de refus) : une ligne au plus. */
create or replace function public.mon_profil_proprietaire()
returns setof public.proprietaires
language sql stable security definer set search_path = ''
as $$
  select * from public.proprietaires where user_id = auth.uid() and auth.uid() is not null
$$;
revoke execute on function public.mon_profil_proprietaire() from public, anon;
grant execute on function public.mon_profil_proprietaire() to authenticated;
