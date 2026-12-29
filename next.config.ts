import path from "node:path";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const contentSecurityPolicy = (images = "", scripts = "") => ({
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Next injecte ses scripts d'amorçage en ligne : sans nonce, les pages restent servies par le CDN.
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${scripts}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob:${images}`,
      "font-src 'self'",
      `connect-src 'self'${isDev ? " ws:" : ""}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
});

const securityHeaders = [
  contentSecurityPolicy(),
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: path.join(__dirname),
  // Lus sur le disque au moment de fabriquer une facture : à embarquer avec la fonction.
  outputFileTracingIncludes: { "/admin/**": ["./assets/fonts/*.ttf", "./public/marques/*.png"] },
  images: {
    formats: ["image/webp"],
    // Les photos portent un identifiant unique : inutile de les recalculer.
    minimumCacheTTL: 2_678_400,
    localPatterns: [
      { pathname: "/photos/**", search: "" },
      { pathname: "/pieces/**", search: "" },
      { pathname: "/marques/**", search: "" },
      { pathname: "/media/**", search: "" },
    ],
  },
  async headers() {
    return [
      { source: "/((?!media/).*)", headers: securityHeaders },
      // Les pièces d'un fournisseur montrent ses photos. Le navigateur garde la règle de la première page ouverte.
      {
        source: "/admin/:path*",
        headers: [
          // Le lecteur de codes-barres est en WebAssembly et se sert de l'appareil photo.
          contentSecurityPolicy(" https:", " 'wasm-unsafe-eval'"),
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
