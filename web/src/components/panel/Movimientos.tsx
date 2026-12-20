import { mostrarFechaHora, pesos } from "@/lib/formato";
import type { Movimiento } from "./api";
import { Vacio } from "./piezas";

/** La plata que entró por la página y la que salió en devoluciones. */
export default function Movimientos({ movimientos, saldo }: { movimientos: Movimiento[]; saldo: number }) {
  const suma = (tipo: Movimiento["tipo"]) =>
    movimientos.reduce((s, m) => (m.tipo === tipo ? s + m.valor : s), 0);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-medium text-slate-600">Saldo de prueba</h2>
        <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
          {pesos.format(saldo)}
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Entraron {pesos.format(suma("entrada"))} y salieron {pesos.format(suma("salida"))}. No
          descuenta lo que cobra Wompi por cada pago.
        </p>
      </section>

      {movimientos.length === 0 ? (
        <Vacio>Todavía no hay pagos ni devoluciones.</Vacio>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
          {movimientos.map((m) => (
            <li
              key={`${m.tipo}-${m.codigo}-${m.concepto}-${m.fecha}`}
              className="flex items-baseline justify-between gap-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">
                  {m.concepto} · {m.huesped ?? "Sin nombre"}
                </p>
                <p className="text-sm text-slate-500">
                  {m.codigo} · {mostrarFechaHora(m.fecha)}
                  {m.enCamino && " · en camino"}
                </p>
              </div>
              <p
                className={`shrink-0 font-semibold tabular-nums ${m.tipo === "entrada" ? "text-emerald-700" : "text-red-700"}`}
              >
                {m.tipo === "entrada" ? "+" : "−"} {pesos.format(m.valor)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
