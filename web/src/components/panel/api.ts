import type { HuespedRegistrado, Motivo } from "@/lib/registro";
import { obtenerSupabasePanel } from "@/lib/supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export type Reserva = {
  codigo: string | null;
  estado: "apartada" | "confirmada" | "cancelada";
  canal: string;
  cabana: string | null;
  huesped: string | null;
  telefono: string | null;
  llegada: string;
  salida: string;
  huespedes: number;
  total: number | null;
  anticipo: number | null;
  cancelable: boolean;
  /** Solo en las directas pagadas, que son las que tienen enlace de registro. */
  registro: RegistroDeHuespedes | null;
};

/** Los datos para la TRA que llenó el huésped antes de llegar. */
export type RegistroDeHuespedes = {
  /** Lo que va después de /registro?r= */
  enlace: string;
  motivo: Motivo | null;
  registradoEn: string | null;
  reportadoEn: string | null;
  referencia: string | null;
  simulado: boolean;
  huespedes: HuespedRegistrado[];
};

export type Cuenta = {
  titular: string;
  tipoDocumento: string;
  documento: string;
  banco: string;
  tipoCuenta: "AHORROS" | "CORRIENTE";
  cuenta: string;
  correo: string;
};

/** Algo que le pasó a una devolución. */
export type Paso = {
  paso:
    | "anotada"
    | "cuenta"
    | "aprobada"
    | "rechazada"
    | "hecha"
    | "hecha_a_mano"
    | "no_llego"
    | "llego"
    | "reabierta"
    | "resuelta";
  /** Usuario del panel. Null si fue el huésped o el banco. */
  quien: string | null;
  referencia: string | null;
  detalle: string | null;
  cuenta: string | null;
  fecha: string;
};

export type Devolucion = {
  id: string;
  /** Código del enlace que se le manda al huésped. */
  enlace: string;
  estado: "pendiente" | "enviada" | "hecha";
  motivo: "politica" | "retracto" | "cancela_anfitrion" | "pago_sin_cabana" | "pago_repetido";
  pagado: number;
  porcentaje: number;
  comision: number;
  valor: number;
  limite: string;
  destino: (Cuenta & { nombreBanco: string }) | null;
  destinoEn: string | null;
  aprobadaPor: string | null;
  aprobadaEn: string | null;
  hechaEn: string | null;
  comprobante: string | null;
  /** La del giro, para buscarlo en Wompi. Null si se hizo por fuera. */
  referencia: string | null;
  /** True si el giro fue de mentira y no movió plata. */
  simulada: boolean;
  /** Lleva más de 24 horas en camino y el banco no ha respondido. */
  demorada: boolean;
  /** Lo que dijo el huésped cuando se le avisó que ya estaba hecha. */
  confirma: "llego" | "no_llego" | null;
  confirmaEn: string | null;
  /** El huésped dijo que no le llegó, pero alguien revisó y la cerró. */
  resueltaPor: string | null;
  resueltaEn: string | null;
  resueltaNota: string | null;
  historial: Paso[];
  ultimoError: string | null;
  /** False si pasa del tope del delegado. */
  puedoAprobar: boolean;
  codigo: string | null;
  cabana: string | null;
  huesped: string | null;
  telefono: string | null;
  llegada: string | null;
  salida: string | null;
};

export type Movimiento = {
  fecha: string;
  tipo: "entrada" | "salida";
  concepto: string;
  codigo: string;
  huesped: string | null;
  valor: number;
  enCamino: boolean;
};

export type Resumen = {
  usuario: { nombre: string; rol: "dueno" | "delegado"; tope: number | null };
  hoy: string;
  girosDisponibles: boolean;
  /** True mientras aprobar no mueva plata de verdad. */
  girosSimulados: boolean;
  reservas: Reserva[];
  sinDefinir: Reserva[];
  devoluciones: Devolucion[];
  movimientos: Movimiento[];
  saldo: number;
  problemas: { id: number; error: string; recibido_en: string }[];
};

/** Las que necesitan que el anfitrión las mire, aunque ya se hayan aprobado. */
export const porRevisar = (d: Devolucion) =>
  d.demorada || (d.estado === "hecha" && d.confirma === "no_llego" && !d.resueltaEn);

export type Calculo = { porcentaje: number; comision: number; valor: number; limite: string; motivo: string };

export class ErrorApi extends Error {
  constructor(
    readonly estado: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Pide algo a la API con la sesión de quien está en el panel. Si algo falla, lanza ErrorApi. */
async function pedirALaApi(ruta: string, cuerpo?: object): Promise<Response> {
  const { data } = await obtenerSupabasePanel().auth.getSession();
  let respuesta: Response;
  try {
    respuesta = await fetch(`${API_URL}/panel${ruta}`, {
      method: cuerpo ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        ...(cuerpo && { "Content-Type": "application/json" }),
      },
      body: cuerpo && JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorApi(0, "No se pudo conectar con el sistema de reservas.");
  }
  if (!respuesta.ok) {
    const datos = await respuesta.json().catch(() => null);
    throw new ErrorApi(
      respuesta.status,
      typeof datos?.error === "string" ? datos.error : "Algo falló. Intenta de nuevo.",
    );
  }
  return respuesta;
}

export async function llamar<T>(ruta: string, cuerpo?: object): Promise<T> {
  const respuesta = await pedirALaApi(ruta, cuerpo);
  return (await respuesta.json().catch(() => null)) as T;
}

/** Baja un archivo de la API y lo guarda en la carpeta de descargas con ese nombre. */
export async function descargar(ruta: string, nombre: string): Promise<void> {
  const archivo = await (await pedirALaApi(ruta)).blob();
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  // Si se suelta enseguida, algunos navegadores no alcanzan a guardarlo.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const mensajeDe = (error: unknown) =>
  error instanceof ErrorApi ? error.message : "Algo falló. Intenta de nuevo.";

export const primerNombre = (nombre: string | null) => nombre?.trim().split(/\s+/)[0] ?? "";

/** Enlace para abrir WhatsApp con el mensaje escrito. Null si no hay celular. */
export function enlaceWhatsApp(telefono: string | null, mensaje: string): string | null {
  const digitos = telefono?.replace(/\D/g, "");
  return digitos ? `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}` : null;
}
