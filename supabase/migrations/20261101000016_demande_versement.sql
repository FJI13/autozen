-- AUTOZEN · Lot 7 · migration 16 : demande de versement par le propriétaire
--
-- Le propriétaire peut demander le versement de ses locations terminées et payées (même règle que l'admin :
-- une seule fois par location, locations déjà versées exclues). La demande crée un versement « en attente »
-- que l'admin voit dans /admin/versements et vire. On garde la fonction admin, on lui ajoute le cas « propriétaire
-- pour son propre compte ». Le journal note qui a demandé.

create or replace function public.creer_versement(p_proprietaire uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  ids uuid[];
  total integer;
  v_id uuid;
  par_admin boolean := public.est_admin();
begin
  if not par_admin and not (p_proprietaire in (select public.mes_proprietaires())) then
    raise exception 'Réservé à l''administrateur ou au propriétaire concerné' using errcode = '42501';
  end if;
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
    raise exception 'Aucune location terminée et payée à verser pour le moment' using errcode = '22023';
  end if;
  insert into public.versements (proprietaire_id, montant_fcfa, reservations)
  values (p_proprietaire, total, ids) returning id into v_id;
  insert into public.journal_admin (admin_id, action, cible_type, cible_id, motif)
  values (auth.uid(), case when par_admin then 'versement_cree' else 'versement_demande' end, 'versement', v_id,
    cardinality(ids) || ' location(s)' || case when par_admin then '' else ' · demandé par le propriétaire' end);
  return v_id;
end $$;
