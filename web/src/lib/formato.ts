/** 1500000 → "$ 1.500.000" */
export const pesos = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "2027-01-10" → "dom, 10 ene". La fecha es un día del calendario, sin hora. */
export const mostrarFecha = (texto: string) => formatoFecha.format(new Date(`${texto}T00:00:00Z`));

const formatoHora = new Intl.DateTimeFormat("es-CO", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Bogota",
});

/** Instante → "3:45 p. m." en hora de Colombia. */
export const mostrarHora = (instante: string) => formatoHora.format(new Date(instante));
