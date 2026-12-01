import { DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getActiveLoginSession } from '../../_utils/auth/session'
import { getR2Client, getR2Config, isOwnedProofKey } from '../../_utils/r2'
import { createClient } from '../../_utils/supabase/server'

export const runtime = 'nodejs'

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function DELETE(request: Request) {
  const activeSession = await getActiveLoginSession()
  if (activeSession.status === 'unauthenticated' || activeSession.status === 'inactive') {
    return json({ error: 'Sesi login berakhir atau telah dipindahkan ke perangkat lain.' }, 401)
  }
  if (activeSession.status === 'unavailable') {
    return json({ error: activeSession.message }, 503)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Permintaan hapus tidak valid.' }, 400)
  }

  const id = typeof body === 'object' && body !== null && 'id' in body ? body.id : undefined
  if (typeof id !== 'string' || id.length === 0 || id.length > 128) {
    return json({ error: 'ID transaksi tidak valid.' }, 400)
  }

  try {
    const supabase = await createClient()

    const { data: transaction, error: lookupError } = await supabase
      .from('transactions')
      .select('id, proof_url')
      .eq('id', id)
      .eq('user_id', activeSession.session.userId)
      .maybeSingle()

    if (lookupError) {
      console.error('Transaction lookup before delete failed:', lookupError.message)
      return json({ error: 'Transaksi tidak dapat dihapus.' }, 500)
    }
    if (!transaction) return json({ error: 'Transaksi tidak ditemukan.' }, 404)

    if (typeof transaction.proof_url === 'string' && transaction.proof_url.startsWith('r2:')) {
      const key = transaction.proof_url.slice(3)
      if (!isOwnedProofKey(key, activeSession.session.userId)) {
        console.error('Invalid R2 proof key on transaction:', transaction.id)
        return json({ error: 'Referensi file bukti tidak valid. Transaksi belum dihapus.' }, 500)
      }

      let bucket: string
      try {
        ({ bucket } = getR2Config())
      } catch (error) {
        return json(
          { error: error instanceof Error ? error.message : 'Konfigurasi R2 tidak lengkap.' },
          503
        )
      }

      try {
        await getR2Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
      } catch (error) {
        console.error('R2 proof delete failed:', error)
        return json({ error: 'Gagal menghapus bukti di R2. Transaksi belum dihapus.' }, 502)
      }
    }

    const { data: deletedTransaction, error: deleteError } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', activeSession.session.userId)
      .select('id')
      .maybeSingle()

    if (deleteError || !deletedTransaction) {
      console.error(
        'Transaction delete failed after proof cleanup:',
        deleteError?.message || 'No transaction row was deleted.'
      )
      return json({
        error: 'Bukti sudah dihapus, tetapi transaksi gagal dihapus. Silakan coba hapus lagi.',
      }, 500)
    }

    return json({ success: true })
  } catch (error) {
    console.error('Transaction delete failed:', error)
    return json({ error: 'Transaksi tidak dapat dihapus.' }, 500)
  }
}
