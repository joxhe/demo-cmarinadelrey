import { metadatos } from "@/lib/paginas";
import Inicio from "@/paginas/Inicio";

export const metadata = metadatos("inicio", "es");

export default function Pagina() {
  return <Inicio idioma="es" />;
}
