import type { ReactNode } from "react";
import ChatDeLaPagina from "@/components/ChatDeLaPagina";
import BarraReservar from "./BarraReservar";

/** Las páginas para conocer las cabañas: con "Reservar" fijo en el celular y con chat. */
export function PaginaDelSitio({ children }: { children: ReactNode }) {
  return (
    <>
      <main id="contenido" className="flex-1">
        {children}
      </main>
      <BarraReservar />
      <ChatDeLaPagina />
    </>
  );
}

/** Las páginas de un solo huésped: pagar, pago, registro, devolución y mi reserva. */
export function Hoja({ conChat = false, children }: { conChat?: boolean; children: ReactNode }) {
  return (
    <>
      <main id="contenido" className="hoja flex-1">
        {children}
      </main>
      {conChat && <ChatDeLaPagina />}
    </>
  );
}
