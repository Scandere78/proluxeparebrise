import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/connexion", "/api/", "/centrale-des-pneus/panier", "/centrale-des-pneus/commande/", "/centrale-des-pneus/suivi/", "/centrale-des-pieces/suivi/", "/suivi/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
