import { metadatos } from "@/lib/paginas";
import Inicio from "@/paginas/Inicio";

export const metadata = metadatos("inicio", "en");

export default function Pagina() {
  return <Inicio idioma="en" />;
}
