import { metadatos } from "@/lib/paginas";
import Contacto from "@/paginas/Contacto";

export const metadata = metadatos("contacto", "en");

export default function Pagina() {
  return <Contacto idioma="en" />;
}
