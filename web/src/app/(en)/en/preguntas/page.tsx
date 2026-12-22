import { metadatos } from "@/lib/paginas";
import Preguntas from "@/paginas/Preguntas";

export const metadata = metadatos("preguntas", "en");

export default function Pagina() {
  return <Preguntas idioma="en" />;
}
