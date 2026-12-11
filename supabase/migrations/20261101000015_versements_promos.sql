-- AUTOZEN · Lot 7 · migration 15 : versements aux propriétaires et codes promo (administrateur)
--
-- Versement : seulement pour une location TERMINÉE, payée (paiement confirmé), qui n'a pas déjà été versée.
-- Un versement regroupe les locations d'UN propriétaire. Il passe « en attente » puis « versé » quand l'admin
-- saisit la référence du virement effectué (le virement lui-même se fait hors de l'application, au lot 5 / CinetPay).
-- Le propriétaire voit ses versements (lecture seule).

alter table public.journal_admin drop constraint if exists journal_admin_cible_type_check;
alter table public.journal_admin add constraint journal_admin_cible_type_check
  check (cible_type in ('vehicule', 'justificatif', 'proprietaire', 'reservation', 'versement', 'code_promo'));

create table public.versements (
  id uuid primary key default gen_random_uuid(),
  proprietaire_id uuid not null references public.proprietaires(id) on delete restrict,
  montant_fcfa integer not null check (montant_fcfa > 0),
  reservations uuid[] not null check (cardinality(reservations) > 0),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'verse')),
  reference_virement text,
  cree_le timestamptz not null default now(),
  verse_le timestamptz,
  constraint verse_avec_reference check (statut <> 'verse' or char_length(coalesce(reference_virement, '')) >= 3)
);
create index on public.versements (proprietaire_id);
-- Une location ne peut être versée qu'une seule fois (contrôle par déclencheur : un index unique ne s'applique pas à un tableau)
create or replace function public.versement_sans_doublon()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if exists (select 1 from public.versements v where v.id <> new.id and v.reservations && new.reservations) then
    raise exception 'Une de ces locations est déjà versée' using errcode = '23P01';
  end if;
  return new;
end $$;
create trigger versements_sans_doublon before insert or update of reservations on public.versements
  for each row execute function public.versement_sans_doublon();
alter table public.versements enable row level security;
create policy "voir ses versements" on public.versements for select to authenticated
  using (proprietaire_id in (select public.mes_proprietaires()) or (select public.est_admin()));
-- Aucune écriture directe : fonctions ci-dessous

create or replace function public.creer_versement(p_proprietaire uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  ids uuid[];
  total integer;
  v_id uuid;
begin
  perform public.exiger_admin();
  perform 1 from public.proprietaires where id = p_proprietaire for update;
  if not found then raise exception 'Propriétaire introuvable' using errcode = 'P0002'; end if;
  select coalesce(array_agg(r.id), '{}'), coalesce(sum(r.versement_proprietaire_fcfa), 0)::int
    into ids, total
  from public.reservations r
  where r.proprietaire_id = p_proprietaire
    and r.statut = 'terminee'
    and r.paiement = 'confirme'
    and not exists (select 1 from public.versements v where r.id = any (v.reservations));
  if cardinality(ids) = 0 or total <= 0 then
    raise exception 'Aucune location terminée et payée à verser pour ce propriétaire' using errcode = '22023';
  end if;
  insert into public.versements (proprietaire_id, montant_fcfa, reservations)
  values (p_proprietaire, total, ids) returning id into v_id;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'versement_cree', 'versement', v_id, cardinality(ids) || ' location(s)');
  return v_id;
end $$;

create or replace function public.marquer_verse(p_versement uuid, p_reference text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  ref text := trim(coalesce(p_reference, ''));
begin
  perform public.exiger_admin();
  if char_length(ref) < 3 then raise exception 'Indiquez la référence du virement (3 caractères au moins)' using errcode = '22023'; end if;
  update public.versements set statut = 'verse', reference_virement = left(ref, 120), verse_le = now()
   where id = p_versement and statut = 'en_attente';
  if not found then raise exception 'Versement introuvable ou déjà versé' using errcode = '22023'; end if;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'versement_effectue', 'versement', p_versement, left(ref, 120));
  return 'verse';
end $$;

-- Codes promo : création et activation / désactivation par l'admin (journalisées)
create or replace function public.enregistrer_code_promo(p_code text, p_remise integer, p_condition text, p_actif boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  c text := upper(trim(coalesce(p_code, '')));
begin
  perform public.exiger_admin();
  if c !~ '^[A-Z0-9]{3,20}$' then raise exception 'Code : 3 à 20 lettres ou chiffres, sans espace' using errcode = '22023'; end if;
  if p_remise is null or p_remise not between 1 and 90 then raise exception 'Remise entre 1 et 90 (pourcentage)' using errcode = '22023'; end if;
  insert into public.codes_promo (code, remise_pourcent, condition, actif) values (c, p_remise, nullif(trim(coalesce(p_condition, '')), ''), coalesce(p_actif, true))
  on conflict (code) do update set remise_pourcent = excluded.remise_pourcent, condition = excluded.condition, actif = excluded.actif;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), 'code_promo_enregistre', 'code_promo', gen_random_uuid(), c || ' · ' || p_remise || ' % · ' || case when coalesce(p_actif, true) then 'actif' else 'inactif' end);
  return c;
end $$;

revoke execute on function public.creer_versement(uuid), public.marquer_verse(uuid, text), public.enregistrer_code_promo(text, integer, text, boolean)
  from public, anon;
grant execute on function public.creer_versement(uuid), public.marquer_verse(uuid, text), public.enregistrer_code_promo(text, integer, text, boolean)
  to authenticated;
