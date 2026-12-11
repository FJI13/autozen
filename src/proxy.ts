import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// v2 (décision du lot 2) : accueil, catalogue et fiches PUBLICS ; un compte n'est demandé que pour réserver,
// suivre ses réservations, l'espace propriétaire et l'admin. Rafraîchit aussi la session Supabase (cookies).
const PROTEGEES = ["/reserver", "/reservation", "/compte", "/espace", "/admin", "/paiement"];

const dans = (chemin: string, liste: string[]) => liste.some((p) => chemin === p || chemin.startsWith(p + "/"));

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (aEcrire) => {
        aEcrire.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        aEcrire.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Ne rien intercaler entre la création du client et cet appel : il valide le jeton.
  const { data } = await supabase.auth.getClaims();
  const connecte = !!data?.claims.sub;
  const { pathname, search } = request.nextUrl;

  if (!connecte && dans(pathname, PROTEGEES)) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = `?suite=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  // Pas de renvoi « déjà connecté » hors de /connexion et /inscription : getClaims ne lit que le jeton, et un
  // compte supprimé garde un jeton valable jusqu'à 1 h ; le renvoyer l'empêcherait de se reconnecter.
  return response;
}

// Pages seulement : ni fichiers internes de Next, ni fichiers statiques, ni l'API (notification signée du paiement)
export const config = { matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"] };
