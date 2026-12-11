-- AUTOZEN v2 · migration 27 : avis du CLIENT après une location terminée
-- Règles (cahier + maquette v2-compte-v1) : seul le client de la réservation, seulement quand la location est
-- « terminée », un seul avis par réservation (contrainte unique déjà en place sur avis.reservation_id),
-- note de 1 à 5, texte de 20 à 600 caractères. L'auteur affiché (« Prénom N. »), les initiales et la commune
-- viennent du profil EN BASE, jamais du navigateur. La table avis n'a toujours AUCUNE politique d'insertion :
-- cette fonction est le seul chemin d'écriture.

create or replace function public.publier_avis(p_reference text, p_note integer, p_texte text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  t text := btrim(coalesce(p_texte, ''));
  nouvel uuid;
begin
  if p_note is null or p_note not between 1 and 5 then
    raise exception 'Choisissez une note de 1 à 5' using errcode = '22023';
  end if;
  if char_length(t) < 20 then raise exception 'Écrivez au moins 20 caractères' using errcode = '22023'; end if;
  if char_length(t) > 600 then raise exception 'Votre avis dépasse 600 caractères' using errcode = '22023'; end if;

  select res.id, res.statut, res.vehicule_id, c.id as client_id, c.nom_affiche, c.commune
    into r
    from public.reservations res
    join public.clients c on c.id = res.client_id
   where res.reference = p_reference and c.user_id = auth.uid()
   for update of res;
  if not found then raise exception 'Réservation introuvable' using errcode = 'P0002'; end if;
  if r.statut <> 'terminee' then
    raise exception 'Vous pourrez donner votre avis une fois la location terminée' using errcode = '22023';
  end if;
  if exists (select 1 from public.avis where reservation_id = r.id) then
    raise exception 'Vous avez déjà donné votre avis sur cette location' using errcode = '22023';
  end if;

  insert into public.avis (reservation_id, vehicule_id, client_id, auteur, initiales, commune, note, texte)
  values (
    r.id, r.vehicule_id, r.client_id, r.nom_affiche,
    upper(left(split_part(r.nom_affiche, ' ', 1), 1) || left(nullif(split_part(r.nom_affiche, ' ', 2), ''), 1)),
    r.commune, p_note, t)
  returning id into nouvel;
  return nouvel;
end $$;
revoke execute on function public.publier_avis(text, integer, text) from public, anon;
grant execute on function public.publier_avis(text, integer, text) to authenticated;
