import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getActiveLoginSession } from '../../../_utils/auth/session'
import { getR2Client, getR2Config } from '../../../_utils/r2'

export const runtime = 'nodejs'

const maxFileSize = 5 * 1024 * 1024
const extensionsByType: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  try {
    const activeSession = await getActiveLoginSession()
    if (activeSession.status === 'unauthenticated' || activeSession.status === 'inactive') {
      return json({ error: 'Sesi login berakhir atau telah dipindahkan ke perangkat lain.' }, 401)
    }
    if (activeSession.status === 'unavailable') {
      return json({ error: activeSession.message }, 503)
    }

    let config: ReturnType<typeof getR2Config>
    try {
      config = getR2Config()
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Konfigurasi R2 tidak lengkap.' }, 503)
    }

    const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() || ''
    const extension = extensionsByType[contentType]
    if (!extension) return json({ error: 'Format bukti harus JPG, PNG, WebP, atau GIF.' }, 415)

    const contentLength = Number(request.headers.get('content-length'))
    if (Number.isFinite(contentLength) && contentLength > maxFileSize) {
      return json({ error: 'Ukuran file maksimal 5 MB.' }, 413)
    }

    const reader = request.body?.getReader()
    if (!reader) return json({ error: 'File tidak ditemukan.' }, 400)

    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxFileSize) {
        await reader.cancel()
        return json({ error: 'Ukuran file maksimal 5 MB.' }, 413)
      }
      chunks.push(value)
    }

    if (size === 0) return json({ error: 'File kosong.' }, 400)

    const body = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      body.set(chunk, offset)
      offset += chunk.byteLength
    }

    const key = `${activeSession.session.userId}/${crypto.randomUUID()}.${extension}`
    await getR2Client().send(new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }))

    return json({ key })
  } catch (error) {
    console.error('R2 proof upload failed:', error)
    return json({ error: 'Gagal mengunggah bukti ke Cloudflare R2.' }, 500)
  }
}
