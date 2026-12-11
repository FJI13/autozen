import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // En-têtes de sécurité (repris de l'audit du lot 11 de la v1)
  async headers() {
    return [
      {
        source: "/:chemin*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  // Photos envoyées par les propriétaires (Supabase Storage, bucket public « vehicules »)
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cqhrlnfzkpkvfwiwuxnc.supabase.co", pathname: "/storage/v1/object/public/vehicules/**" },
    ],
  },
};

export default nextConfig;
