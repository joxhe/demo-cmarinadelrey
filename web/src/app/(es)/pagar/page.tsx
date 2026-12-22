import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import PagarReserva from "@/components/PagarReserva";
import { SeguirEnTuIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Paga tu reserva");

// Aquí llega el huésped con el enlace corto que le manda el bot por el chat.
export default function Pagar() {
  return (
    <Hoja>
      <SeguirEnTuIdioma />
      <Suspense fallback={<HojaCargando texto="Buscando tu reserva…" />}>
        <PagarReserva />
      </Suspense>
    </Hoja>
  );
}
