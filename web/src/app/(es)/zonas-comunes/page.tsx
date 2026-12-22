import { metadatos } from "@/lib/paginas";
import Zonas from "@/paginas/Zonas";

export const metadata = metadatos("zonas", "es");

export default function Pagina() {
  return <Zonas idioma="es" />;
}
