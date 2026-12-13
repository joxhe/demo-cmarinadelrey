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
