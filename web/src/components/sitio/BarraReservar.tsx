"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useIdioma } from "./IdiomaDeLaPagina";

/**
 * En el celular, "Reservar" queda fijo abajo cuando ya se pasó el primer botón de
 * la página. A la derecha queda libre el puesto del botón del chat.
 */
export default function BarraReservar() {
  const { t, ruta } = useIdioma();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const revisar = () => setVisible(window.scrollY > window.innerHeight * 0.9);
    revisar();
    window.addEventListener("scroll", revisar, { passive: true });
    return () => window.removeEventListener("scroll", revisar);
  }, []);

  return (
    <div className="barra" data-oculta={!visible}>
      <Link href={ruta("/reservar")} className="btn btn-sol flex-1">
        {t("Reservar", "Book now")}
      </Link>
    </div>
  );
}
