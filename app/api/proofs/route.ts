import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { getActiveLoginSession } from '../../_utils/auth/session'
import { getR2Client, getR2Config, isOwnedProofKey } from '../../_utils/r2'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const activeSession = await getActiveLoginSession()
  if (activeSession.status === 'unauthenticated' || activeSession.status === 'inactive') {
    return Response.json({ error: 'Sesi login berakhir atau telah dipindahkan ke perangkat lain.' }, { status: 401 })
  }
  if (activeSession.status === 'unavailable') {
    return Response.json({ error: activeSession.message }, { status: 503 })
  }

  try {
    const key = new URL(request.url).searchParams.get('key')
    if (!key || !isOwnedProofKey(key, activeSession.session.userId)) {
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
