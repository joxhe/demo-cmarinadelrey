import type { Metadata } from "next";
import Link from "next/link";
import Documento from "@/components/sitio/Documento";
import { NOMBRE } from "@/lib/negocio";
import "./globals.css";

export const metadata: Metadata = {
  title: `No encontramos esa página · ${NOMBRE}`,
  robots: { index: false, follow: false },
};

// La página 404. Es una sola para los dos idiomas, porque se sirve en cualquier
// dirección que no exista, así que dice lo mismo en los dos.
export default function NoEncontrada() {
  return (
    <Documento idioma="es">
      <main id="contenido" className="hoja flex-1">
        <div className="cabeza">
          <h1>No encontramos esa página</h1>
          <p>Puede que haya cambiado de dirección.</p>
          <p lang="en" className="chico">
            We could not find that page. It may have moved.
          </p>
        </div>
        <div className="acciones">
          <Link href="/" className="btn btn-sol">
            Ir al inicio
          </Link>
          <Link href="/en" lang="en" className="btn btn-linea">
            Go to the home page in English
          </Link>
        </div>
      </main>
    </Documento>
  );
}
