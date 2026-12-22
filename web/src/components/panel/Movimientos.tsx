import { mostrarFechaHora, pesos } from "@/lib/formato";
import type { Movimiento } from "./api";
import { Vacio } from "./piezas";

/** La plata que entró por la página y la que salió en devoluciones. */
export default function Movimientos({ movimientos, saldo }: { movimientos: Movimiento[]; saldo: number }) {
  const suma = (tipo: Movimiento["tipo"]) =>
    movimientos.reduce((s, m) => (m.tipo === tipo ? s + m.valor : s), 0);

  return (
    <div className="space-y-6">
      <section className="tarjeta">
        <h2 className="font-sans text-base font-semibold text-tinta2">Saldo de prueba</h2>
        <p className="num mt-1.5 text-[34px] leading-tight font-bold">
          {pesos.format(saldo)}
        </p>
        <p className="chico mt-2">
          Entraron {pesos.format(suma("entrada"))} y salieron {pesos.format(suma("salida"))}. No
          descuenta lo que cobra Wompi por cada pago.
        </p>
      </section>

      {movimientos.length === 0 ? (
        <Vacio>Todavía no hay pagos ni devoluciones.</Vacio>
      ) : (
        <table className="tabla">
          <thead>
            <tr>
              <th scope="col">Movimiento</th>
              <th scope="col" className="max-sm:hidden">
                Reserva
              </th>
              <th scope="col" className="max-sm:hidden">
                Fecha
              </th>
              <th scope="col" className="der">
                Valor
              </th>
            </tr>
          </thead>
          <tbody>
            {movimientos.map((m) => (
              <tr key={`${m.tipo}-${m.codigo}-${m.concepto}-${m.fecha}`}>
                <th scope="row">
                  {m.concepto}
                  <span className="chico block font-normal">
                    {m.huesped ?? "Sin nombre"}
                    {m.enCamino && ", en camino"}
                  </span>
                  <span className="chico block font-normal sm:hidden">
                    {m.codigo}, {mostrarFechaHora(m.fecha)}
                  </span>
                </th>
                <td className="max-sm:hidden">{m.codigo}</td>
                <td className="max-sm:hidden">{mostrarFechaHora(m.fecha)}</td>
                <td
                  className={`der font-bold whitespace-nowrap ${m.tipo === "entrada" ? "text-palma" : "text-ixora"}`}
                >
                  {m.tipo === "entrada" ? "+" : "−"} {pesos.format(m.valor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
