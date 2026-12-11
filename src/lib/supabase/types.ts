export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      administrateurs: {
        Row: {
          cree_le: string
          permissions: string[]
          user_id: string
        }
        Insert: {
          cree_le?: string
          permissions?: string[]
          user_id: string
        }
        Update: {
          cree_le?: string
          permissions?: string[]
          user_id?: string
        }
        Relationships: []
      }
      avis: {
        Row: {
          auteur: string
          client_id: string
          commune: string | null
          date: string
          id: string
          initiales: string
          note: number
          reservation_id: string
          texte: string
          vehicule_id: string
        }
        Insert: {
          auteur: string
          client_id: string
          commune?: string | null
          date?: string
          id?: string
          initiales: string
          note: number
          reservation_id: string
          texte: string
          vehicule_id: string
        }
        Update: {
          auteur?: string
          client_id?: string
          commune?: string | null
          date?: string
          id?: string
          initiales?: string
          note?: number
          reservation_id?: string
          texte?: string
          vehicule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "avis_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avis_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avis_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avis_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "vehicules"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          accroche: string
          chauffeur_impose: boolean
          id: string
          km_inclus_jour: number
          nom: string
          ordre: number
          vitrine: string
        }
        Insert: {
          accroche: string
          chauffeur_impose?: boolean
          id: string
          km_inclus_jour?: number
          nom: string
          ordre?: number
          vitrine: string
        }
        Update: {
          accroche?: string
          chauffeur_impose?: boolean
          id?: string
          km_inclus_jour?: number
          nom?: string
          ordre?: number
          vitrine?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          commune: string | null
          cree_le: string
          date_naissance: string | null
          id: string
          nom: string | null
          nom_affiche: string
          permis_depuis: string | null
          prenom: string | null
          telephone: string | null
          user_id: string | null
        }
        Insert: {
          commune?: string | null
          cree_le?: string
          date_naissance?: string | null
          id?: string
          nom?: string | null
          nom_affiche: string
          permis_depuis?: string | null
          prenom?: string | null
          telephone?: string | null
          user_id?: string | null
        }
        Update: {
          commune?: string | null
          cree_le?: string
          date_naissance?: string | null
          id?: string
          nom?: string | null
          nom_affiche?: string
          permis_depuis?: string | null
          prenom?: string | null
          telephone?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      codes_promo: {
        Row: {
          actif: boolean
          code: string
          condition: string | null
          remise_pourcent: number
        }
        Insert: {
          actif?: boolean
          code: string
          condition?: string | null
          remise_pourcent: number
        }
        Update: {
          actif?: boolean
          code?: string
          condition?: string | null
          remise_pourcent?: number
        }
        Relationships: []
      }
      equipements: {
        Row: {
          id: string
          nom: string
        }
        Insert: {
          id: string
          nom: string
        }
        Update: {
          id?: string
          nom?: string
        }
        Relationships: []
      }
      evenements: {
        Row: {
          besoins: string | null
          budget_fcfa: number | null
          client_id: string | null
          contact_nom: string
          contact_telephone: string
          cree_le: string
          date_evenement: string
          devis_detail: string | null
          devis_montant_fcfa: number | null
          devis_valide_jusqu: string | null
          id: string
          lieu: string
          modifie_le: string
          nombre_vehicules: number
          reference: string
          statut: string
          type: string
        }
        Insert: {
          besoins?: string | null
          budget_fcfa?: number | null
          client_id?: string | null
          contact_nom: string
          contact_telephone: string
          cree_le?: string
          date_evenement: string
          devis_detail?: string | null
          devis_montant_fcfa?: number | null
          devis_valide_jusqu?: string | null
          id?: string
          lieu: string
          modifie_le?: string
          nombre_vehicules: number
          reference?: string
          statut?: string
          type: string
        }
        Update: {
          besoins?: string | null
          budget_fcfa?: number | null
          client_id?: string | null
          contact_nom?: string
          contact_telephone?: string
          cree_le?: string
          date_evenement?: string
          devis_detail?: string | null
          devis_montant_fcfa?: number | null
          devis_valide_jusqu?: string | null
          id?: string
          lieu?: string
          modifie_le?: string
          nombre_vehicules?: number
          reference?: string
          statut?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "evenements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      favoris: {
        Row: {
          client_id: string
          cree_le: string
          vehicule_id: string
        }
        Insert: {
          client_id: string
          cree_le?: string
          vehicule_id: string
        }
        Update: {
          client_id?: string
          cree_le?: string
          vehicule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favoris_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favoris_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favoris_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "vehicules"
            referencedColumns: ["id"]
          },
        ]
      }
      frais_livraison: {
        Row: {
          id: string
          montant_fcfa: number
          nom: string
        }
        Insert: {
          id: string
          montant_fcfa: number
          nom: string
        }
        Update: {
          id?: string
          montant_fcfa?: number
          nom?: string
        }
        Relationships: []
      }
      indisponibilites: {
        Row: {
          cree_le: string
          debut: string
          fin: string
          id: string
          motif: string | null
          periode: unknown
          vehicule_id: string
        }
        Insert: {
          cree_le?: string
          debut: string
          fin: string
          id?: string
          motif?: string | null
          periode?: unknown
          vehicule_id: string
        }
        Update: {
          cree_le?: string
          debut?: string
          fin?: string
          id?: string
          motif?: string | null
          periode?: unknown
          vehicule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "indisponibilites_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "indisponibilites_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "vehicules"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_admin: {
        Row: {
          action: string
          admin_id: string | null
          cible_id: string
          cible_type: string
          cree_le: string
          id: number
          motif: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          cible_id: string
          cible_type: string
          cree_le?: string
          id?: never
          motif?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          cible_id?: string
          cible_type?: string
          cree_le?: string
          id?: never
          motif?: string | null
        }
        Relationships: []
      }
      justificatifs: {
        Row: {
          chemin: string
          cree_le: string
          examine_le: string | null
          id: string
          motif_refus: string | null
          nom_fichier: string
          proprietaire_id: string
          statut: string
          type: string
        }
        Insert: {
          chemin: string
          cree_le?: string
          examine_le?: string | null
          id?: string
          motif_refus?: string | null
          nom_fichier: string
          proprietaire_id: string
          statut?: string
          type: string
        }
        Update: {
          chemin?: string
          cree_le?: string
          examine_le?: string | null
          id?: string
          motif_refus?: string | null
          nom_fichier?: string
          proprietaire_id?: string
          statut?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "justificatifs_proprietaire_id_fkey"
            columns: ["proprietaire_id"]
            isOneToOne: false
            referencedRelation: "proprietaires"
            referencedColumns: ["id"]
          },
        ]
      }
      litiges: {
        Row: {
          decision: string | null
          id: string
          motif: string
          ouvert_le: string
          ouvert_par: string
          remboursement_pourcent: number | null
          reservation_id: string
          resolu_le: string | null
          statut: string
        }
        Insert: {
          decision?: string | null
          id?: string
          motif: string
          ouvert_le?: string
          ouvert_par?: string
          remboursement_pourcent?: number | null
          reservation_id: string
          resolu_le?: string | null
          statut?: string
        }
        Update: {
          decision?: string | null
          id?: string
          motif?: string
          ouvert_le?: string
          ouvert_par?: string
          remboursement_pourcent?: number | null
          reservation_id?: string
          resolu_le?: string | null
          statut?: string
        }
        Relationships: [
          {
            foreignKeyName: "litiges_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      options: {
        Row: {
          id: string
          nom: string
          note: string | null
          prix_fcfa: number
          unite: string
        }
        Insert: {
          id: string
          nom: string
          note?: string | null
          prix_fcfa: number
          unite: string
        }
        Update: {
          id?: string
          nom?: string
          note?: string | null
          prix_fcfa?: number
          unite?: string
        }
        Relationships: []
      }
      paiements: {
        Row: {
          brut: Json | null
          confirme_le: string | null
          cree_le: string
          fournisseur: string
          id: string
          montant_fcfa: number
          motif: string | null
          moyen: string | null
          reservation_id: string
          statut: string
          transaction: string
        }
        Insert: {
          brut?: Json | null
          confirme_le?: string | null
          cree_le?: string
          fournisseur: string
          id?: string
          montant_fcfa: number
          motif?: string | null
          moyen?: string | null
          reservation_id: string
          statut?: string
          transaction: string
        }
        Update: {
          brut?: Json | null
          confirme_le?: string | null
          cree_le?: string
          fournisseur?: string
          id?: string
          montant_fcfa?: number
          motif?: string | null
          moyen?: string | null
          reservation_id?: string
          statut?: string
          transaction?: string
        }
        Relationships: [
          {
            foreignKeyName: "paiements_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      plateforme: {
        Row: {
          age_minimum: number
          age_minimum_prestige: number
          anciennete_permis_ans: number
          commission_pourcent: number
          email: string
          hebergement_chauffeur_nuit_fcfa: number
          id: boolean
          km_supplementaire_fcfa: number
          modifie_le: string
          moyens_paiement: string[]
          nom: string
          penalite_annulation_proprietaire_pourcent: number
          remise_semaine_pourcent: number
          signature: string
          telephone: string
          textes: Json
          whatsapp: string
        }
        Insert: {
          age_minimum: number
          age_minimum_prestige: number
          anciennete_permis_ans: number
          commission_pourcent: number
          email: string
          hebergement_chauffeur_nuit_fcfa?: number
          id?: boolean
          km_supplementaire_fcfa: number
          modifie_le?: string
          moyens_paiement: string[]
          nom: string
          penalite_annulation_proprietaire_pourcent?: number
          remise_semaine_pourcent: number
          signature: string
          telephone: string
          textes?: Json
          whatsapp: string
        }
        Update: {
          age_minimum?: number
          age_minimum_prestige?: number
          anciennete_permis_ans?: number
          commission_pourcent?: number
          email?: string
          hebergement_chauffeur_nuit_fcfa?: number
          id?: boolean
          km_supplementaire_fcfa?: number
          modifie_le?: string
          moyens_paiement?: string[]
          nom?: string
          penalite_annulation_proprietaire_pourcent?: number
          remise_semaine_pourcent?: number
          signature?: string
          telephone?: string
          textes?: Json
          whatsapp?: string
        }
        Relationships: []
      }
      politiques_annulation: {
        Row: {
          id: string
          nom: string
          paliers: Json
          resume: string
        }
        Insert: {
          id: string
          nom: string
          paliers: Json
          resume: string
        }
        Update: {
          id?: string
          nom?: string
          paliers?: Json
          resume?: string
        }
        Relationships: []
      }
      proprietaires: {
        Row: {
          cree_le: string
          id: string
          initiales: string
          justificatifs: string[]
          membre_depuis: string
          motif_refus: string | null
          nom: string
          slug: string
          statut_verification: string
          taux_acceptation_pourcent: number | null
          telephone: string | null
          temps_reponse: string | null
          type: string
          user_id: string | null
          ville_id: string | null
          zone_id: string | null
        }
        Insert: {
          cree_le?: string
          id?: string
          initiales: string
          justificatifs?: string[]
          membre_depuis?: string
          motif_refus?: string | null
          nom: string
          slug: string
          statut_verification?: string
          taux_acceptation_pourcent?: number | null
          telephone?: string | null
          temps_reponse?: string | null
          type: string
          user_id?: string | null
          ville_id?: string | null
          zone_id?: string | null
        }
        Update: {
          cree_le?: string
          id?: string
          initiales?: string
          justificatifs?: string[]
          membre_depuis?: string
          motif_refus?: string | null
          nom?: string
          slug?: string
          statut_verification?: string
          taux_acceptation_pourcent?: number | null
          telephone?: string | null
          temps_reponse?: string | null
          type?: string
          user_id?: string | null
          ville_id?: string | null
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proprietaires_ville_id_fkey"
            columns: ["ville_id"]
            isOneToOne: false
            referencedRelation: "villes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proprietaires_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          annulee_par: string | null
          avec_chauffeur: boolean
          client_id: string
          code_promo: string | null
          commission_fcfa: number
          cree_le: string
          debut: string
          details_prix: Json | null
          expire_le: string | null
          fin: string
          heure_depart: string | null
          heure_retour: string | null
          id: string
          jours: number | null
          livraison: Json | null
          montant_total_fcfa: number
          motif_refus: string | null
          moyen_paiement: string | null
          note: string | null
          options: Json
          paiement: string
          periode: unknown
          proprietaire_id: string
          reference: string
          remboursement_pourcent: number | null
          statut: string
          vehicule_id: string
          versement_proprietaire_fcfa: number
        }
        Insert: {
          annulee_par?: string | null
          avec_chauffeur?: boolean
          client_id: string
          code_promo?: string | null
          commission_fcfa: number
          cree_le?: string
          debut: string
          details_prix?: Json | null
          expire_le?: string | null
          fin: string
          heure_depart?: string | null
          heure_retour?: string | null
          id?: string
          jours?: number | null
          livraison?: Json | null
          montant_total_fcfa: number
          motif_refus?: string | null
          moyen_paiement?: string | null
          note?: string | null
          options?: Json
          paiement?: string
          periode?: unknown
          proprietaire_id: string
          reference: string
          remboursement_pourcent?: number | null
          statut: string
          vehicule_id: string
          versement_proprietaire_fcfa: number
        }
        Update: {
          annulee_par?: string | null
          avec_chauffeur?: boolean
          client_id?: string
          code_promo?: string | null
          commission_fcfa?: number
          cree_le?: string
          debut?: string
          details_prix?: Json | null
          expire_le?: string | null
          fin?: string
          heure_depart?: string | null
          heure_retour?: string | null
          id?: string
          jours?: number | null
          livraison?: Json | null
          montant_total_fcfa?: number
          motif_refus?: string | null
          moyen_paiement?: string | null
          note?: string | null
          options?: Json
          paiement?: string
          periode?: unknown
          proprietaire_id?: string
          reference?: string
          remboursement_pourcent?: number | null
          statut?: string
          vehicule_id?: string
          versement_proprietaire_fcfa?: number
        }
        Relationships: [
          {
            foreignKeyName: "reservations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_code_promo_fkey"
            columns: ["code_promo"]
            isOneToOne: false
            referencedRelation: "codes_promo"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "reservations_proprietaire_id_fkey"
            columns: ["proprietaire_id"]
            isOneToOne: false
            referencedRelation: "proprietaires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "catalogue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicule_id_fkey"
            columns: ["vehicule_id"]
            isOneToOne: false
            referencedRelation: "vehicules"
            referencedColumns: ["id"]
          },
        ]
      }
      tentatives: {
        Row: {
          cle: string
          cree_le: string
          id: number
        }
        Insert: {
          cle: string
          cree_le?: string
          id?: never
        }
        Update: {
          cle?: string
          cree_le?: string
          id?: never
        }
        Relationships: []
      }
      vehicules: {
        Row: {
          ancien_id: string | null
          annee: number
          badges: string[]
          carburant: string
          categorie_id: string
          caution_fcfa: number
          chauffeur_mode: string
          chauffeur_prix_jour_fcfa: number
          cree_le: string
          description: string
          equipements: string[]
          galerie: string[]
          id: string
          km_inclus_jour: number
          lieu_recuperation: string
          livraison_possible: boolean
          marque: string
          mis_en_ligne_le: string | null
          mode_reservation: string
          modele: string
          modifie_le: string
          motif_refus: string | null
          options: string[]
          photo_principale: string
          places: number
          politique_annulation_id: string
          prix_jour_fcfa: number
          prix_semaine_fcfa: number | null
          proprietaire_id: string
          slug: string
          statut: string
          transmission: string
          ville_id: string
          zone_id: string | null
        }
        Insert: {
          ancien_id?: string | null
          annee: number
          badges?: string[]
          carburant: string
          categorie_id: string
          caution_fcfa?: number
          chauffeur_mode?: string
          chauffeur_prix_jour_fcfa?: number
          cree_le?: string
          description?: string
          equipements?: string[]
          galerie?: string[]
          id?: string
          km_inclus_jour?: number
          lieu_recuperation: string
          livraison_possible?: boolean
          marque: string
          mis_en_ligne_le?: string | null
          mode_reservation?: string
          modele: string
          modifie_le?: string
          motif_refus?: string | null
          options?: string[]
          photo_principale: string
          places: number
          politique_annulation_id?: string
          prix_jour_fcfa: number
          prix_semaine_fcfa?: number | null
          proprietaire_id: string
          slug: string
          statut?: string
          transmission: string
          ville_id: string
          zone_id?: string | null
        }
        Update: {
          ancien_id?: string | null
          annee?: number
          badges?: string[]
          carburant?: string
          categorie_id?: string
          caution_fcfa?: number
          chauffeur_mode?: string
          chauffeur_prix_jour_fcfa?: number
          cree_le?: string
          description?: string
          equipements?: string[]
          galerie?: string[]
          id?: string
          km_inclus_jour?: number
          lieu_recuperation?: string
          livraison_possible?: boolean
          marque?: string
          mis_en_ligne_le?: string | null
          mode_reservation?: string
          modele?: string
          modifie_le?: string
          motif_refus?: string | null
          options?: string[]
          photo_principale?: string
          places?: number
          politique_annulation_id?: string
          prix_jour_fcfa?: number
          prix_semaine_fcfa?: number | null
          proprietaire_id?: string
          slug?: string
          statut?: string
          transmission?: string
          ville_id?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicules_categorie_id_fkey"
            columns: ["categorie_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_politique_annulation_id_fkey"
            columns: ["politique_annulation_id"]
            isOneToOne: false
            referencedRelation: "politiques_annulation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_proprietaire_id_fkey"
            columns: ["proprietaire_id"]
            isOneToOne: false
            referencedRelation: "proprietaires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_ville_id_fkey"
            columns: ["ville_id"]
            isOneToOne: false
            referencedRelation: "villes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      versements: {
        Row: {
          cree_le: string
          id: string
          montant_fcfa: number
          proprietaire_id: string
          reference_virement: string | null
          reservations: string[]
          statut: string
          verse_le: string | null
        }
        Insert: {
          cree_le?: string
          id?: string
          montant_fcfa: number
          proprietaire_id: string
          reference_virement?: string | null
          reservations: string[]
          statut?: string
          verse_le?: string | null
        }
        Update: {
          cree_le?: string
          id?: string
          montant_fcfa?: number
          proprietaire_id?: string
          reference_virement?: string | null
          reservations?: string[]
          statut?: string
          verse_le?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "versements_proprietaire_id_fkey"
            columns: ["proprietaire_id"]
            isOneToOne: false
            referencedRelation: "proprietaires"
            referencedColumns: ["id"]
          },
        ]
      }
      villes: {
        Row: {
          active: boolean
          id: string
          nom: string
          ordre: number
        }
        Insert: {
          active?: boolean
          id: string
          nom: string
          ordre?: number
        }
        Update: {
          active?: boolean
          id?: string
          nom?: string
          ordre?: number
        }
        Relationships: []
      }
      zones: {
        Row: {
          id: string
          nom: string
          ordre: number
          quartiers: string[]
          ville_id: string
        }
        Insert: {
          id: string
          nom: string
          ordre?: number
          quartiers?: string[]
          ville_id: string
        }
        Update: {
          id?: string
          nom?: string
          ordre?: number
          quartiers?: string[]
          ville_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "zones_ville_id_fkey"
            columns: ["ville_id"]
            isOneToOne: false
            referencedRelation: "villes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      catalogue: {
        Row: {
          ancien_id: string | null
          annee: number | null
          badges: string[] | null
          carburant: string | null
          categorie_id: string | null
          caution_fcfa: number | null
          chauffeur_mode: string | null
          chauffeur_prix_jour_fcfa: number | null
          cree_le: string | null
          description: string | null
          equipements: string[] | null
          galerie: string[] | null
          id: string | null
          km_inclus_jour: number | null
          lieu_recuperation: string | null
          livraison_possible: boolean | null
          marque: string | null
          mis_en_ligne_le: string | null
          mode_reservation: string | null
          modele: string | null
          modifie_le: string | null
          motif_refus: string | null
          nombre_avis: number | null
          nombre_locations: number | null
          note_moyenne: number | null
          options: string[] | null
          photo_principale: string | null
          places: number | null
          politique_annulation_id: string | null
          prix_jour_fcfa: number | null
          prix_semaine_fcfa: number | null
          proprietaire_id: string | null
          proprietaire_nom: string | null
          proprietaire_slug: string | null
          proprietaire_type: string | null
          slug: string | null
          statut: string | null
          transmission: string | null
          ville_id: string | null
          zone_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicules_categorie_id_fkey"
            columns: ["categorie_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_politique_annulation_id_fkey"
            columns: ["politique_annulation_id"]
            isOneToOne: false
            referencedRelation: "politiques_annulation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_proprietaire_id_fkey"
            columns: ["proprietaire_id"]
            isOneToOne: false
            referencedRelation: "proprietaires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_ville_id_fkey"
            columns: ["ville_id"]
            isOneToOne: false
            referencedRelation: "villes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicules_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      annuler_reservation: {
        Args: { p_reference: string }
        Returns: {
          montant_rembourse: number
          pourcentage: number
        }[]
      }
      apercu_annulation: {
        Args: { p_reference: string }
        Returns: {
          annulable: boolean
          deja_paye: number
          montant_rembourse: number
          politique: string
          pourcentage: number
          raison: string
        }[]
      }
      basculer_ville: {
        Args: { p_actif: boolean; p_ville: string }
        Returns: string
      }
      calculer_prix: {
        Args: {
          p_chauffeur?: boolean
          p_client?: string
          p_code?: string
          p_debut: string
          p_fin: string
          p_hors_abidjan?: boolean
          p_livraison?: string
          p_options?: string[]
          p_recuperation?: boolean
          p_vehicule: string
        }
        Returns: Json
      }
      changer_statut_evenement: {
        Args: { p_evenement: string; p_statut: string }
        Returns: string
      }
      changer_statut_reservation: {
        Args: {
          p_motif?: string
          p_remboursement_pourcent?: number
          p_reservation: string
          p_statut: string
        }
        Returns: string
      }
      confirmer_paiement: {
        Args: {
          p_brut: Json
          p_montant: number
          p_moyen: string
          p_reussi: boolean
          p_transaction: string
        }
        Returns: string
      }
      creer_reservation: {
        Args: {
          p_adresse?: string
          p_chauffeur?: boolean
          p_code?: string
          p_debut: string
          p_fin: string
          p_heure_depart: string
          p_heure_retour: string
          p_hors_abidjan?: boolean
          p_livraison?: string
          p_options?: string[]
          p_recuperation?: boolean
          p_vehicule: string
        }
        Returns: {
          expire_le: string
          reference: string
          statut: string
          total: number
        }[]
      }
      creer_versement: { Args: { p_proprietaire: string }; Returns: string }
      decider_proprietaire: {
        Args: { p_decision: string; p_motif?: string; p_proprietaire: string }
        Returns: string
      }
      demander_devis_evenement: {
        Args: {
          p_besoins: string
          p_budget: number
          p_date: string
          p_lieu: string
          p_nom: string
          p_nombre: number
          p_telephone: string
          p_type: string
        }
        Returns: string
      }
      enregistrer_code_promo: {
        Args: {
          p_actif: boolean
          p_code: string
          p_condition: string
          p_remise: number
        }
        Returns: string
      }
      enregistrer_demande_evenement: {
        Args: {
          p_besoins: string
          p_budget: number
          p_date: string
          p_lieu: string
          p_nom: string
          p_nombre: number
          p_telephone: string
          p_type: string
        }
        Returns: string
      }
      enregistrer_zone: {
        Args: {
          p_id: string
          p_nom: string
          p_quartiers: string[]
          p_ville: string
        }
        Returns: string
      }
      envoyer_devis: {
        Args: {
          p_detail: string
          p_evenement: string
          p_montant: number
          p_valide_jusqu: string
        }
        Returns: string
      }
      est_admin: { Args: never; Returns: boolean }
      examiner_justificatif: {
        Args: { p_accepter: boolean; p_justificatif: string; p_motif?: string }
        Returns: string
      }
      exiger_admin: { Args: never; Returns: undefined }
      expirer_reservations: { Args: { p_vehicule?: string }; Returns: number }
      historique_clients: {
        Args: never
        Returns: {
          client_id: string
          locations_terminees: number
        }[]
      }
      initier_paiement: {
        Args: { p_fournisseur: string; p_reference: string }
        Returns: {
          montant: number
          transaction: string
        }[]
      }
      locations_terminees: { Args: { p_vehicule: string }; Returns: number }
      ma_reservation_annulable: {
        Args: { p_reference: string }
        Returns: {
          heures: number
          id: string
          paiement: string
          politique: string
          statut: string
          total: number
        }[]
      }
      marquer_verse: {
        Args: { p_reference: string; p_versement: string }
        Returns: string
      }
      mes_clients: { Args: never; Returns: string[] }
      mes_proprietaires: { Args: never; Returns: string[] }
      moderer_annonce: {
        Args: { p_decision: string; p_motif?: string; p_vehicule: string }
        Returns: string
      }
      modifier_km_categorie: {
        Args: { p_categorie: string; p_km: number }
        Returns: string
      }
      mon_dossier_justificatifs: { Args: { p_nom: string }; Returns: boolean }
      mon_dossier_photos: { Args: { p_nom: string }; Returns: boolean }
      mon_profil_proprietaire: {
        Args: never
        Returns: {
          cree_le: string
          id: string
          initiales: string
          justificatifs: string[]
          membre_depuis: string
          motif_refus: string | null
          nom: string
          slug: string
          statut_verification: string
          taux_acceptation_pourcent: number | null
          telephone: string | null
          temps_reponse: string | null
          type: string
          user_id: string | null
          ville_id: string | null
          zone_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "proprietaires"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mon_role: { Args: never; Returns: string }
      motif_requis: { Args: { p_motif: string }; Returns: string }
      ouvrir_litige: {
        Args: { p_motif: string; p_reservation: string }
        Returns: string
      }
      pourcentage_annulation: {
        Args: { p_heures: number; p_politique: string }
        Returns: number
      }
      publier_avis: {
        Args: { p_note: number; p_reference: string; p_texte: string }
        Returns: string
      }
      repondre_demande: {
        Args: { p_accepter: boolean; p_motif?: string; p_reference: string }
        Returns: string
      }
      reservation_occupe: {
        Args: { p_expire: string; p_statut: string }
        Returns: boolean
      }
      resoudre_litige: {
        Args: { p_decision: string; p_litige: string; p_remboursement: number }
        Returns: string
      }
      signaler_incident: {
        Args: { p_motif: string; p_reservation: string }
        Returns: string
      }
      tentative_permise: {
        Args: { p_cle: string; p_fenetre: number; p_max: number }
        Returns: boolean
      }
      vehicule_disponible: {
        Args: { p_debut: string; p_fin: string; p_vehicule: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
