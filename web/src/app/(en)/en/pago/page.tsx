import { Suspense } from "react";
import { HojaCargando } from "@/components/base/Aviso";
import EstadoPago from "@/components/EstadoPago";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Your payment");

// Aquí vuelve el huésped después de pagar el anticipo en Wompi.
export default function Pago() {
  return (
    <Hoja conChat>
      <Suspense fallback={<HojaCargando texto="Checking your payment…" />}>
        <EstadoPago />
      </Suspense>
    </Hoja>
  );
}
