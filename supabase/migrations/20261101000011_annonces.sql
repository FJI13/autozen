-- AUTOZEN · Lot 6 étape 2b · migration 11 : ajout et modification d'annonce par le propriétaire
--
-- 1. Photos dans Supabase Storage, bucket PUBLIC « vehicules » (les photos d'annonce sont faites pour être vues),
--    5 Mo par fichier, JPEG / PNG / WebP. Chemin imposé : <proprietaire_id>/<dossier>/<fichier>. Un propriétaire
--    n'écrit, ne remplace et ne supprime QUE dans son dossier ; l'admin partout.
--    En base, une photo envoyée s'écrit « stockage/<proprietaire_id>/<dossier>/<fichier> » (le site en déduit l'URL).
-- 2. Modération réécrite (remplace celle de la migration 1, qui avait deux trous) :
--    - une annonce SUSPENDUE ne pouvait pas être publiée par le propriétaire, mais il pouvait la remettre
--      « en attente » et la faire revalider en douce : désormais il ne peut plus la modifier du tout ;
--    - une annonce PUBLIÉE modifiée restait publiée sans contrôle : désormais toute modification par le
--      propriétaire la repasse « en attente » (l'admin revalide au lot 7).
--    Le propriétaire ne touche jamais : propriétaire, slug, badges, motif de refus, date de mise en ligne, ancien_id.
-- 3. Photos vérifiées en base : chaque photo est soit une photo déjà présente sur l'annonce, soit un fichier
--    de SON dossier de stockage. 1 à 8 photos ; la photo principale fait partie de la galerie.

-- ------------------------------------------------------------
-- 1. Stockage
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vehicules', 'vehicules', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Dossier de premier niveau = un propriétaire du compte connecté
create or replace function public.mon_dossier_photos(p_nom text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (storage.foldername(p_nom))[1] in (select id::text from public.proprietaires where user_id = auth.uid())
     and array_length(storage.foldername(p_nom), 1) = 2
     and p_nom !~ '\.\.'
$$;
revoke execute on function public.mon_dossier_photos(text) from public, anon;
grant execute on function public.mon_dossier_photos(text) to authenticated;

create policy "photos : envoyer dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'vehicules' and ((select public.mon_dossier_photos(name)) or (select public.est_admin())));
create policy "photos : remplacer dans son dossier" on storage.objects for update to authenticated
  using (bucket_id = 'vehicules' and ((select public.mon_dossier_photos(name)) or (select public.est_admin())))
  with check (bucket_id = 'vehicules' and ((select public.mon_dossier_photos(name)) or (select public.est_admin())));
create policy "photos : supprimer dans son dossier" on storage.objects for delete to authenticated
  using (bucket_id = 'vehicules' and ((select public.mon_dossier_photos(name)) or (select public.est_admin())));
-- Lecture : le bucket est public (URL /object/public/…) ; on ne liste pas le contenu des dossiers des autres
create policy "photos : lister son dossier" on storage.objects for select to authenticated
  using (bucket_id = 'vehicules' and ((select public.mon_dossier_photos(name)) or (select public.est_admin())));

-- ------------------------------------------------------------
-- 2 et 3. Modération et photos
-- ------------------------------------------------------------
create or replace function public.vehicule_moderation()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  dossier text := 'stockage/' || new.proprietaire_id::text || '/';
  anciennes text[] := case when tg_op = 'UPDATE' then array_append(old.galerie, old.photo_principale) else '{}' end;
  p text;
begin
  new.modifie_le := now();
  if public.est_admin() or coalesce(auth.role(), '') <> 'authenticated' then return new; end if;

  if tg_op = 'INSERT' then
    new.statut := case when new.statut = 'brouillon' then 'brouillon' else 'en_attente' end;
    new.badges := '{}';
    new.motif_refus := null;
    new.mis_en_ligne_le := null;
    new.ancien_id := null;
  else
    if old.statut = 'suspendu' then
      raise exception 'Annonce suspendue : contactez AUTOZEN pour la modifier' using errcode = '42501';
    end if;
    if new.statut is distinct from old.statut and new.statut not in ('brouillon', 'en_attente') then
      raise exception 'Seul l''administrateur publie, suspend ou refuse une annonce' using errcode = '42501';
    end if;
    if new.badges is distinct from old.badges then
      raise exception 'Les badges sont attribués par l''administrateur' using errcode = '42501';
    end if;
    new.proprietaire_id := old.proprietaire_id;
    new.slug := old.slug;
    new.ancien_id := old.ancien_id;
    new.mis_en_ligne_le := old.mis_en_ligne_le;
    new.motif_refus := old.motif_refus;
    -- Toute modification repasse en modération (un brouillon reste un brouillon s'il est enregistré comme tel)
    new.statut := case when new.statut = 'brouillon' and old.statut in ('brouillon', 'refuse') then 'brouillon' else 'en_attente' end;
  end if;

  if coalesce(array_length(new.galerie, 1), 0) not between 1 and 8 then
    raise exception 'Ajoutez entre 1 et 8 photos' using errcode = '22023';
  end if;
  if not (new.photo_principale = any (new.galerie)) then
    raise exception 'La photo principale doit faire partie des photos' using errcode = '22023';
  end if;
  foreach p in array new.galerie loop
    if not (p = any (anciennes) or (p like dossier || '%' and p !~ '\.\.')) then
      raise exception 'Photo non autorisée' using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;
