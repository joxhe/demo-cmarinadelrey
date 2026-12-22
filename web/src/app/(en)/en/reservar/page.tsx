import { metadatos } from "@/lib/paginas";
import Reservar from "@/paginas/Reservar";

export const metadata = metadatos("reservar", "en");

export default function Pagina() {
  return <Reservar idioma="en" />;
}
