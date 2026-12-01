import {
  appSessionDurationMs,
  createAdminClient,
  getActiveLoginSession,
  getSessionMigrationError,
  getVerifiedSession,
} from '../../../_utils/auth/session'

export const runtime = 'nodejs'

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return json({ error: 'Permintaan sesi tidak valid.' }, 400)
  }

  const nik = typeof payload === 'object' && payload !== null && 'nik' in payload
    ? payload.nik
    : undefined
  const intent = typeof payload === 'object' && payload !== null && 'intent' in payload
    ? payload.intent
    : undefined

  if (
    typeof nik !== 'string' ||
    !/^\d{16}$/.test(nik) ||
    (intent !== undefined && intent !== 'signup')
  ) {
    return json({ error: 'NIK atau tujuan sesi tidak valid.' }, 400)
  }

  const session = await getVerifiedSession()
  if (!session) return json({ error: 'Silakan masuk kembali.' }, 401)

  const admin = createAdminClient()
  if (!admin) {
    return json({ error: 'SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.' }, 503)
  }

  if (intent === 'signup') {
    if (session.email?.toLowerCase() !== `${nik}@keuangan.local`) {
      return json({ error: 'NIK tidak cocok dengan akun yang baru dibuat.' }, 403)
    }

    const { error: profileError } = await admin
      .from('profiles')
      .insert({ id: session.userId, nik })

    if (profileError) {
      console.error('New profile registration failed:', profileError.message)
      return json({
        error: profileError.code === '23505'
          ? 'NIK ini sudah terdaftar pada akun lain.'
          : 'Profil tidak dapat dibuat. Periksa konfigurasi tabel profiles di Supabase.',
      }, profileError.code === '23505' ? 409 : 503)
    }
  } else {
    const { data: familyNik, error: familyError } = await admin
      .from('family_niks')
      .select('owner_user_id')
      .eq('nik', nik)
      .maybeSingle()

    if (familyError) {
      console.error('Login NIK lookup failed:', familyError.message)
      return json({ error: getSessionMigrationError(familyError) }, 503)
    }

    let ownerUserId = familyNik?.owner_user_id
    if (!ownerUserId) {
      const { data: profile, error: profileError } = await admin
        .from('profiles')
        .select('id')
        .eq('nik', nik)
        .maybeSingle()

      if (profileError) {
        console.error('Login profile lookup failed:', profileError.message)
        return json({ error: 'NIK tidak dapat diverifikasi.' }, 503)
      }
      ownerUserId = profile?.id
    }

    if (!ownerUserId || ownerUserId !== session.userId) {
      return json({ error: 'NIK tidak cocok dengan akun yang sedang masuk.' }, 403)
    }
  }

  const now = new Date()
  const expiresAt = new Date(now.getTime() + appSessionDurationMs).toISOString()
  const { error: upsertError } = await admin
    .from('active_login_sessions')
    .upsert({
      session_id: session.sessionId,
      login_nik: nik,
      user_id: session.userId,
      created_at: now.toISOString(),
      expires_at: expiresAt,
    }, { onConflict: 'login_nik' })

  if (upsertError) {
    console.error('Active session registration failed:', upsertError.message)
    return json({ error: getSessionMigrationError(upsertError) }, 503)
  }

  return json({ success: true, expiresAt })
}

export async function GET() {
  const check = await getActiveLoginSession()
  if (check.status === 'unauthenticated') {
    return json({ error: 'Silakan masuk kembali.', reason: 'expired' }, 401)
  }
  if (check.status === 'inactive') {
    return json({
      error: 'Sesi telah berakhir atau akun ini masuk dari perangkat lain.',
      reason: 'replaced',
    }, 401)
  }
  if (check.status === 'unavailable') {
    return json({ error: check.message }, 503)
  }

  return json({ active: true, expiresAt: check.expiresAt })
}

export async function DELETE() {
  const session = await getVerifiedSession()
  if (!session) return json({ success: true })

  const admin = createAdminClient()
  if (!admin) {
    return json({ error: 'SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.' }, 503)
  }

  const { error } = await admin
    .from('active_login_sessions')
    .delete()
    .eq('session_id', session.sessionId)
    .eq('user_id', session.userId)

  if (error) {
    console.error('Active session removal failed:', error.message)
    return json({ error: getSessionMigrationError(error) }, 503)
  }

  return json({ success: true })
}
