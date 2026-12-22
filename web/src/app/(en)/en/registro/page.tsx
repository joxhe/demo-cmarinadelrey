import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import RegistroHuespedes from "@/components/RegistroHuespedes";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Guest registration");

// Aquí el huésped registra a los que vienen, para la Tarjeta de Registro Hotelero
// (TRA). El enlace le llega por el chat y en la página del pago.
export default function Registro() {
  return (
    <Hoja>
      <Suspense fallback={<HojaCargando texto="Finding your booking…" />}>
        <RegistroHuespedes />
      </Suspense>
    </Hoja>
  );
}
