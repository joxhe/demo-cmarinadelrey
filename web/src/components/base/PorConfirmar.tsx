import type { ReactNode } from "react";
import type { Idioma } from "@/lib/idiomas";
import { ES_DEMO, type Dato } from "@/lib/negocio";

/** Una nota de lo que falta. Solo se ve en la demo. */
export function Falta({ children }: { children: ReactNode }) {
  return ES_DEMO ? <span className="falta">[{children}]</span> : null;
}

/** ¿Se muestra este dato? En la página final, solo si el dueño ya lo confirmó. */
export const seMuestra = (dato: Dato) => dato !== null || ES_DEMO;

/** El dato o, mientras sea demo, la nota de que falta. */
export function DatoDelDueno({
  dato,
  idioma,
  falta,
}: {
  dato: Dato;
  idioma: Idioma;
  falta?: string;
}) {
  if (dato) return <>{dato[idioma]}</>;
  return <Falta>{falta ?? (idioma === "es" ? "por confirmar" : "to be confirmed")}</Falta>;
}
