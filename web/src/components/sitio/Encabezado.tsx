"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import Icono from "@/components/base/Icono";
import { recordarIdioma, rutaEn, sinIdioma, type Idioma } from "@/lib/idiomas";
import { useIdioma } from "./IdiomaDeLaPagina";

export default function Encabezado() {
  const { idioma, t, ruta } = useIdioma();
  const actual = sinIdioma(usePathname());
  // El menú queda abierto solo en la página donde se abrió: al pasar a otra, se cierra.
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn === actual;

  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && setAbiertoEn(null);
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  // Contacto queda en el menú del celular y en el pie: arriba no cabe todo.
  const enlaces = [
    { a: "/cabanas", texto: t("Las cabañas", "The cabins") },
    { a: "/zonas-comunes", texto: t("Zonas comunes", "Shared areas") },
    { a: "/covenas", texto: "Coveñas" },
    { a: "/preguntas", texto: t("Preguntas", "Questions") },
    { a: "/contacto", texto: t("Contacto", "Contact"), soloMenu: true },
  ];
  const miReserva = t("Mi reserva", "My booking");
  const reservar = t("Reservar", "Book now");
  const aqui = (a: string) => (a === actual ? "page" : undefined);

  return (
    <header className="enc">
      <div className="ancho enc-dentro">
        <Link href={ruta("/")} className="enc-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/marca/logo-h-tinta.svg"
            width={1126}
            height={160}
            alt={t("Cabañas Marina del Rey, inicio", "Cabañas Marina del Rey, home")}
          />
        </Link>
        <nav className="enc-nav" aria-label={t("Principal", "Main")}>
          <ul>
            {enlaces
              .filter((e) => !e.soloMenu)
              .map((e) => (
                <li key={e.a}>
                  <Link href={ruta(e.a)} aria-current={aqui(e.a)}>
                    {e.texto}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
        <div className="enc-derecha">
          <div className="idiomas" role="group" aria-label="Idioma / Language">
            <CambioDeIdioma a="es" nombre="Español" actual={actual} idioma={idioma} />
            <CambioDeIdioma a="en" nombre="English" actual={actual} idioma={idioma} />
          </div>
          <Link href={ruta("/mi-reserva")} className="enc-reserva" aria-current={aqui("/mi-reserva")}>
            {miReserva}
          </Link>
          <Link href={ruta("/reservar")} className="btn btn-sol enc-boton">
            {reservar}
          </Link>
          <button
            type="button"
            className="enc-menu"
            aria-expanded={abierto}
            aria-controls="menu"
            onClick={() => setAbiertoEn(abierto ? null : actual)}
          >
            <Icono nombre={abierto ? "equis" : "menu"} grosor={2.4} />
            {t("Menú", "Menu")}
          </button>
        </div>
      </div>
      {abierto && (
        <nav id="menu" className="enc-panel" aria-label={t("Menú", "Menu")}>
          <ul onClick={() => setAbiertoEn(null)}>
            {[...enlaces, { a: "/mi-reserva", texto: miReserva }].map((e) => (
              <li key={e.a}>
                <Link href={ruta(e.a)} aria-current={aqui(e.a)}>
                  {e.texto}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={ruta("/reservar")}
            className="btn btn-sol mt-5 w-full"
            onClick={() => setAbiertoEn(null)}
          >
            {reservar}
          </Link>
        </nav>
      )}
    </header>
  );
}

/** Va a la misma página en el otro idioma, sin perder las fechas ni el enlace de la reserva. */
function CambioDeIdioma({
  a,
  nombre,
  actual,
  idioma,
}: {
  a: Idioma;
  nombre: string;
  actual: string;
  idioma: Idioma;
}) {
  const destino = rutaEn(a, actual);
  const cambiar = (e: MouseEvent) => {
    recordarIdioma(a);
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (a !== idioma) window.location.assign(destino + window.location.search + window.location.hash);
  };
  return (
    // Cada idioma tiene su propio <html>, así que es una carga completa y no un <Link>.
    <a
      href={destino}
      lang={a}
      hrefLang={a}
      aria-label={nombre}
      aria-current={a === idioma ? "true" : undefined}
      onClick={cambiar}
    >
      {a.toUpperCase()}
    </a>
  );
}
