import type { ReactNode } from "react";

export type Pregunta = { pregunta: string; respuesta: ReactNode; abierta?: boolean } | false;

/** Preguntas que se abren y se cierran. Las que van en `false` no se muestran. */
export default function Preguntas({ lista }: { lista: Pregunta[] }) {
  return (
    <div className="preguntas">
      {lista.map(
        (p) =>
          p && (
            <details key={p.pregunta} open={p.abierta}>
              <summary>{p.pregunta}</summary>
              <div>{p.respuesta}</div>
            </details>
          ),
      )}
    </div>
  );
}
