-- AUTOZEN · Lot 6 étape 2c · migration 12 : justificatifs des propriétaires (cahier §2, §8 : jamais publics)
--
-- Particulier : pièce d'identité, carte grise, attestation d'assurance. Agence : registre du commerce (RCCM),
-- pièce d'identité du gérant. Fichiers dans le bucket PRIVÉ « justificatifs » (PDF / JPEG / PNG / WebP, 10 Mo),
-- chemin <proprietaire_id>/<fichier>. Lecture uniquement par lien signé temporaire, créé pour le propriétaire
-- concerné ou l'admin. Le propriétaire envoie et retire ses pièces « en attente » ; seul l'admin accepte ou refuse
-- (motif obligatoire, au lot 7).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('justificatifs', 'justificatifs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Fichier rangé directement dans le dossier d'un propriétaire du compte connecté
create or replace function public.mon_dossier_justificatifs(p_nom text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (storage.foldername(p_nom))[1] in (select id::text from public.proprietaires where user_id = auth.uid())
     and array_length(storage.foldername(p_nom), 1) = 1
     and p_nom !~ '\.\.'
$$;
revoke execute on function public.mon_dossier_justificatifs(text) from public, anon;
grant execute on function public.mon_dossier_justificatifs(text) to authenticated;

create policy "justificatifs : envoyer dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'justificatifs' and ((select public.mon_dossier_justificatifs(name)) or (select public.est_admin())));
create policy "justificatifs : lire son dossier" on storage.objects for select to authenticated
  using (bucket_id = 'justificatifs' and ((select public.mon_dossier_justificatifs(name)) or (select public.est_admin())));
create policy "justificatifs : supprimer dans son dossier" on storage.objects for delete to authenticated
  using (bucket_id = 'justificatifs' and ((select public.mon_dossier_justificatifs(name)) or (select public.est_admin())));
-- Pas de remplacement (update) : on retire puis on renvoie

create table public.justificatifs (
  id uuid primary key default gen_random_uuid(),
  proprietaire_id uuid not null references public.proprietaires(id) on delete cascade,
  type text not null check (type in ('piece_identite', 'carte_grise', 'assurance', 'rccm')),
  chemin text not null unique, -- nom de l'objet dans le bucket « justificatifs »
  nom_fichier text not null check (char_length(nom_fichier) between 1 and 160),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'accepte', 'refuse')),
  motif_refus text,
  cree_le timestamptz not null default now(),
  examine_le timestamptz,
  constraint chemin_du_proprietaire check (chemin like proprietaire_id::text || '/%' and chemin !~ '\.\.'),
  constraint refus_motive check (statut <> 'refuse' or char_length(coalesce(trim(motif_refus), '')) >= 3)
);
create index on public.justificatifs (proprietaire_id);
alter table public.justificatifs enable row level security;

create policy "voir ses justificatifs" on public.justificatifs for select to authenticated
  using (proprietaire_id in (select public.mes_proprietaires()) or (select public.est_admin()));
create policy "envoyer ses justificatifs" on public.justificatifs for insert to authenticated
  with check (proprietaire_id in (select public.mes_proprietaires()) or (select public.est_admin()));
create policy "retirer un justificatif en attente" on public.justificatifs for delete to authenticated
  using ((proprietaire_id in (select public.mes_proprietaires()) and statut = 'en_attente') or (select public.est_admin()));
create policy "admin examine" on public.justificatifs for update to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));

-- Un propriétaire n'envoie que les pièces de son type de compte, au plus 3 fichiers par pièce, toujours « en attente »
create or replace function public.justificatif_regles()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  t text;
begin
  if public.est_admin() or coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  new.statut := 'en_attente';
  new.motif_refus := null;
  new.examine_le := null;
  select type into t from public.proprietaires where id = new.proprietaire_id;
  if not (new.type = any (case when t = 'agence' then array['rccm', 'piece_identite'] else array['piece_identite', 'carte_grise', 'assurance'] end)) then
    raise exception 'Ce justificatif ne correspond pas à votre type de compte' using errcode = '22023';
  end if;
  if (select count(*) from public.justificatifs j where j.proprietaire_id = new.proprietaire_id and j.type = new.type) >= 3 then
    raise exception 'Trois fichiers au plus par justificatif : retirez-en un d''abord' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'justificatifs' and o.name = new.chemin) then
    raise exception 'Fichier introuvable : envoyez-le à nouveau' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger justificatifs_regles before insert on public.justificatifs
  for each row execute function public.justificatif_regles();
