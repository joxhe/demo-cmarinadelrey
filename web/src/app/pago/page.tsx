import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ChatDeLaPagina from "@/components/ChatDeLaPagina";
import EstadoPago from "@/components/EstadoPago";

export const metadata: Metadata = {
  title: "Tu pago · Cabañas Marina del Rey",
};

// Aquí vuelve el huésped después de pagar el anticipo en Wompi.
export default function Pago() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10 sm:px-6">
      <Link href="/" className="text-sm font-semibold text-teal-700 hover:underline">
        ← Cabañas Marina del Rey
      </Link>
      <div className="mt-6">
        <Suspense
          fallback={
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h1 className="text-xl font-semibold text-slate-900">Revisando tu pago…</h1>
            </section>
          }
        >
          <EstadoPago />
        </Suspense>
      </div>
      <ChatDeLaPagina />
    </main>
  );
}
