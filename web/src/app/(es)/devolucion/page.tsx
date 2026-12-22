import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import EstadoDevolucion from "@/components/EstadoDevolucion";
import { SeguirEnTuIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Tu devolución");

// Aquí el huésped dice a qué cuenta se le devuelve y ve cómo va su devolución.
export default function Devolucion() {
  return (
    <Hoja>
      <SeguirEnTuIdioma />
      <Suspense fallback={<HojaCargando texto="Buscando tu devolución…" />}>
        <EstadoDevolucion />
      </Suspense>
    </Hoja>
  );
}
