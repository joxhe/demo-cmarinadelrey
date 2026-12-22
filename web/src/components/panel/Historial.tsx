import { mostrarFechaHora } from "@/lib/formato";
import type { Devolucion, Paso } from "./api";

/** Todo lo que ha pasado con una devolución y quién lo hizo. */
export default function Historial({ d }: { d: Devolucion }) {
  return (
    <details className="mt-3">
      <summary className="flex min-h-11 w-fit items-center font-semibold text-mar underline underline-offset-3 hover:text-tinta">
        Historial
      </summary>
      <ol className="mt-2 space-y-2 border-l-[3px] border-linea pl-4">
        {d.historial.map((p, i) => (
          // Los pasos solo se agregan al final, así que el número no cambia.
          <li key={i}>
            <p className="wrap-anywhere text-tinta">{contar(p, d.motivo)}</p>
            <p className="chico">{mostrarFechaHora(p.fecha)}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function contar(p: Paso, motivo: Devolucion["motivo"]): string {
  switch (p.paso) {
    case "anotada":
      if (motivo === "pago_repetido") return "El huésped pagó dos veces";
      if (motivo === "pago_sin_cabana") return "El huésped pagó tarde y la cabaña ya estaba ocupada";
      return `${p.quien ? `${p.quien} canceló la reserva` : "Se canceló la reserva"}${motivo === "cancela_anfitrion" ? "" : ", a pedido del huésped"}`;
    case "cuenta":
      return `El huésped dio su cuenta: ${p.cuenta}`;
    case "aprobada":
      return `${p.quien} aprobó el giro ${p.referencia} a ${p.cuenta}`;
    case "rechazada":
      return `El giro ${p.referencia} falló. ${p.detalle}`;
    case "hecha":
      return `El giro ${p.referencia} quedó hecho`;
    case "hecha_a_mano":
      return `${p.quien} la hizo por su banco, con el comprobante ${p.referencia}`;
    case "no_llego":
      return "El huésped dijo que no le ha llegado";
    case "llego":
      return "El huésped confirmó que le llegó";
    case "reabierta":
      return `${p.quien} confirmó que el banco regresó la plata, para volver a mandarla`;
    case "resuelta":
      return `${p.quien} la dio por resuelta: ${p.detalle}`;
  }
}
