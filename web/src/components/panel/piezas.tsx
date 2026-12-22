import type { ComponentProps, ReactNode } from "react";
import Icono from "@/components/base/Icono";

const BOTON = "btn btn-chico";
const ESTILOS = {
  principal: "btn-sol",
  secundario: "btn-linea",
  peligro: "btn-peligro",
};
type Estilo = keyof typeof ESTILOS;

export function Boton({ estilo = "principal", ...props }: { estilo?: Estilo } & ComponentProps<"button">) {
  return <button type="button" {...props} className={`${BOTON} ${ESTILOS[estilo]}`} />;
}

/** Un enlace que se ve como botón y abre otra pestaña. */
export function BotonEnlace({ estilo = "secundario", ...props }: { estilo?: Estilo } & ComponentProps<"a">) {
  return (
    <a
      target="_blank"
      rel="noreferrer"
      {...props}
      className={`${BOTON} ${ESTILOS[estilo]}`}
    />
  );
}

export function Campo({ etiqueta, ...props }: { etiqueta: string } & ComponentProps<"input">) {
  return (
    <label className="campo">
      <span>{etiqueta}</span>
      <input {...props} />
    </label>
  );
}

export function MensajeError({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="aviso aviso-mal px-4 py-3">
      <Icono nombre="error" />
      <p>{children}</p>
    </div>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md bg-cal px-5 py-8 text-center text-tinta2">{children}</p>
  );
}
