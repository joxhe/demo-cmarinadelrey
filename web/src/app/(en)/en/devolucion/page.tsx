import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import EstadoDevolucion from "@/components/EstadoDevolucion";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Your refund");

// Aquí el huésped dice a qué cuenta se le devuelve y ve cómo va su devolución.
export default function Devolucion() {
  return (
    <Hoja>
      <Suspense fallback={<HojaCargando texto="Finding your refund…" />}>
        <EstadoDevolucion />
      </Suspense>
    </Hoja>
  );
}
