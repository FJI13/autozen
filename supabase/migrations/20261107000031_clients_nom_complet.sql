-- AUTOZEN · migration 31 : prénom et nom complets du client (privés)
-- Le site n'affiche publiquement que « Prénom I. » (nom_affiche). Le profil gardait seulement l'initiale :
-- modifier son nom ne changeait rien de visible. On garde désormais prénom et nom complets.
-- Lecture : le client lui-même, l'admin, et le propriétaire de ses réservations (politiques existantes).
alter table public.clients add column if not exists prenom text check (prenom is null or char_length(trim(prenom)) between 2 and 60);
alter table public.clients add column if not exists nom text check (nom is null or char_length(trim(nom)) between 2 and 60);
update public.clients set prenom = split_part(nom_affiche, ' ', 1) where prenom is null and char_length(split_part(nom_affiche, ' ', 1)) >= 2;
grant update (prenom, nom) on public.clients to authenticated;
