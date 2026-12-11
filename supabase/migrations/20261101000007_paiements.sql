-- AUTOZEN · Lot 5 · migration 7 : paiements (indépendants de l'agrégateur)
-- Règles (cahier §8) : notification signée vérifiée côté serveur, idempotente, montant relu en base,
-- jamais celui du navigateur. Le fournisseur (simulateur en local, CinetPay ou autre ensuite) n'est qu'un champ.

create table public.paiements (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  fournisseur text not null check (fournisseur in ('simulateur', 'cinetpay', 'paydunya', 'fedapay')),
  transaction text not null unique,          -- identifiant envoyé au fournisseur et renvoyé dans sa notification
  montant_fcfa integer not null check (montant_fcfa > 0),
  statut text not null default 'initie' check (statut in ('initie', 'reussi', 'echoue', 'a_rembourser')),
  moyen text,                                 -- Orange Money, Wave…, connu à la confirmation
  motif text,
  brut jsonb,                                 -- dernière notification reçue (trace)
  cree_le timestamptz not null default now(),
  confirme_le timestamptz
);
create index on public.paiements (reservation_id);
alter table public.paiements enable row level security;

-- Lecture : le client de la réservation, le propriétaire concerné, l'admin. Aucune écriture directe.
create policy "voir ses paiements" on public.paiements for select to authenticated
  using (reservation_id in (select r.id from public.reservations r
                            where r.client_id in (select public.mes_clients())
                               or r.proprietaire_id in (select public.mes_proprietaires()))
         or (select public.est_admin()));

-- Lance (ou reprend) le paiement d'une réservation du client connecté.
-- Prolonge le blocage des dates de 10 minutes au besoin : le temps de valider sur le téléphone.
create or replace function public.initier_paiement(p_reference text, p_fournisseur text)
returns table (transaction text, montant integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  r public.reservations;
  p public.paiements;
begin
  select * into r from public.reservations
   where reference = p_reference and client_id in (select public.mes_clients())
   for update;
  if not found then raise exception 'Réservation introuvable' using errcode = 'P0002'; end if;
  if r.statut <> 'en_attente_paiement' then raise exception 'Cette réservation n''attend pas de paiement' using errcode = '22023'; end if;
  if r.expire_le is not null and r.expire_le <= now() then raise exception 'Le délai de paiement est dépassé' using errcode = '22023'; end if;

  select * into p from public.paiements where reservation_id = r.id and statut = 'initie' and fournisseur = p_fournisseur
   order by cree_le desc limit 1;
  if not found then
    insert into public.paiements (reservation_id, fournisseur, transaction, montant_fcfa)
    values (r.id, p_fournisseur, 'AZP' || replace(gen_random_uuid()::text, '-', ''), r.montant_total_fcfa)
    returning * into p;
  end if;
  update public.reservations
     set paiement = 'en_attente', expire_le = greatest(expire_le, now() + interval '10 minutes')
   where id = r.id;
  return query select p.transaction, p.montant_fcfa;
end $$;

-- Applique une notification de paiement DÉJÀ AUTHENTIFIÉE par le serveur (signature vérifiée).
-- Idempotente : une même notification reçue deux fois ne fait rien de plus.
-- Rend : 'confirme', 'deja_traite', 'echoue', 'montant_incorrect', 'a_rembourser' ou 'inconnu'.
create or replace function public.confirmer_paiement(p_transaction text, p_reussi boolean, p_montant integer, p_moyen text, p_brut jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  p public.paiements;
  r public.reservations;
begin
  select * into p from public.paiements where transaction = p_transaction for update;
  if not found then return 'inconnu'; end if;
  if p.statut <> 'initie' then return 'deja_traite'; end if;
  select * into r from public.reservations where id = p.reservation_id for update;

  if not p_reussi then
    update public.paiements set statut = 'echoue', brut = p_brut, moyen = p_moyen, confirme_le = now() where id = p.id;
    update public.reservations set paiement = 'echoue' where id = r.id and statut = 'en_attente_paiement';
    return 'echoue';
  end if;
  -- Le montant payé doit être exactement celui enregistré en base
  if p_montant is distinct from p.montant_fcfa then
    update public.paiements set statut = 'a_rembourser', motif = format('Montant reçu %s au lieu de %s', p_montant, p.montant_fcfa), brut = p_brut, moyen = p_moyen, confirme_le = now() where id = p.id;
    return 'montant_incorrect';
  end if;
  -- Réservation expirée entre-temps : on la confirme si les dates sont encore libres, sinon remboursement
  if r.statut = 'expiree' and exists (
       select 1 from public.reservations x
        where x.vehicule_id = r.vehicule_id and x.id <> r.id and x.periode && r.periode
          and public.reservation_occupe(x.statut, x.expire_le)) then
    update public.paiements set statut = 'a_rembourser', motif = 'Dates reprises après expiration du délai', brut = p_brut, moyen = p_moyen, confirme_le = now() where id = p.id;
    return 'a_rembourser';
  end if;
  if r.statut not in ('en_attente_paiement', 'expiree') then
    update public.paiements set statut = 'a_rembourser', motif = 'Réservation plus en attente de paiement (' || r.statut || ')', brut = p_brut, moyen = p_moyen, confirme_le = now() where id = p.id;
    return 'a_rembourser';
  end if;
  update public.paiements set statut = 'reussi', brut = p_brut, moyen = p_moyen, confirme_le = now() where id = p.id;
  update public.reservations set statut = 'confirmee', paiement = 'confirme', moyen_paiement = p_moyen, expire_le = null where id = r.id;
  return 'confirme';
end $$;

revoke execute on function public.initier_paiement(text, text) from public, anon;
grant execute on function public.initier_paiement(text, text) to authenticated;
revoke execute on function public.confirmer_paiement(text, boolean, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.confirmer_paiement(text, boolean, integer, text, jsonb) to service_role;
