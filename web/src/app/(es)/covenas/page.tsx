import { metadatos } from "@/lib/paginas";
import Covenas from "@/paginas/Covenas";

export const metadata = metadatos("covenas", "es");

export default function Pagina() {
  return <Covenas idioma="es" />;
}
