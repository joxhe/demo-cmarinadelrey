import type { Idioma } from "@/lib/idiomas";
import { traductor } from "@/lib/idiomas";
import { MAPA } from "@/lib/negocio";
import Foto from "./Foto";

/** La foto aérea de la playa con las cabañas marcadas. */
export function MapaAereo({ idioma }: { idioma: Idioma }) {
  const t = traductor(idioma);
  return (
    <div className="mapa">
      <Foto
        nombre="la-marta"
        sizes="(width >= 760px) 1232px, 200vw"
        alt={t(
          "Vista aérea de la playa de La Marta, con las cabañas junto al mar",
          "Aerial view of La Marta beach, with the cabins by the sea",
        )}
      />
      <div className="pin">
        <span>Marina del Rey</span>
        <i />
      </div>
    </div>
  );
}

export function EnGoogleMaps({ idioma, className = "enlace" }: { idioma: Idioma; className?: string }) {
  return (
    <a href={MAPA} target="_blank" rel="noreferrer" className={className}>
      {idioma === "es" ? "Abrir en Google Maps" : "Open in Google Maps"}
    </a>
  );
}
