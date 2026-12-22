import type { MetadataRoute } from "next";
import { ES_DEMO, URL_SITIO } from "@/lib/negocio";

export const dynamic = "force-static";

// La demo se esconde con la etiqueta `robots` de cada página, no aquí: si se
// bloqueara todo, Google no podría leer esa etiqueta.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: ES_DEMO ? undefined : `${URL_SITIO}/sitemap.xml`,
  };
}
