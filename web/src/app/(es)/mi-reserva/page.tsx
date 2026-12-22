import MiReserva from "@/components/MiReserva";
import { Hoja } from "@/components/sitio/Paginas";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Mi reserva");

// Para volver a la reserva con el código, sin depender del enlace que llegó por el chat.
export default function PaginaMiReserva() {
  return (
    <Hoja conChat>
      <MiReserva />
    </Hoja>
  );
}
