"use client";

import { use, useEffect, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { browser } from "react-dom";
import { FaltaConfiguracion } from "@/components/AvisoReserva";
import { Aviso, Cabeza, HojaCargando } from "@/components/base/Aviso";
import Icono from "@/components/base/Icono";
import { Campo } from "@/components/FormularioReserva";
import { BotonWhatsApp } from "@/components/sitio/Chat";
import { useIdioma } from "@/components/sitio/IdiomaDeLaPagina";
import { deLaApi, mensajeDeError, SIN_CONEXION } from "@/lib/errores";
import { ES_DEMO } from "@/lib/negocio";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
/** Con el giro en camino se vuelve a preguntar: seguido al principio, y después cada minuto. */
const ESPERA_MS = 4000;
const ESPERA_LARGA_MS = 60_000;
const CONSULTAS_SEGUIDAS = 45;
const BILLETERAS = ["1507", "1551"]; // Nequi y Daviplata: la cuenta es el celular.

type Estado = {
  codigo: string | null;
  estado: "pendiente" | "enviada" | "hecha";
  valor: number;
  pagado: number;
  limite: string;
  hechaEn: string | null;
  /** "Nequi •••1111". Null si el huésped todavía no la ha dado. */
  cuenta: string | null;
  problema: string | null;
  /** True si el giro fue de mentira y no movió plata. */
  simulada: boolean;
  /** Lo que ya nos dijo el huésped: si le llegó o no. */
  confirma: "llego" | "no_llego" | null;
  /** Dijo que no le llegó, pero el anfitrión revisó y sí figura entregada. */
  resuelta: boolean;
  bancos: { codigo: string; nombre: string }[];
};

export default function EstadoDevolucion() {
  // El código está en la dirección de la página, que solo existe en el navegador.
  use(browser("Lee el enlace de la dirección de la página."));

  const { idioma, t, f } = useIdioma();
  const [enlace] = useState(() => new URLSearchParams(window.location.search).get("e"));
  const [devolucion, setDevolucion] = useState<Estado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cambiandoCuenta, setCambiandoCuenta] = useState(false);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    if (!enlace || !API_URL) return;
    let cancelado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const consultar = async (vez: number) => {
      try {
        const r = await fetch(`${API_URL}/devoluciones/${encodeURIComponent(enlace)}`);
        const datos = await r.json();
        if (cancelado) return;
        if (!r.ok) {
          setError(
            mensajeDeError(
              datos,
              idioma,
              idioma === "es" ? "No pudimos revisar tu devolución." : "We could not check your refund.",
            ),
          );
          return;
        }
        setDevolucion(datos as Estado);
        setError(null);
        if (datos.estado === "enviada") {
          const espera = vez < CONSULTAS_SEGUIDAS ? ESPERA_MS : ESPERA_LARGA_MS;
          temporizador = setTimeout(() => void consultar(vez + 1), espera);
        }
      } catch {
        if (!cancelado) setError(SIN_CONEXION[idioma]);
      }
    };
    void consultar(1);
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [enlace, vuelta, idioma]);

  if (!API_URL) return <FaltaConfiguracion />;
  if (!enlace || error) {
    return (
      <>
        <Cabeza sello="mal" titulo={t("No pudimos abrir tu devolución", "We could not open your refund")}>
          <p>
            {error ??
              t(
                "Este enlace no está completo. Ábrelo otra vez desde el mensaje.",
                "This link is not complete. Open it again from the message.",
              )}
          </p>
        </Cabeza>
        <div className="acciones">
          {error === SIN_CONEXION[idioma] && (
            <button type="button" className="btn btn-sol" onClick={() => window.location.reload()}>
              {t("Intentar otra vez", "Try again")}
            </button>
          )}
          <BotonWhatsApp
            mensaje={t("Hola, necesito ayuda con mi devolución.", "Hi, I need help with my refund.")}
          />
        </div>
      </>
    );
  }
  if (!devolucion) return <HojaCargando texto={t("Buscando tu devolución…", "Finding your refund…")} />;

  const { codigo, estado, valor, limite, hechaEn, problema, simulada, confirma, resuelta, bancos } = devolucion;
  const cuenta = devolucion.cuenta;
  const monto = <b className="num whitespace-nowrap">{f.dinero(valor)}</b>;
  const pasos = (actual: number) => (
    <LineaDeTiempo actual={actual} codigo={codigo} cuenta={cuenta} limite={limite} hechaEn={hechaEn} />
  );

  if (estado === "hecha") {
    return (
      <Confirmar
        enlace={enlace}
        confirma={confirma}
        resuelta={resuelta}
        alResponder={() => setVuelta((v) => v + 1)}
        resumen={
          // La hora termina en punto ("3:32 p. m."), así que no va al final de la frase.
          <>
            {hechaEn
              ? t(`El ${f.fechaYHora(hechaEn)} te mandamos`, `On ${f.fechaYHora(hechaEn)} we sent`)
              : t("Te mandamos", "We sent")}{" "}
            {monto}
            {cuenta && t(` a tu cuenta ${cuenta}`, ` to your account ${cuenta}`)}.
          </>
        }
      >
        {simulada && <EsDePrueba />}
        {pasos(confirma === "llego" ? 4 : 3)}
      </Confirmar>
    );
  }
  if (estado === "enviada") {
    return (
      <>
        <Cabeza sello="girando" titulo={t("Tu plata va en camino", "Your money is on its way")}>
          <p>
            {t("Mandamos", "We sent")} {monto} {t("a tu cuenta", "to your account")} {cuenta}.{" "}
            {t(
              "Esta página cambia sola cuando el banco confirme.",
              "This page updates itself once the bank confirms.",
            )}
          </p>
        </Cabeza>
        {simulada && <EsDePrueba />}
        {pasos(2)}
      </>
    );
  }
  if (cuenta && !cambiandoCuenta) {
    return (
      <>
        <Cabeza sello="ok" titulo={t("Ya tenemos tu cuenta", "We have your account")}>
          <p>
            {t("Te vamos a devolver", "We will refund")} {monto} {t("a", "to")} {cuenta},{" "}
            {t(`a más tardar el ${f.diaYMes(limite)}`, `by ${f.diaYMes(limite)} at the latest`)}.
          </p>
        </Cabeza>
        {pasos(2)}
        <div className="acciones">
          <button type="button" className="btn btn-linea" onClick={() => setCambiandoCuenta(true)}>
            {t("Cambiar la cuenta", "Change the account")}
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <Cabeza titulo={t("¿A dónde te mandamos la plata?", "Where should we send your money?")}>
        <p>
          {t("Te vamos a devolver", "We are refunding")} {monto}{" "}
          {t(`de tu reserva ${codigo}`, `for your booking ${codigo}`)}.{" "}
          {t(
            `La recibes a más tardar el ${f.diaYMes(limite)}.`,
            `You will get it by ${f.diaYMes(limite)} at the latest.`,
          )}
        </p>
      </Cabeza>
      {problema && (
        <Aviso tono="mal" titulo={t("Necesitamos otra cuenta", "We need another account")}>
          <p>
            {deLaApi(
              problema,
              idioma,
              "The transfer to the account you gave us did not go through. Please enter another one.",
            )}
          </p>
        </Aviso>
      )}
      {pasos(1)}
      <FormularioCuenta
        enlace={enlace}
        bancos={bancos}
        alGuardar={() => {
          setCambiandoCuenta(false);
          setVuelta((v) => v + 1);
        }}
        alVolver={cuenta ? () => setCambiandoCuenta(false) : undefined}
      />
    </>
  );
}

