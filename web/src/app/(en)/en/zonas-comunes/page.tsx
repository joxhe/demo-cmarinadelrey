import { metadatos } from "@/lib/paginas";
import Zonas from "@/paginas/Zonas";

export const metadata = metadatos("zonas", "en");

export default function Pagina() {
  return <Zonas idioma="en" />;
}
