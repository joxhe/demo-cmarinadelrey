import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import EstadoPago from "@/components/EstadoPago";
import { SeguirEnTuIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Tu pago");

// Aquí vuelve el huésped después de pagar el anticipo en Wompi.
export default function Pago() {
  return (
    <Hoja conChat>
      <SeguirEnTuIdioma />
      <Suspense fallback={<HojaCargando texto="Revisando tu pago…" />}>
        <EstadoPago />
      </Suspense>
    </Hoja>
  );
}
