import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import PagarReserva from "@/components/PagarReserva";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Pay for your booking");

// Aquí llega el huésped con el enlace corto que le manda el bot por el chat.
export default function Pagar() {
  return (
    <Hoja>
      <Suspense fallback={<HojaCargando texto="Finding your booking…" />}>
        <PagarReserva />
      </Suspense>
    </Hoja>
  );
}
