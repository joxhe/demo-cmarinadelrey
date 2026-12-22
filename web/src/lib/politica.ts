// La política de cancelación la escribe la API (textoPolitica, en
// api/src/lib/devoluciones.ts) en frases: es lo que el huésped acepta. Aquí solo
// se ordena para leerla mejor y se pasa al inglés. Una frase que no se reconozca
// (porque cambió en la API) sale tal cual, en español: nunca se esconde.

import type { Idioma } from "./idiomas";

export type PoliticaVisible = {
  /** "4 días o más de anticipación" → "Te devolvemos la mitad del anticipo". */
  reglas: { cuando: string; que: string }[];
  /** El retracto, los plazos y lo demás, en frases sueltas. */
  notas: { texto: string; idioma: Idioma }[];
};

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

const enComas = (valor: string) => valor.replace(/\$\s*([\d.]+)/, (_, n: string) => `COP\u00a0${n.replace(/\./g, ",")}`);

/** Devuelve null si no reconoce el texto. */
function alIngles(texto: string, traducciones: [RegExp, (...partes: string[]) => string][]): string | null {
  for (const [patron, traducir] of traducciones) {
    const partes = patron.exec(texto);
    if (partes) return traducir(...partes.slice(1));
  }
  return null;
}

const CUANDO: [RegExp, (...p: string[]) => string][] = [
  [/^con (\d+) días o más de anticipación$/, (n) => `${n} or more days before you arrive`],
  [/^(\d+) días? antes de tu llegada$/, (n) => `${n} ${n === "1" ? "day" : "days"} before you arrive`],
  [/^(\d+) o (\d+) días antes de tu llegada$/, (a, b) => `${a} or ${b} days before you arrive`],
  [/^entre (\d+) y (\d+) días antes de tu llegada$/, (a, b) => `${a} to ${b} days before you arrive`],
  [/^el día antes o el mismo día, o si no llegas$/, () => "The day before, the same day or no-show"],
  [/^el mismo día, o si no llegas$/, () => "The same day or no-show"],
  [/^con menos de (\d+) días de anticipación, o si no llegas$/, (n) => `Less than ${n} days before, or no-show`],
];

const QUE: [RegExp, (...p: string[]) => string][] = [
  [/^te devolvemos el (\d+) % del anticipo$/, (n) => `We refund ${n}% of your deposit`],
  [/^te devolvemos todo el anticipo$/, () => "We refund your full deposit"],
  [
    /^te devolvemos el anticipo, menos la comisión de la pasarela de pagos(?: \((.+)\))?$/,
    (valor) => `We refund your deposit, minus the payment fee${valor ? ` (${enComas(valor)})` : ""}`,
  ],
  [/^no hay devolución$/, () => "No refund"],
];

const NOTAS: [RegExp, (...p: string[]) => string][] = [
  [
    /^Si tu llegada es (\d+) días o más después de reservar, tienes derecho a retractarte en los (\d+) días hábiles siguientes a la reserva, antes de tu llegada\. En ese caso te devolvemos todo, sin descuentos\.$/,
    (a, b) =>
      `If you arrive ${a} or more days after booking, you can withdraw within ${b} business days of booking, before you arrive. In that case we refund everything, with no deductions.`,
  ],
  [/^Si nosotros cancelamos, te devolvemos todo\.$/, () => "If we cancel, we refund everything."],
  [
    /^Las devoluciones se hacen en máximo (\d+) días calendario\.$/,
    (n) => `Refunds take up to ${n} calendar days.`,
  ],
];

export function ordenarPolitica(frases: string[], idioma: Idioma): PoliticaVisible {
  const visible: PoliticaVisible = { reglas: [], notas: [] };
  for (const frase of frases) {
    const regla = /^Si cancelas (.+?), (te devolvemos .+|no hay devolución)\.$/.exec(frase);
    if (regla) {
      const [, cuando, que] = regla;
      if (idioma === "es") {
        visible.reglas.push({ cuando: mayuscula(cuando), que: mayuscula(que) });
        continue;
      }
      const traducido = { cuando: alIngles(cuando, CUANDO), que: alIngles(que, QUE) };
      if (traducido.cuando && traducido.que) {
        visible.reglas.push({ cuando: traducido.cuando, que: traducido.que });
        continue;
      }
    }
    const nota = idioma === "en" ? alIngles(frase, NOTAS) : null;
    visible.notas.push(nota ? { texto: nota, idioma: "en" } : { texto: frase, idioma: "es" });
  }
  return visible;
}
