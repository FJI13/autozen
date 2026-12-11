-- AUTOZEN · Lot 6 étape 2 · migration 10 : calendrier du propriétaire (indisponibilités)
--
-- 1. Le motif d'une indisponibilité est privé (ex. « usage perso ») : la politique « périodes visibles »
--    le laissait lire par n'importe quel visiteur. Désormais seuls le propriétaire du véhicule et l'admin
--    lisent la table (politique « gérer ses indisponibilités ») ; la disponibilité publique passe par
--    vehicule_disponible(), qui ne répond que oui / non.
-- 2. Règles de saisie, vérifiées en base (l'interface n'est qu'un confort) :
--    pas dans le passé, au plus 1 an de durée, au plus 2 ans à l'avance, motif de 200 caractères au plus.
--    L'admin n'est pas limité (corrections).
-- 3. On ne supprime pas une indisponibilité déjà terminée (historique).

drop policy "périodes visibles" on public.indisponibilites;

create or replace function public.indisponibilite_regles()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select public.est_admin()) then return new; end if;
  if new.debut < current_date then
    raise exception 'Impossible de bloquer une date passée' using errcode = '22023';
  end if;
  if new.fin - new.debut > 366 then
    raise exception 'Une indisponibilité dure au plus un an' using errcode = '22023';
  end if;
  if new.fin > current_date + 731 then
    raise exception 'Les dates doivent être dans les deux prochaines années' using errcode = '22023';
  end if;
  if char_length(coalesce(new.motif, '')) > 200 then
    raise exception 'Motif trop long (200 caractères au plus)' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger indisponibilites_regles before insert or update on public.indisponibilites
  for each row execute function public.indisponibilite_regles();

create or replace function public.indisponibilite_suppression()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.fin <= current_date and not (select public.est_admin()) then
    raise exception 'Une indisponibilité terminée ne peut plus être supprimée' using errcode = '22023';
  end if;
  return old;
end $$;
create trigger indisponibilites_suppression before delete on public.indisponibilites
  for each row execute function public.indisponibilite_suppression();

-- 4. Le contrôle croisé réservation / indisponibilité doit voir TOUTES les lignes, quel que soit l'auteur
--    de l'écriture (sinon il dépendrait de la RLS de l'appelant).
alter function public.controle_chevauchement_croise() security definer;
