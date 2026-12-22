import { metadatos } from "@/lib/paginas";
import Contacto from "@/paginas/Contacto";

export const metadata = metadatos("contacto", "es");

export default function Pagina() {
  return <Contacto idioma="es" />;
}
