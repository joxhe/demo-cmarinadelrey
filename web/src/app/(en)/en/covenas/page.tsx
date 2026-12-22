import { metadatos } from "@/lib/paginas";
import Covenas from "@/paginas/Covenas";

export const metadata = metadatos("covenas", "en");

export default function Pagina() {
  return <Covenas idioma="en" />;
}
