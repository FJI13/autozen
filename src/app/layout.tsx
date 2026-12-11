import type { Metadata, Viewport } from "next";
import { bebas, caslon, satoshi } from "./fonts";
import { DefilementDoux } from "@/components/mouvement/defilement-doux";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AUTOZEN · L'excellence automobile", template: "%s · AUTOZEN" },
  description:
    "Louez une voiture en Côte d'Ivoire auprès de particuliers et d'agences vérifiés. Prix en FCFA, paiement Mobile Money ou carte.",
};

export const viewport: Viewport = { themeColor: "#141414" };

// Racine : polices, thème « nuit », défilement doux. L'en-tête et le pied de page communs sont dans
// (site)/layout.tsx ; l'accueil (page.tsx) a les siens, comme dans la maquette.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${bebas.variable} ${caslon.variable} ${satoshi.variable}`}>
      <body data-theme="nuit">
        <a href="#contenu" className="btn evitement">Aller au contenu</a>
        <DefilementDoux />
        {children}
      </body>
    </html>
  );
}
