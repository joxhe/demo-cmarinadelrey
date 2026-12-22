import type { ReactNode } from "react";
import Icono, { type NombreIcono } from "./Icono";

const TONOS = {
  ok: { clase: "aviso-ok", icono: "chulo" },
  mal: { clase: "aviso-mal", icono: "error" },
  espera: { clase: "aviso-espera", icono: "reloj" },
  neutro: { clase: "", icono: "informacion" },
} satisfies Record<string, { clase: string; icono: NombreIcono }>;

/** Un recuadro dentro de una página: algo salió bien, algo falló o hay que tener en cuenta algo. */
export function Aviso({
  tono = "neutro",
  icono,
  titulo,
  children,
}: {
  tono?: keyof typeof TONOS;
  icono?: NombreIcono;
  titulo?: ReactNode;
  children?: ReactNode;
}) {
  const estilo = TONOS[tono];
  return (
    <div className={`aviso ${estilo.clase}`} role={tono === "mal" ? "alert" : undefined}>
      <Icono nombre={icono ?? estilo.icono} />
      <div className="flex flex-col gap-1">
        {titulo && <b>{titulo}</b>}
        {children}
      </div>
    </div>
  );
}

/** El encabezado de una página de enlace: un sello con el resultado, el título y qué sigue. */
export function Cabeza({
  sello,
  titulo,
  children,
}: {
  sello?: "ok" | "mal" | "espera" | "neutro" | "girando";
  titulo: ReactNode;
  children?: ReactNode;
}) {
  const icono = { ok: "chulo", mal: "alerta", espera: "reloj", neutro: "menos" } as const;
  return (
    <div className="cabeza" role={sello === "mal" ? "alert" : "status"}>
      {sello === "girando" ? (
        <span className="gira text-mar" style={{ width: 56, height: 56 }} aria-hidden />
      ) : (
        sello && (
          <span className={`sello sello-${sello}`}>
            <Icono nombre={icono[sello]} grosor={sello === "espera" ? 2.6 : 3} />
          </span>
        )
      )}
      <h1>{titulo}</h1>
      {children}
    </div>
  );
}

/** Lo que se ve mientras carga una página de enlace. */
export function HojaCargando({ texto }: { texto: string }) {
  return (
    <div role="status" className="flex flex-col gap-4">
      <p className="flex items-center gap-3">
        <span className="gira" aria-hidden />
        {texto}
      </p>
      <span className="hueso h-11 w-4/5" />
      <span className="hueso h-56" />
      <span className="hueso h-14" />
    </div>
  );
}
