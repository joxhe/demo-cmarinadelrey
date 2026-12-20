import type { ComponentProps, ReactNode } from "react";

const BOTON = "rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60";
const ESTILOS = {
  principal: "bg-teal-700 text-white hover:bg-teal-800",
  secundario: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
  peligro: "bg-red-700 text-white hover:bg-red-800",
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
      className={`inline-block ${BOTON} ${ESTILOS[estilo]}`}
    />
  );
}

export function Campo({ etiqueta, ...props }: { etiqueta: string } & ComponentProps<"input">) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{etiqueta}</span>
      <input
        {...props}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/30"
      />
    </label>
  );
}

export function MensajeError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      {children}
    </p>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}
