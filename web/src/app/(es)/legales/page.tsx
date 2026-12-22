import { metadatos } from "@/lib/paginas";
import Legales from "@/paginas/Legales";

export const metadata = metadatos("legales", "es");

export default function Pagina() {
  return <Legales idioma="es" />;
}
