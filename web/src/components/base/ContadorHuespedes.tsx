"use client";

import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { HUESPEDES_MAX } from "@/lib/negocio";

export default function ContadorHuespedes({
  cantidad,
  alCambiar,
  describe,
  ancho = false,
}: {
  cantidad: number;
  alCambiar: (cantidad: number) => void;
  /** El id del texto que dice qué se cuenta. */
  describe: string;
  ancho?: boolean;
}) {
  const { t } = useIdioma();
  return (
    <div className={`contador ${ancho ? "w-full" : ""}`} role="group" aria-labelledby={describe}>
      <button
        type="button"
        onClick={() => alCambiar(cantidad - 1)}
        disabled={cantidad <= 1}
        aria-label={t("Un huésped menos", "One guest fewer")}
      >
        −
      </button>
      <output className="num" aria-live="polite">
        {cantidad}
      </output>
      <button
        type="button"
        onClick={() => alCambiar(cantidad + 1)}
        disabled={cantidad >= HUESPEDES_MAX}
        aria-label={t("Un huésped más", "One more guest")}
      >
        +
      </button>
    </div>
  );
}
