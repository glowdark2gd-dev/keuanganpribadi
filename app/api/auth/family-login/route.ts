import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

async function authenticateOwner(
  supabaseUrl: string,
  anonKey: string,
  serviceRoleKey: string,
  ownerId: string,
  password: string
) {
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  })
  const { data: owner, error: ownerError } = await adminClient.auth.admin.getUserById(ownerId)
  if (ownerError || !owner.user?.email) {
    console.error('Login account lookup failed:', ownerError?.message || 'Account email is missing.')
    return { error: 'Login tidak dapat diproses.', status: 500 } as const
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  })
  const { data, error: signInError } = await authClient.auth.signInWithPassword({
    email: owner.user.email,
    password
  })

  if (signInError || !data.session) {
    return { error: 'NIK atau password salah.', status: 401 } as const
  }

  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token
  } as const
}

export async function POST(request: Request) {
  let credentials: { nik?: unknown; password?: unknown; intent?: unknown }
  try {
    credentials = await request.json()
  } catch {
    return json({ error: 'Permintaan login tidak valid.' }, 400)
  }

  const { nik, password, intent } = credentials
  if (
    typeof nik !== 'string' ||
    !/^\d{16}$/.test(nik)
  ) {
    return json({ error: 'NIK atau password salah.' }, 401)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !anonKey) {
    return json({ error: 'Layanan Supabase belum dikonfigurasi. Periksa URL dan anon key.' }, 503)
  }
  if (!serviceRoleKey) {
    return json({
      error: 'Login NIK keluarga belum dikonfigurasi. Tambahkan SUPABASE_SERVICE_ROLE_KEY di environment variables Netlify, lalu deploy ulang.'
    }, 503)
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  })

  if (intent === 'check-registration') {
    if (typeof password !== 'string' || password.length === 0 || password.length > 256) {
      return json({ error: 'NIK atau password salah.' }, 401)
    }

    const { data: alias, error: aliasError } = await adminClient
      .from('family_niks')
      .select('owner_user_id')
      .eq('nik', nik)
      .maybeSingle()
    if (aliasError) {
      console.error('Family registration lookup failed:', aliasError.message)
      return json({ error: 'Pendaftaran tidak dapat diproses.' }, 500)
    }
    if (alias) {
      const session = await authenticateOwner(
        supabaseUrl,
        anonKey,
        serviceRoleKey,
        alias.owner_user_id,
        password
      )
      if ('error' in session) return json({ error: session.error }, session.status)
      return json({ ...session, familyAccount: true })
    }
    return json({ available: true })
  }

  if (
    typeof password !== 'string' ||
    password.length === 0 ||
    password.length > 256 ||
    intent !== undefined
  ) {
    return json({ error: 'NIK atau password salah.' }, 401)
  }

  const { data: familyAlias, error: aliasError } = await adminClient
    .from('family_niks')
    .select('owner_user_id')
    .eq('nik', nik)
    .maybeSingle()

  if (aliasError) {
    console.error('Family login alias lookup failed:', aliasError.message)
    return json({ error: 'Login tidak dapat diproses.' }, 500)
  }

  let ownerId = familyAlias?.owner_user_id
  if (!ownerId) {
    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('id')
      .eq('nik', nik)
      .maybeSingle()

    if (profileError) {
      console.error('Login profile lookup failed:', profileError.message)
      return json({ error: 'Login tidak dapat diproses.' }, 500)
    }
    ownerId = profile?.id
  }

  if (!ownerId) return json({ error: 'NIK atau password salah.' }, 401)

  const session = await authenticateOwner(supabaseUrl, anonKey, serviceRoleKey, ownerId, password)
  if ('error' in session) return json({ error: session.error }, session.status)
  return json(session)
}
