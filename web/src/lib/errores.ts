// Los mensajes que manda la API están en español. En la página en inglés se buscan
// aquí. Uno que no esté en la lista sale con un texto general, para que el huésped
// no lea un mensaje a medias en otro idioma.

import type { Idioma } from "./idiomas";
import type { Texto } from "./negocio";

export const SIN_CONEXION: Texto = {
  es: "No pudimos conectarnos. Revisa tu internet e intenta otra vez.",
  en: "We could not connect. Check your internet and try again.",
};

const EN_INGLES: Record<string, string> = {
  // General
  "Algo falló en el sistema de reservas. Intenta de nuevo.": "Something went wrong in the booking system. Please try again.",
  // Cotizar y reservar
  "Revisa la fecha de llegada.": "Check your check-in date.",
  "Revisa la fecha de salida.": "Check your check-out date.",
  "La salida debe ser después de la llegada.": "Check-out has to be after check-in.",
  "Máximo 6 huéspedes por cabaña.": "Up to 6 guests per cabin.",
  "La llegada no puede ser en una fecha que ya pasó.": "Check-in can't be in the past.",
  "Desde la página se reservan máximo 30 noches.": "You can book up to 30 nights on this site.",
  "No se pudo calcular la cotización. Intenta de nuevo.": "We could not work out the price. Please try again.",
  "Escoge una cabaña.": "Choose a cabin.",
  "Escribe tu nombre.": "Enter your name.",
  "Revisa el número de celular.": "Check the phone number. If it is not Colombian, start with + and your country code.",
  "Revisa el correo.": "Check the email address.",
  "Para reservar tienes que autorizar el uso de tus datos.": "To book, you need to authorize the use of your data.",
  "Para reservar tienes que aceptar la política de cancelación.": "To book, you need to accept the cancellation policy.",
  "Esa cabaña se acaba de ocupar en esas fechas. Escoge otra.": "That cabin was just taken for those dates. Choose another one.",
  "El precio de esas fechas cambió. Hay que cotizar otra vez.": "The price for those dates changed. Please check it again.",
  "El pago en línea todavía no está configurado (faltan las llaves de Wompi en la API).":
    "Online payment is not set up yet.",
  // Pagos
  "No encontramos ese pago.": "We could not find that payment.",
  "Ese pago no corresponde a ninguna reserva.": "That payment does not match any booking.",
  "Este enlace de pago no es válido. Pide uno nuevo por el chat.": "This payment link is not valid. Ask us for a new one.",
  // Registro de huéspedes
  "Este enlace de registro no es válido. Pídelo de nuevo por el chat.":
    "This registration link is not valid. Ask us for a new one.",
  "Elige el tipo de documento.": "Choose the ID type.",
  "Escribe los nombres.": "Enter the first names.",
  "Los nombres van solo con letras.": "First names can only have letters.",
  "Escribe los apellidos.": "Enter the last names.",
  "Los apellidos van solo con letras.": "Last names can only have letters.",
  "Ese nombre es muy largo.": "That name is too long.",
  "Revisa la fecha de nacimiento.": "Check the date of birth.",
  "Falta la fecha de nacimiento.": "The date of birth is missing.",
  "Falta la nacionalidad.": "The nationality is missing.",
  "Elige el parentesco con el huésped principal.": "Choose the relationship to the main guest.",
  "Falta el parentesco con el huésped principal.": "The relationship to the main guest is missing.",
  "Escribe la ciudad donde vive.": "Enter the city of residence.",
  "Escribe la última ciudad en la que estuvo antes de venir.": "Enter the last city visited before arriving.",
  "Elige el motivo del viaje.": "Choose the reason for the trip.",
  "Faltan los datos del huésped principal.": "The main guest's details are missing.",
  "Falta que autorices el uso de los datos.": "You need to authorize the use of the data.",
  "Revisa el número del pasaporte: solo letras y números.": "Check the passport number: letters and numbers only.",
  "Revisa el número de documento: va solo con números.": "Check the ID number: numbers only.",
  "El huésped principal no se puede registrar con registro civil.":
    "The main guest can't be registered with a birth certificate.",
  "Ese documento ya está en otro huésped.": "That ID is already used for another guest.",
  "No encontramos esa reserva.": "We could not find that booking.",
  "Esta reserva no está confirmada, así que no hay huéspedes que registrar.":
    "This booking is not confirmed, so there are no guests to register.",
  "Este registro ya se reportó a la TRA y no se puede cambiar. Si algo quedó mal, avísanos al llegar.":
    "This registration was already reported and can no longer be changed. If something is wrong, tell us when you arrive.",
  "Son más huéspedes de los que tiene la reserva.": "That is more guests than the booking allows.",
  "No se pudo guardar el registro.": "We could not save the registration.",
  "Esta reserva se canceló, así que no hay huéspedes que registrar.":
    "This booking was cancelled, so there are no guests to register.",
  "Esta reserva no se pagó a tiempo y quedó sin efecto.": "This booking was not paid in time and is no longer active.",
  "Esta reserva todavía no está pagada. Apenas pagues el anticipo, puedes registrar a los huéspedes.":
    "This booking has not been paid yet. You can register the guests as soon as you pay the deposit.",
  "Esta estadía ya terminó.": "This stay has already ended.",
  // Devoluciones
  "Este enlace no es válido. Pídele uno nuevo a las cabañas.": "This link is not valid. Ask us for a new one.",
  "Esta devolución ya se aprobó, y la cuenta no se puede cambiar.":
    "This refund was already approved, so the account can't be changed.",
  "Ya teníamos tu respuesta. Recarga la página para verla.": "We already had your answer. Reload the page to see it.",
  "Dinos si te llegó o no.": "Tell us whether it arrived.",
  "Escribe el nombre completo del titular.": "Enter the account holder's full name.",
  "Escoge el tipo de documento.": "Choose the ID type.",
  "Revisa el número de documento.": "Check the ID number.",
  "Escoge el banco.": "Choose the bank.",
  "Escoge el tipo de cuenta.": "Choose the account type.",
  "Revisa el número de cuenta.": "Check the account number.",
  "Para Nequi o Daviplata escribe el celular, de 10 dígitos.":
    "For Nequi or Daviplata, enter the 10-digit phone number.",
  "No hay saldo suficiente para hacer el giro.": "We could not send the transfer yet. We will try again.",
  "El banco rechazó el giro: esa cuenta no existe.": "The bank rejected the transfer: that account does not exist.",
  // Mi reserva
  "No encontramos una reserva con esos datos.": "No booking matches those details.",
};

function alIngles(mensaje: string): string | null {
  const deQuien = /^(Huésped principal|Acompañante (\d+)): (.+)$/.exec(mensaje);
  if (deQuien) {
    const problema = EN_INGLES[deQuien[3]];
    return problema ? `${deQuien[2] ? `Companion ${deQuien[2]}` : "Main guest"}: ${problema}` : null;
  }
  const sobran = /^Tu reserva es para (\d+) personas?\. Quita a quien sobra\.$/.exec(mensaje);
  if (sobran) return `Your booking is for ${sobran[1]}. Remove anyone extra.`;
  return EN_INGLES[mensaje] ?? null;
}

/** Un texto que mandó la API, en el idioma de la página. */
export const deLaApi = (mensaje: string, idioma: Idioma, general: string) =>
  idioma === "es" ? mensaje : (alIngles(mensaje) ?? general);

/** El error que respondió la API o, si no trajo uno, el general. */
export function mensajeDeError(datos: unknown, idioma: Idioma, general: string): string {
  const error = (datos as { error?: unknown } | null)?.error;
  return typeof error === "string" ? deLaApi(error, idioma, general) : general;
}
