import { Suspense } from "react";
import CalendarioEnVivo from "@/components/CalendarioEnVivo";
import Cotizador from "@/components/Cotizador";

export default function Inicio() {
  return (
    <>
      <div className="bg-amber-400 px-4 py-2 text-center text-sm font-medium text-amber-950">
        Demo: las cabañas y las reservas son de prueba.
      </div>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">
            Coveñas, Sucre
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Cabañas Marina del Rey
          </h1>
          <p className="mt-3 max-w-2xl text-slate-600">
            Disponibilidad de las cabañas en tiempo real. Cuando entra una reserva por Airbnb,
            Booking, Expedia o directa, el calendario se actualiza solo.
          </p>
        </header>

        <Suspense fallback={<SeccionCargando titulo="Disponibilidad" />}>
          <CalendarioEnVivo />
        </Suspense>

        <div className="mt-8">
          <Suspense fallback={<SeccionCargando titulo="Cotiza tu estadía" />}>
            <Cotizador />
          </Suspense>
        </div>
      </main>
    </>
  );
}

/** Lo que se ve mientras el navegador carga una sección que depende de la fecha de hoy. */
function SeccionCargando({ titulo }: { titulo: string }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">{titulo}</h2>
      <p className="mt-1 text-sm text-slate-500">Cargando…</p>
      <div className="mt-4 h-72 animate-pulse rounded-xl bg-slate-100" />
    </section>
  );
}
