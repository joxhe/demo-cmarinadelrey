import { metadatos } from "@/lib/paginas";
import Cabanas from "@/paginas/Cabanas";

export const metadata = metadatos("cabanas", "es");

export default function Pagina() {
  return <Cabanas idioma="es" />;
}
