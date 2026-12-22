import type { MetadataRoute } from "next";
import { rutaEn } from "@/lib/idiomas";
import { URL_SITIO } from "@/lib/negocio";
import { PAGINAS } from "@/lib/paginas";

export const dynamic = "force-static";

const url = (ruta: string) => (ruta === "/" ? URL_SITIO : URL_SITIO + ruta);

/** Las páginas públicas, cada una enlazada con su versión en el otro idioma. */
export default function sitemap(): MetadataRoute.Sitemap {
  return Object.values(PAGINAS).flatMap(({ ruta }) => {
    const languages = { es: url(ruta), en: url(rutaEn("en", ruta)) };
    return [languages.es, languages.en].map((direccion) => ({ url: direccion, alternates: { languages } }));
  });
}
