import { createClient as createAdminSupabaseClient } from '@supabase/supabase-js'
import { createClient as createServerSupabaseClient } from '../supabase/server'

export const appSessionDurationMs = 24 * 60 * 60 * 1000
export const appSessionMigrationName = '20261201070000_enforce_device_sessions.sql'

export type VerifiedSession = {
  userId: string
  sessionId: string
  email: string | null
}

export type ActiveSessionCheck =
  | { status: 'active'; session: VerifiedSession; loginNik: string; expiresAt: string }
  | { status: 'unauthenticated' }
  | { status: 'inactive' }
  | { status: 'unavailable'; message: string }

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) return null

  return createAdminSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function getVerifiedSession(): Promise<VerifiedSession | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !anonKey) return null

  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.auth.getClaims()
  if (error || !data?.claims) return null

  const { sub, session_id: sessionId, email } = data.claims
  if (typeof sub !== 'string' || typeof sessionId !== 'string') return null

  return {
    userId: sub,
    sessionId,
    email: typeof email === 'string' ? email : null,
  }
}

function isMissingSessionTable(error: { code?: string }) {
  return error.code === '42P01' || error.code === 'PGRST205'
}

export async function getActiveLoginSession(): Promise<ActiveSessionCheck> {
  const session = await getVerifiedSession()
  if (!session) return { status: 'unauthenticated' }

  const admin = createAdminClient()
  if (!admin) {
    return {
      status: 'unavailable',
      message: 'SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.',
    }
  }

  const { data: activeSession, error: sessionError } = await admin
    .from('active_login_sessions')
    .select('login_nik, expires_at')
    .eq('session_id', session.sessionId)
    .eq('user_id', session.userId)
    .maybeSingle()

  if (sessionError) {
    console.error('Active session lookup failed:', sessionError.message)
    return {
      status: 'unavailable',
      message: isMissingSessionTable(sessionError)
        ? `Migrasi sesi belum dijalankan. Jalankan ${appSessionMigrationName} di Supabase.`
        : 'Sesi tidak dapat diverifikasi. Silakan coba lagi.',
    }
  }
  if (!activeSession || Date.parse(activeSession.expires_at) <= Date.now()) {
    return { status: 'inactive' }
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id')
    .eq('id', session.userId)
    .eq('nik', activeSession.login_nik)
    .maybeSingle()

  if (profileError) {
    console.error('Active session profile lookup failed:', profileError.message)
    return { status: 'unavailable', message: 'Sesi tidak dapat diverifikasi. Silakan coba lagi.' }
  }

  if (!profile) {
    const { data: familyNik, error: familyError } = await admin
      .from('family_niks')
      .select('owner_user_id')
      .eq('owner_user_id', session.userId)
      .eq('nik', activeSession.login_nik)
      .maybeSingle()

    if (familyError) {
      console.error('Active family session lookup failed:', familyError.message)
      return { status: 'unavailable', message: 'Sesi tidak dapat diverifikasi. Silakan coba lagi.' }
    }
    if (!familyNik) return { status: 'inactive' }
  }

  return {
    status: 'active',
    session,
    loginNik: activeSession.login_nik,
    expiresAt: activeSession.expires_at,
  }
}

export function getSessionMigrationError(error: { code?: string; message: string }) {
  if (isMissingSessionTable(error)) {
    return `Migrasi sesi belum dijalankan. Jalankan ${appSessionMigrationName} di Supabase.`
  }
  if (error.code === '42501') {
    return 'Supabase menolak perubahan sesi. Periksa hak akses service role dan kebijakan tabel.'
  }
  return 'Sesi tidak dapat disimpan. Periksa konfigurasi Supabase lalu coba lagi.'
}
