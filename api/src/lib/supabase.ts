import { createClient } from '@supabase/supabase-js'

/**
 * Cliente de Supabase con la llave secreta. Se salta las políticas de RLS, así
 * que solo se usa dentro del Worker y nunca se manda al navegador.
 */
export function supabaseServidor(env: Env) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export type ClienteSupabase = ReturnType<typeof supabaseServidor>

/** Código de Postgres cuando una reserva se cruza con otra (restricción reservas_sin_cruce). */
export const CRUCE_DE_RESERVAS = '23P01'
