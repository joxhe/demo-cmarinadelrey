"use client";

import { createContext, use, useEffect, type ReactNode } from "react";
import { formatos } from "@/lib/formato";
import { idiomaRecordado, rutaEn, traductor, type Idioma } from "@/lib/idiomas";

const Contexto = createContext<Idioma>("es");

export function IdiomaDeLaPagina({ idioma, children }: { idioma: Idioma; children: ReactNode }) {
  return <Contexto value={idioma}>{children}</Contexto>;
}

/** Para los componentes del navegador: el idioma, los textos, los formatos y las rutas. */
export function useIdioma() {
  const idioma = use(Contexto);
  return {
    idioma,
    t: traductor(idioma),
    f: formatos(idioma),
    ruta: (r: string) => rutaEn(idioma, r),
  };
}

/**
 * En las páginas de enlace en español: la API y el bot siempre mandan a la
 * versión en español, así que quien venía en inglés pasa a la suya, con el mismo enlace.
 */
export function SeguirEnTuIdioma() {
  useEffect(() => {
    if (idiomaRecordado() === "en") {
      const { pathname, search } = window.location;
      window.location.replace(rutaEn("en", pathname) + search);
    }
  }, []);
  return null;
}
