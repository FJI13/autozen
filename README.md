# AUTOZEN

**Plateforme de location de véhicules en Côte d'Ivoire.**
Les particuliers et les agences publient leurs véhicules, les clients cherchent, réservent et paient en ligne (mobile money simulé, prix en FCFA), et l'administrateur supervise l'ensemble. Un assistant IA répond aux questions à partir des vraies données du site.

- Site en ligne : https://autozen-seven.vercel.app

## Fonctionnalités

- Recherche et filtres de véhicules, fiche détaillée, réservation
- Paiement mobile money (simulé) et calcul automatique de la commission
- Espaces client, propriétaire et administrateur
- Assistant IA connecté à la base de données
- Animations (GSAP, Lenis), site adapté au mobile

## Technologies

Next.js (App Router) · TypeScript · Supabase (PostgreSQL, Auth, Storage, RLS) · Zod · GSAP · Vercel
## Lancer le projet en local

```bash
npm install
cp .env.example .env.local   # puis renseigner les clés Supabase et IA
npm run dev
```

Les clés (Supabase, IA) ne sont jamais dans le dépôt : elles sont définies dans `.env.local` en local et dans les variables d'environnement Vercel en production.

## Auteur

**Fred Jean Isaac TOSSOU** · Étudiant en Licence 3 Génie Informatique, Institut Universitaire d'Abidjan