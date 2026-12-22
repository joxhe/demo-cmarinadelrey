import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import RegistroHuespedes from "@/components/RegistroHuespedes";
import { SeguirEnTuIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Registro de huéspedes");

// Aquí el huésped registra a los que vienen, para la Tarjeta de Registro Hotelero
// (TRA). El enlace le llega por el chat y en la página del pago.
export default function Registro() {
  return (
    <Hoja>
      <SeguirEnTuIdioma />
      <Suspense fallback={<HojaCargando texto="Buscando tu reserva…" />}>
        <RegistroHuespedes />
      </Suspense>
    </Hoja>
  );
}
