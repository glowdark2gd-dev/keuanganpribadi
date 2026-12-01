import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { getR2Client, getR2Config, isOwnedProofKey } from '../../_utils/r2'
import { createClient } from '../../_utils/supabase/server'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseAnonKey) {
    return Response.json({ error: 'Supabase belum dikonfigurasi.' }, { status: 503 })
  }

  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return Response.json({ error: 'Silakan login kembali.' }, { status: 401 })
    }

    const key = new URL(request.url).searchParams.get('key')
    if (!key || !isOwnedProofKey(key, user.id)) {
      return Response.json({ error: 'Bukti tidak ditemukan.' }, { status: 404 })
    }

    let bucket: string
    try {
      ({ bucket } = getR2Config())
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'Konfigurasi R2 tidak lengkap.' },
        { status: 503 }
      )
    }

    const url = await getSignedUrl(
      getR2Client(),
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 300 }
    )

    return new Response(null, {
      status: 302,
      headers: {
        Location: url,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    console.error('R2 proof access failed:', error)
    return Response.json({ error: 'Gagal membuka bukti dari Cloudflare R2.' }, { status: 500 })
  }
}
