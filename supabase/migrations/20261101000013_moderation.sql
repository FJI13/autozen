-- AUTOZEN · Lot 7 · migration 13 : modération par l'administrateur (annonces, justificatifs, propriétaires)
--
-- Toutes les décisions passent par des fonctions réservées à l'admin, qui écrivent dans le journal des
-- opérations (cahier §8). Refuser ou suspendre exige un motif (montré au propriétaire).
-- Règles :
--   - une annonce n'est publiée que si son propriétaire est VÉRIFIÉ ;
--   - suspendre un propriétaire suspend aussi ses annonces publiées ; le revérifier ne les republie pas
--     (l'admin les republie une par une, en connaissance de cause).

create table public.journal_admin (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users(id) on delete set null,
  action text not null,
  cible_type text not null check (cible_type in ('vehicule', 'justificatif', 'proprietaire')),
  cible_id uuid not null,
  motif text,
  cree_le timestamptz not null default now()
);
create index on public.journal_admin (cible_type, cible_id);
alter table public.journal_admin enable row level security;
create policy "admin lit le journal" on public.journal_admin for select to authenticated using ((select public.est_admin()));
-- Aucune écriture directe : seules les fonctions ci-dessous écrivent

create or replace function public.exiger_admin()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.est_admin() then raise exception 'Réservé à l''administrateur' using errcode = '42501'; end if;
end $$;

create or replace function public.motif_requis(p_motif text)
returns text
language plpgsql immutable set search_path = ''
as $$
begin
  if char_length(coalesce(trim(p_motif), '')) < 3 then raise exception 'Indiquez un motif (3 caractères au moins)' using errcode = '22023'; end if;
  return left(trim(p_motif), 300);
end $$;

-- Annonce : publier, refuser, suspendre
create or replace function public.moderer_annonce(p_vehicule uuid, p_decision text, p_motif text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v public.vehicules;
  verif text;
  motif text;
begin
  perform public.exiger_admin();
  select * into v from public.vehicules where id = p_vehicule for update;
  if not found then raise exception 'Annonce introuvable' using errcode = 'P0002'; end if;
  if p_decision = 'publier' then
    select statut_verification into verif from public.proprietaires where id = v.proprietaire_id;
    if verif <> 'verifie' then raise exception 'Vérifiez d''abord le propriétaire (justificatifs)' using errcode = '22023'; end if;
    update public.vehicules set statut = 'publie', motif_refus = null, mis_en_ligne_le = coalesce(mis_en_ligne_le, current_date) where id = v.id;
  elsif p_decision in ('refuser', 'suspendre') then
    motif := public.motif_requis(p_motif);
    update public.vehicules set statut = case when p_decision = 'refuser' then 'refuse' else 'suspendu' end, motif_refus = motif where id = v.id;
  else
    raise exception 'Décision inconnue' using errcode = '22023';
  end if;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif) values (auth.uid(), 'annonce_' || p_decision, 'vehicule', v.id, motif);
  return p_decision;
end $$;

-- Justificatif : accepter ou refuser
create or replace function public.examiner_justificatif(p_justificatif uuid, p_accepter boolean, p_motif text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  motif text := case when p_accepter then null else public.motif_requis(p_motif) end;
begin
  perform public.exiger_admin();
  update public.justificatifs set statut = case when p_accepter then 'accepte' else 'refuse' end, motif_refus = motif, examine_le = now()
   where id = p_justificatif;
  if not found then raise exception 'Justificatif introuvable' using errcode = 'P0002'; end if;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), case when p_accepter then 'justificatif_accepte' else 'justificatif_refuse' end, 'justificatif', p_justificatif, motif);
  return case when p_accepter then 'accepte' else 'refuse' end;
end $$;

-- Propriétaire : vérifier, refuser, suspendre
create or replace function public.decider_proprietaire(p_proprietaire uuid, p_decision text, p_motif text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  motif text;
begin
  perform public.exiger_admin();
  perform 1 from public.proprietaires where id = p_proprietaire for update;
  if not found then raise exception 'Propriétaire introuvable' using errcode = 'P0002'; end if;
  if p_decision = 'verifier' then
    update public.proprietaires set statut_verification = 'verifie', motif_refus = null where id = p_proprietaire;
  elsif p_decision in ('refuser', 'suspendre') then
    motif := public.motif_requis(p_motif);
    update public.proprietaires set statut_verification = case when p_decision = 'refuser' then 'refuse' else 'suspendu' end, motif_refus = motif
     where id = p_proprietaire;
    if p_decision = 'suspendre' then
      update public.vehicules set statut = 'suspendu', motif_refus = 'Compte propriétaire suspendu : ' || motif
       where proprietaire_id = p_proprietaire and statut = 'publie';
    end if;
  else
    raise exception 'Décision inconnue' using errcode = '22023';
  end if;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif) values (auth.uid(), 'proprietaire_' || p_decision, 'proprietaire', p_proprietaire, motif);
  return p_decision;
end $$;

revoke execute on function public.exiger_admin(), public.moderer_annonce(uuid, text, text),
  public.examiner_justificatif(uuid, boolean, text), public.decider_proprietaire(uuid, text, text) from public, anon;
grant execute on function public.exiger_admin(), public.moderer_annonce(uuid, text, text),
  public.examiner_justificatif(uuid, boolean, text), public.decider_proprietaire(uuid, text, text) to authenticated;
