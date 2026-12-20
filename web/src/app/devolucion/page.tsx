import type { Metadata } from "next";
import { Suspense } from "react";
import EstadoDevolucion from "@/components/EstadoDevolucion";

export const metadata: Metadata = {
  title: "Tu devolución · Cabañas Marina del Rey",
  // El enlace es privado: que no viaje a otras páginas.
  referrer: "no-referrer",
};

// Aquí el huésped dice a qué cuenta se le devuelve y ve cómo va su devolución.
export default function PaginaDevolucion() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:px-6">
      <p className="text-sm font-semibold text-teal-700">Cabañas Marina del Rey</p>
      <div className="mt-6">
        <Suspense
          fallback={
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h1 className="text-xl font-semibold text-slate-900">Buscando tu devolución…</h1>
            </section>
          }
        >
          <EstadoDevolucion />
        </Suspense>
      </div>
    </main>
  );
}
