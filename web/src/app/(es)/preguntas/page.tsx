import { metadatos } from "@/lib/paginas";
import Preguntas from "@/paginas/Preguntas";

export const metadata = metadatos("preguntas", "es");

export default function Pagina() {
  return <Preguntas idioma="es" />;
}
