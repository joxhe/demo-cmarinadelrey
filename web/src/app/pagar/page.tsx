import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PagarReserva from "@/components/PagarReserva";

export const metadata: Metadata = {
  title: "Paga tu reserva · Cabañas Marina del Rey",
  // El enlace es de un solo huésped: que no viaje a otras páginas.
  referrer: "no-referrer",
};

// Aquí llega el huésped con el enlace corto que le manda el bot por el chat.
export default function Pagar() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:px-6">
      <Link href="/" className="text-sm font-semibold text-teal-700 hover:underline">
        ← Cabañas Marina del Rey
      </Link>
      <div className="mt-6">
        <Suspense
          fallback={
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h1 className="text-xl font-semibold text-slate-900">Buscando tu reserva…</h1>
            </section>
          }
        >
          <PagarReserva />
        </Suspense>
      </div>
    </main>
  );
}