/** Los cuatro pasos de la devolución. `actual` es el que falta: con 4, ya terminó. */
function LineaDeTiempo({
  actual,
  codigo,
  cuenta,
  limite,
  hechaEn,
}: {
  actual: number;
  codigo: string | null;
  cuenta: string | null;
  limite: string;
  hechaEn: string | null;
}) {
  const { t, f } = useIdioma();
  const pasos = [
    [t("Reserva cancelada", "Booking cancelled"), codigo],
    [t("Nos dices a qué cuenta", "You tell us the account"), actual > 1 && cuenta],
    [
      t("Te mandamos la plata", "We send the money"),
      hechaEn && actual > 2
        ? f.fechaYHora(hechaEn)
        : t(`A más tardar el ${f.diaYMes(limite)}`, `By ${f.diaYMes(limite)} at the latest`),
    ],
    [t("Confirmas que te llegó", "You confirm it arrived"), null],
  ];
  return (
    <ol className="linea-tiempo">
      {pasos.map(([nombre, detalle], i) => (
        <li
          key={i}
          className={i < actual ? "hecho" : i === actual ? "ahora" : undefined}
          aria-current={i === actual ? "step" : undefined}
        >
          <i>{i < actual && <Icono nombre="chulo" grosor={3.2} />}</i>
          <div>
            <b>{nombre}</b>
            {detalle && <p className="chico">{detalle}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function EsDePrueba() {
  const { t } = useIdioma();
  return (
    <p>
      <span className="insignia insignia-espera whitespace-normal">
        {t("Es un giro simulado: no se movió plata.", "This is a simulated transfer: no money was moved.")}
      </span>
    </p>
  );
}

/** Le pregunta al huésped si le llegó. Si dice que no, al anfitrión le sale una alerta. */
function Confirmar({
  enlace,
  confirma,
  resuelta,
  alResponder,
  resumen,
  children,
}: {
  enlace: string;
  confirma: Estado["confirma"];
  resuelta: boolean;
  alResponder: () => void;
  /** Cuánto se mandó, a dónde y cuándo. */
  resumen: ReactNode;
  children: ReactNode;
}) {
  const { idioma, t } = useIdioma();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function responder(llego: boolean) {
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`${API_URL}/devoluciones/${encodeURIComponent(enlace)}/confirmar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ llego }),
      });
      const datos = await r.json();
      if (r.ok) alResponder();
      else {
        setError(
          mensajeDeError(
            datos,
            idioma,
            t("No se pudo guardar. Intenta de nuevo.", "We could not save it. Please try again."),
          ),
        );
      }
    } catch {
      setError(SIN_CONEXION[idioma]);
    }
    setEnviando(false);
  }

  return (
    <>
      {confirma === "llego" ? (
        <Cabeza sello="ok" titulo={t("Gracias por confirmar", "Thanks for confirming")}>
          <p>
            {t(
              "La devolución quedó cerrada. Ojalá nos visites en otras fechas.",
              "Your refund is closed. We hope to see you on other dates.",
            )}
          </p>
          <p className="chico">{resumen}</p>
        </Cabeza>
      ) : confirma === null ? (
        <Cabeza titulo={t("Ya te mandamos la plata. ¿Te llegó?", "We sent your money. Did you get it?")}>
          <p>{resumen}</p>
        </Cabeza>
      ) : resuelta ? (
        <Cabeza sello="espera" titulo={t("La plata figura como entregada", "The money shows as delivered")}>
          <p>
            {t(
              "Las cabañas ya revisaron. Si todavía no la ves en tu cuenta, escríbenos por WhatsApp.",
              "We have checked it. If you still do not see it in your account, message us on WhatsApp.",
            )}
          </p>
          <p className="chico">{resumen}</p>
        </Cabeza>
      ) : (
        <Cabeza sello="espera" titulo={t("Vamos a buscar tu devolución", "We are looking into your refund")}>
          <p>
            {t(
              "Ya le avisamos al equipo que no te ha llegado y te van a escribir. Si te llega antes, cuéntanos.",
              "We told the team it has not arrived and they will message you. If it arrives before that, let us know.",
            )}
          </p>
          <p className="chico">{resumen}</p>
        </Cabeza>
      )}
      {confirma !== "llego" && (
        <div className="acciones">
          <button
            type="button"
            className="btn btn-sol"
            disabled={enviando}
            onClick={() => void responder(true)}
          >
            {confirma === "no_llego" ? t("Ya me llegó", "It just arrived") : t("Sí, me llegó", "Yes, I got it")}
          </button>
          {confirma === null ? (
            <button
              type="button"
              className="btn btn-linea"
              disabled={enviando}
              onClick={() => void responder(false)}
            >
              {t("No me ha llegado", "It has not arrived")}
            </button>
          ) : (
            <BotonWhatsApp
              mensaje={t(
                "Hola, todavía no me ha llegado mi devolución.",
                "Hi, my refund has not arrived yet.",
              )}
            />
          )}
        </div>
      )}
      {error && <Aviso tono="mal" titulo={error} />}
      {children}
    </>
  );
}

function FormularioCuenta({
  enlace,
  bancos,
  alGuardar,
  alVolver,
}: {
  enlace: string;
  bancos: Estado["bancos"];
  alGuardar: () => void;
  /** Si ya había una cuenta, para dejarla como estaba. */
  alVolver?: () => void;
}) {
  const { idioma, t } = useIdioma();
  const [banco, setBanco] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esBilletera = BILLETERAS.includes(banco);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const campos = Object.fromEntries(new FormData(evento.currentTarget));
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`${API_URL}/devoluciones/${encodeURIComponent(enlace)}/cuenta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Nequi y Daviplata son cuentas de ahorros, así que no se pregunta.
        body: JSON.stringify({ tipoCuenta: "AHORROS", ...campos }),
      });
      const datos = await r.json();
      if (r.ok) return alGuardar();
      setError(
        mensajeDeError(
          datos,
          idioma,
          t("Revisa los datos e intenta de nuevo.", "Check your details and try again."),
        ),
      );
    } catch {
      setError(SIN_CONEXION[idioma]);
    }
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <div className="campos">
        <Campo
          className="campo-ancho"
          etiqueta={t("Nombre completo del titular", "Account holder's full name")}
          name="titular"
          autoComplete="name"
          required
          minLength={5}
        />
        <Lista etiqueta={t("Documento", "ID type")} name="tipoDocumento">
          <option value="CC">{t("Cédula de ciudadanía", "Colombian ID (C.C.)")}</option>
          <option value="CE">{t("Cédula de extranjería", "Foreign resident ID (C.E.)")}</option>
          <option value="NIT">NIT</option>
        </Lista>
        <Campo
          etiqueta={t("Número de documento", "ID number")}
          name="documento"
          inputMode="numeric"
          autoComplete="off"
          required
        />
        <Lista
          etiqueta={t("Banco", "Bank")}
          name="banco"
          required
          value={banco}
          onChange={(e) => setBanco(e.target.value)}
        >
          <option value="" disabled>
            {t("Escoge uno", "Choose one")}
          </option>
          {bancos.map((b) => (
            <option key={b.codigo} value={b.codigo}>
              {b.nombre}
            </option>
          ))}
        </Lista>
        {!esBilletera && (
          <Lista etiqueta={t("Tipo de cuenta", "Account type")} name="tipoCuenta">
            <option value="AHORROS">{t("Ahorros", "Savings")}</option>
            <option value="CORRIENTE">{t("Corriente", "Checking")}</option>
          </Lista>
        )}
        <Campo
          etiqueta={
            esBilletera ? t("Celular de la cuenta", "Account phone number") : t("Número de cuenta", "Account number")
          }
          name="cuenta"
          inputMode="numeric"
          autoComplete="off"
          required
        />
        <Campo
          className="campo-ancho"
          etiqueta={t("Correo", "Email")}
          name="correo"
          type="email"
          autoComplete="email"
          required
        />
      </div>

      <p className="chico">
        {t(
          "Usamos estos datos solo para devolverte la plata. Nunca te pedimos la clave ni códigos del banco. Si no tienes cuenta en Colombia, escríbenos.",
          "We only use these details to send your refund. We never ask for your PIN, password or bank codes. If you do not have a Colombian account, message us.",
        )}{" "}
        <BotonWhatsApp
          className="enlace"
          mensaje={t(
            "Hola, necesito que me devuelvan la plata de mi reserva y no tengo cuenta en Colombia.",
            "Hi, I need a refund for my booking and I do not have a Colombian bank account.",
          )}
        />
      </p>
      {error && <Aviso tono="mal" titulo={error} />}
      <div className="acciones">
        <button type="submit" className="btn btn-sol btn-grande" disabled={enviando}>
          {enviando ? t("Guardando…", "Saving…") : t("Guardar la cuenta", "Save the account")}
        </button>
        {alVolver && (
          <button type="button" className="btn btn-linea" onClick={alVolver} disabled={enviando}>
            {t("Dejar la que estaba", "Keep the previous one")}
          </button>
        )}
      </div>

      {ES_DEMO && (
        <div className="politica gap-1 text-[15px]">
          <p>
            <b>{t("Devoluciones de prueba", "Test refunds")}</b>
          </p>
          <p>
            {t(
              "Nequi 3991111111: la plata llega. Nequi 3992222222: el banco la rechaza. Nequi 3993333333: no hay saldo. No escribas datos reales.",
              "Nequi 3991111111: the money arrives. Nequi 3992222222: the bank rejects it. Nequi 3993333333: not enough balance. Do not enter real details.",
            )}
          </p>
        </div>
      )}
    </form>
  );
}

export function Lista({ etiqueta, className = "", ...props }: { etiqueta: string } & ComponentProps<"select">) {
  return (
    <label className={`campo ${className}`}>
      <span>{etiqueta}</span>
      <select {...props} />
    </label>
  );
}
