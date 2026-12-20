import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const llave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Si faltan las variables de web/.env.local, la página lo avisa en vez de romperse. */
export const supabaseConfigurado = Boolean(url && llave);

let cliente: SupabaseClient | null = null;

/**
 * Cliente de Supabase para el navegador. Usa la llave publicable, así que solo
 * puede leer lo que las políticas permiten: cabañas, tarifas, temporadas y
 * disponibilidad. Se crea la primera vez que se pide, no al importar el archivo,
 * para que la compilación no dependa de las variables.
 */
export function obtenerSupabase(): SupabaseClient {
  if (!url || !llave) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en web/.env.local",
    );
  }
  cliente ??= createClient(url, llave, { auth: { persistSession: false } });
  return cliente;
}

let clientePanel: SupabaseClient | null = null;

/**
 * Cliente para el panel del anfitrión. Es aparte porque este sí guarda la sesión
 * en el navegador, para no pedir la contraseña cada vez que se abre.
 */
export function obtenerSupabasePanel(): SupabaseClient {
  if (!url || !llave) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en web/.env.local",
    );
  }
  clientePanel ??= createClient(url, llave, { auth: { storageKey: "panel-marina-del-rey" } });
  return clientePanel;
}
