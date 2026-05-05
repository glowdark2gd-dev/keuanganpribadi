'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '../../_utils/supabase/client'
import { Trash2, CheckSquare, X, AlertTriangle, CheckCircle2, AlertCircle } from 'lucide-react'

export default function TabelLangganan({ refreshTrigger }: { refreshTrigger: number }) {
  const [subs, setSubs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  
  // State Modals
  const [paymentModal, setPaymentModal] = useState<any | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [modalNotif, setModalNotif] = useState<{ type: 'success' | 'error', message: string } | null>(null)
  
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0])
  const [isProcessing, setIsProcessing] = useState(false)

  const supabase = createClient()

  const fetchSubs = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase.from('subscriptions').select('*').order('billing_date', { ascending: true })
    if (data) setSubs(data)
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchSubs()
  }, [refreshTrigger, fetchSubs])

  // EKSEKUSI HAPUS
  const executeDelete = async () => {
    if(!deleteConfirmId) return
    setIsProcessing(true)
    try {
      await supabase.from('subscriptions').delete().eq('id', deleteConfirmId)
      setModalNotif({ type: 'success', message: 'Data langganan berhasil dihapus!' })
      fetchSubs()
    } catch (error: any) {
      setModalNotif({ type: 'error', message: 'Gagal menghapus data: ' + error.message })
    } finally {
      setIsProcessing(false)
      setDeleteConfirmId(null)
    }
  }

  // EKSEKUSI PEMBAYARAN
  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsProcessing(true)
    
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('User tidak ditemukan')

      const { error: trxError } = await supabase.from('transactions').insert([{
        user_id: user.id,
        type: 'pengeluaran',
        category: 'Tagihan & Langganan',
        description: `Bayar tagihan rutin: ${paymentModal.name}`,
        amount: paymentModal.amount,
        transaction_date: paymentDate
      }])
      if (trxError) throw trxError

      const { error: subError } = await supabase.from('subscriptions')
        .update({ last_paid_date: paymentDate })
        .eq('id', paymentModal.id)
      if (subError) throw subError

      setPaymentModal(null)
      setModalNotif({ type: 'success', message: 'Pembayaran berhasil dicatat ke laporan Pengeluaran & Arus Kas!' })
      fetchSubs()
    } catch (error: any) {
      setModalNotif({ type: 'error', message: 'Gagal memproses pembayaran: ' + error.message })
    } finally {
      setIsProcessing(false)
    }
  }

  const formatRupiah = (angka: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka)
  }

  const isPaidThisMonth = (lastPaidDate: string) => {
    if (!lastPaidDate) return false
    const paidDate = new Date(lastPaidDate)
    const now = new Date()
    return paidDate.getMonth() === now.getMonth() && paidDate.getFullYear() === now.getFullYear()
  }

  return (
    <>
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto pb-4">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-700">
              <tr>
                <th className="p-4 border-b font-semibold">Nama Layanan</th>
                <th className="p-4 border-b font-semibold text-right">Nominal Bulanan</th>
                <th className="p-4 border-b font-semibold text-center">Tgl Jatuh Tempo</th>
                <th className="p-4 border-b font-semibold text-center">Status (Bulan Ini)</th>
                <th className="p-4 border-b font-semibold text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="p-6 text-center text-gray-500">Memuat data...</td></tr>
              ) : subs.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-gray-500">Belum ada data langganan yang dicatat.</td></tr>
              ) : (
                subs.map((sub) => {
                  const sudahBayar = isPaidThisMonth(sub.last_paid_date);
                  
                  return (
                    <tr key={sub.id} className="border-b hover:bg-gray-50">
                      <td className="p-4 font-bold text-gray-800">{sub.name}</td>
                      <td className="p-4 text-right font-semibold text-gray-700">{formatRupiah(sub.amount)}</td>
                      <td className="p-4 text-center text-gray-600">Tiap tgl {sub.billing_date}</td>
                      <td className="p-4 text-center">
                        {sudahBayar ? (
                          <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-md font-bold">Lunas</span>
                        ) : (
                          <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded-md font-bold">Belum Dibayar</span>
                        )}
                      </td>
                      <td className="p-4 flex justify-center gap-2">
                        <button 
                          onClick={() => setPaymentModal(sub)}
                          disabled={sudahBayar}
                          className="p-2 bg-blue-100 text-blue-600 rounded hover:bg-blue-200 transition disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
                          title="Bayar Bulan Ini"
                        ><CheckSquare size={16} /></button>

                        <button 
                          onClick={() => setDeleteConfirmId(sub.id)}
                          className="p-2 bg-red-100 text-red-600 rounded hover:bg-red-200 transition"
                          title="Hapus Data"
                        ><Trash2 size={16} /></button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL PEMBAYARAN */}
      {paymentModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-2xl relative animate-slide-up">
            <button onClick={() => setPaymentModal(null)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X size={20} /></button>
            <h3 className="text-lg font-bold mb-1 text-gray-800">Bayar Tagihan</h3>
            <p className="text-sm text-gray-500 mb-4">Layanan: <span className="font-bold text-gray-800">{paymentModal.name}</span></p>
            
            <form onSubmit={handlePayment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal Pembayaran</label>
                <input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nominal (Rp)</label>
                <input type="number" readOnly value={paymentModal.amount} className="w-full p-2 border rounded-lg outline-none bg-gray-100 text-gray-600 font-bold" />
                <p className="text-[10px] text-gray-500 mt-1">*Nominal otomatis masuk ke pengeluaran Arus Kas.</p>
              </div>
              
              <button type="submit" disabled={isProcessing} className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50 mt-2">
                {isProcessing ? 'Memproses...' : 'Catat Pembayaran'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-slide-up">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle size={32} className="text-red-600" />
            </div>
            <h3 className="text-lg font-bold text-gray-800 mb-2">Hapus Langganan?</h3>
            <p className="text-sm text-gray-600 mb-6">Tindakan ini tidak dapat dibatalkan. Catatan pengeluaran yang sudah lalu tidak akan terhapus.</p>
            <div className="flex gap-3 w-full">
                <button onClick={() => setDeleteConfirmId(null)} disabled={isProcessing} className="flex-1 py-2 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200">Batal</button>
                <button onClick={executeDelete} disabled={isProcessing} className="flex-1 py-2 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 flex justify-center items-center">
                    {isProcessing ? 'Menghapus...' : 'Ya, Hapus'}
                </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL NOTIFIKASI (SUKSES/ERROR) */}
      {modalNotif && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl relative flex flex-col items-center text-center animate-slide-up">
            <button onClick={() => setModalNotif(null)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X size={20} /></button>
            {modalNotif.type === 'success' ? (
              <CheckCircle2 size={48} className="text-green-500 mb-4" />
            ) : (
              <AlertCircle size={48} className="text-red-500 mb-4" />
            )}
            <h3 className="text-lg font-bold text-gray-800 mb-2">
              {modalNotif.type === 'success' ? 'Berhasil!' : 'Terjadi Kesalahan'}
            </h3>
            <p className="text-sm text-gray-600 mb-6">{modalNotif.message}</p>
            <button onClick={() => setModalNotif(null)} className={`w-full py-2 rounded-lg text-white font-bold transition ${modalNotif.type === 'success' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}>
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  )
}