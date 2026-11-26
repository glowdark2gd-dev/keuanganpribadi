'use client'

import { useEffect, useState } from 'react'
import { createClient } from '../../_utils/supabase/client'
import { calculatePaidInstallments } from '../../_utils/debt-progress'
import { CheckSquare, X, List, Pencil, Trash2 } from 'lucide-react'
import Modal from '../ui/Modal'

// Fungsi untuk memajukan tanggal 1 bulan
const addOneMonth = (dateString: string) => {
  if (!dateString) return null
  const date = new Date(dateString)
  date.setMonth(date.getMonth() + 1)
  return date.toISOString().split('T')[0] // Kembalikan ke format YYYY-MM-DD
}

// Fungsi untuk memundurkan tanggal 1 bulan (jika hapus cicilan)
const subtractOneMonth = (dateString: string) => {
  if (!dateString) return null
  const date = new Date(dateString)
  date.setMonth(date.getMonth() - 1)
  return date.toISOString().split('T')[0] 
}

export default function TabelHutangPiutang({ refreshTrigger }: { refreshTrigger: number }) {
  const [data, setData] = useState<any[]>([])
  const [reloadTrigger, setReloadTrigger] = useState(0)
  
  // State Modal Bayar Cicilan
  const [paymentModal, setPaymentModal] = useState<any | null>(null)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentAdmin, setPaymentAdmin] = useState('')
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0])

  // State Modal Riwayat Cicilan
  const [historyModal, setHistoryModal] = useState<any | null>(null)
  
  // State Modal Edit Spesifik Cicilan (Anak)
  const [editPaymentModal, setEditPaymentModal] = useState<any | null>(null)

  // State Modal Edit Data Utama (Induk)
  const [editParentModal, setEditParentModal] = useState<any | null>(null)

  // State Modal Notifikasi & Konfirmasi
  const [actionModal, setActionModal] = useState({
    isOpen: false,
    status: 'idle' as 'loading' | 'success' | 'error' | 'idle' | 'confirm',
    message: '',
    targetId: '', 
    parentData: null as any,
    actionType: null as 'delete_payment' | 'delete_parent' | null 
  })

  const supabase = createClient()

  // 1. FETCH DATA
  useEffect(() => {
    async function fetchData() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: result } = await supabase
        .from('debts_receivables')
        .select(`
          *,
          installment_payments (id, amount, payment_date)
        `)
        .eq('user_id', user.id)
        .order('status', { ascending: true }) 
        .order('created_at', { ascending: false })

      if (result) {
        result.forEach(item => {
          if (item.installment_payments) {
            item.installment_payments.sort((a: any, b: any) => 
              new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime()
            )
          }
        })
        setData(result)
      }
    }

    fetchData()
  }, [refreshTrigger, reloadTrigger, supabase])

  const formatRupiah = (angka: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka)
  }

  const getSisa = (total: number, installments: any[]) => {
    const totalTerbayar = installments?.reduce((sum, current) => sum + Number(current.amount), 0) || 0
    return total - totalTerbayar
  }

  // ==========================================
  // FUNGSI UNTUK DATA UTAMA (INDUK)
  // ==========================================

  const handleEditParent = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetData = editParentModal
    setEditParentModal(null)
    setActionModal({ isOpen: true, status: 'loading', message: 'Menyimpan perubahan data utama...', targetId: '', parentData: null, actionType: null })

    try {
      const currentSisa = getSisa(targetData.total_amount, targetData.installment_payments)
      const newStatus = currentSisa <= 0 ? 'lunas' : 'belum_lunas'
      const paidInstallments = calculatePaidInstallments(
        Number(targetData.total_amount),
        Number(targetData.total_installments),
        targetData.installment_payments || []
      )

      const { error } = await supabase.from('debts_receivables')
        .update({
          type: targetData.type,
          person_name: targetData.person_name,
          total_amount: Number(targetData.total_amount),
          total_installments: Number(targetData.total_installments),
          due_date: targetData.due_date,
          paid_installments: paidInstallments,
          status: newStatus
        }).eq('id', targetData.id)

      if (error) throw error

      setActionModal({ isOpen: true, status: 'success', message: 'Perubahan data utama berhasil disimpan!', targetId: '', parentData: null, actionType: null })
      setReloadTrigger(prev => prev + 1)
    } catch (error: any) {
      setActionModal({ isOpen: true, status: 'error', message: error.message, targetId: '', parentData: null, actionType: null })
    }
  }

  const confirmDeleteParent = (id: string) => {
    setActionModal({
      isOpen: true, status: 'confirm',
      message: 'Yakin ingin menghapus data ini? SELURUH RIWAYAT cicilan di dalamnya juga akan ikut terhapus secara permanen.',
      targetId: id, parentData: null, actionType: 'delete_parent'
    })
  }

  const executeDeleteParent = async () => {
    const parentId = actionModal.targetId
    setActionModal({ ...actionModal, status: 'loading', message: 'Menghapus data beserta riwayatnya...' })

    try {
      await supabase.from('installment_payments').delete().eq('debt_id', parentId)
      
      const { error } = await supabase.from('debts_receivables').delete().eq('id', parentId)
      if (error) throw error

      setActionModal({ isOpen: true, status: 'success', message: 'Data dan seluruh riwayatnya berhasil dihapus!', targetId: '', parentData: null, actionType: null })
      setReloadTrigger(prev => prev + 1)
    } catch (error: any) {
      setActionModal({ isOpen: true, status: 'error', message: error.message, targetId: '', parentData: null, actionType: null })
    }
  }

  // ==========================================
  // FUNGSI UNTUK RIWAYAT CICILAN (ANAK)
  // ==========================================

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetData = paymentModal
    setPaymentModal(null) 
    setActionModal({ isOpen: true, status: 'loading', message: 'Memproses pembayaran...', targetId: '', parentData: null, actionType: null })

    try {
      const amountToPay = Number(paymentAmount)
      const adminFee = Number(paymentAdmin || 0)
      const currentSisa = getSisa(targetData.total_amount, targetData.installment_payments)

      if (!Number.isFinite(amountToPay) || amountToPay <= 0) {
        throw new Error('Nominal pembayaran harus lebih dari 0.')
      }
      if (amountToPay > currentSisa) throw new Error('Nominal bayar pokok melebihi sisa tagihan!')

      const { error: insertError } = await supabase.from('installment_payments').insert([{
        debt_id: targetData.id, amount: amountToPay, payment_date: paymentDate
      }])
      if (insertError) throw insertError

      if (adminFee > 0) {
        const { error: adminError } = await supabase.from('transactions').insert([{
          user_id: targetData.user_id, type: 'pengeluaran', category: 'Biaya Admin',
          description: `Admin cicilan ${targetData.type} ${targetData.person_name}`,
          amount: adminFee, transaction_date: paymentDate
        }])
        if (adminError) throw adminError
      }

      // LOGIKA JATUH TEMPO OTOMATIS MAJU 1 BULAN
      const isLunas = amountToPay === currentSisa
      const nextDueDate = targetData.due_date ? addOneMonth(targetData.due_date) : null
      const paidInstallments = calculatePaidInstallments(
        Number(targetData.total_amount),
        Number(targetData.total_installments),
        [...(targetData.installment_payments || []), { amount: amountToPay }]
      )

      const { error: updateError } = await supabase.from('debts_receivables').update({
        paid_installments: paidInstallments,
        status: isLunas ? 'lunas' : 'belum_lunas',
        due_date: isLunas ? targetData.due_date : nextDueDate // Jangan maju bulan jika sudah lunas
      }).eq('id', targetData.id)
      
      if (updateError) throw updateError

      setActionModal({ isOpen: true, status: 'success', message: 'Pembayaran berhasil dicatat!', targetId: '', parentData: null, actionType: null })
      setPaymentAmount(''); setPaymentAdmin(''); setReloadTrigger(prev => prev + 1) 
    } catch (error: any) {
      setActionModal({ isOpen: true, status: 'error', message: error.message, targetId: '', parentData: null, actionType: null })
    }
  }

  const handleEditPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    const payment = editPaymentModal.payment
    const parent = editPaymentModal.parent
    const newAmount = Number(editPaymentModal.amount)
    
    setEditPaymentModal(null)
    setHistoryModal(null) 
    setActionModal({ isOpen: true, status: 'loading', message: 'Menyimpan perubahan...', targetId: '', parentData: null, actionType: null })

    try {
      const totalTanpaIni = getSisa(parent.total_amount, parent.installment_payments) + Number(payment.amount)
      if (newAmount > totalTanpaIni) throw new Error('Nominal melebihi sisa tagihan!')
      if (!Number.isFinite(newAmount) || newAmount <= 0) {
        throw new Error('Nominal pembayaran harus lebih dari 0.')
      }

      const { error: updateError } = await supabase.from('installment_payments')
        .update({ amount: newAmount, payment_date: editPaymentModal.date }).eq('id', payment.id)
      if (updateError) throw updateError

      const isLunas = newAmount === totalTanpaIni
      const paymentsAfterEdit = (parent.installment_payments || []).map((item: {
        id: string
        amount: number
        payment_date: string
      }) =>
        item.id === payment.id ? { ...item, amount: newAmount } : item
      )
      const paidInstallments = calculatePaidInstallments(
        Number(parent.total_amount),
        Number(parent.total_installments),
        paymentsAfterEdit
      )
      const { error: parentError } = await supabase.from('debts_receivables')
        .update({
          paid_installments: paidInstallments,
          status: isLunas ? 'lunas' : 'belum_lunas'
        }).eq('id', parent.id)
      if (parentError) throw parentError

      setActionModal({ isOpen: true, status: 'success', message: 'Perubahan cicilan berhasil disimpan!', targetId: '', parentData: null, actionType: null })
      setReloadTrigger(prev => prev + 1)
    } catch (error: any) {
      setActionModal({ isOpen: true, status: 'error', message: error.message, targetId: '', parentData: null, actionType: null })
    }
  }

  const confirmDeletePayment = (paymentId: string, parentData: any) => {
    setHistoryModal(null) 
    setActionModal({
      isOpen: true, status: 'confirm',
      message: 'Yakin ingin menghapus riwayat cicilan ini?',
      targetId: paymentId, parentData: parentData, actionType: 'delete_payment'
    })
  }

  const executeDeletePayment = async () => {
    const paymentId = actionModal.targetId
    const parent = actionModal.parentData
    setActionModal({ ...actionModal, status: 'loading', message: 'Menghapus data cicilan...' })

    try {
      const { error } = await supabase.from('installment_payments').delete().eq('id', paymentId)
      if (error) throw error

      // LOGIKA JATUH TEMPO OTOMATIS MUNDUR 1 BULAN
      const prevDueDate = parent.due_date ? subtractOneMonth(parent.due_date) : null
      const paymentsAfterDelete = (parent.installment_payments || []).filter(
        (payment: { id: string }) => payment.id !== paymentId
      )
      const remainingAmount = getSisa(parent.total_amount, paymentsAfterDelete)
      const paidInstallments = calculatePaidInstallments(
        Number(parent.total_amount),
        Number(parent.total_installments),
        paymentsAfterDelete
      )

      const { error: parentError } = await supabase.from('debts_receivables').update({
        paid_installments: paidInstallments,
        status: remainingAmount <= 0 ? 'lunas' : 'belum_lunas',
        due_date: prevDueDate // Kembalikan tanggal ke bulan sebelumnya
      }).eq('id', parent.id)
      if (parentError) throw parentError

      setActionModal({ isOpen: true, status: 'success', message: 'Riwayat cicilan berhasil dihapus!', targetId: '', parentData: null, actionType: null })
      setReloadTrigger(prev => prev + 1) 
    } catch (error: any) {
      setActionModal({ isOpen: true, status: 'error', message: error.message, targetId: '', parentData: null, actionType: null })
    }
  }

  return (
    <>
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm overflow-hidden mt-6">
        <h2 className="text-lg font-bold mb-4">Daftar Hutang & Piutang</h2>
        <div className="overflow-x-auto pb-4">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-700">
              <tr>
                <th className="p-3 border-b">Jenis</th>
                <th className="p-3 border-b">Nama Pihak</th>
                <th className="p-3 border-b text-center">Jatuh Tempo</th>
                <th className="p-3 border-b text-right">Total Nominal</th>
                <th className="p-3 border-b text-right">Sisa Tagihan</th>
                <th className="p-3 border-b text-center">Progress</th>
                <th className="p-3 border-b text-center">Status</th>
                <th className="p-3 border-b text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr><td colSpan={8} className="p-4 text-center text-gray-500">Tidak ada data hutang/piutang.</td></tr>
              ) : (
                data.map((row) => {
                  const sisaTagihan = getSisa(row.total_amount, row.installment_payments)
                  const paidInstallments = calculatePaidInstallments(
                    Number(row.total_amount),
                    Number(row.total_installments),
                    row.installment_payments || []
                  )
                  const isLunas = sisaTagihan <= 0
                  const isHutang = row.type === 'hutang'
                  
                  return (
                    <tr key={row.id} className="border-b hover:bg-gray-50">
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${isHutang ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                          {isHutang ? 'HUTANG' : 'PIUTANG'}
                        </span>
                      </td>
                      <td className="p-3 font-medium text-gray-800">{row.person_name}</td>
                      <td className="p-3 text-center text-gray-600">{row.due_date || '-'}</td>
                      <td className="p-3 text-right text-gray-600">{formatRupiah(row.total_amount)}</td>
                      <td className="p-3 text-right font-bold text-gray-800">{formatRupiah(sisaTagihan)}</td>
                      <td className="p-3 text-center">{paidInstallments} / {row.total_installments}</td>
                      <td className="p-3 text-center">
                        {isLunas ? (
                           <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">Lunas</span>
                        ) : (
                           <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">Belum Lunas</span>
                        )}
                      </td>
                      <td className="p-3 text-center flex justify-center gap-1.5">
                        <button 
                          onClick={() => setHistoryModal(row)}
                          className="p-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded transition border border-slate-300"
                          title="Riwayat"
                        ><List size={16} /></button>

                        <button 
                          onClick={() => { setPaymentModal(row); setPaymentAdmin(''); setPaymentAmount('') }}
                          disabled={isLunas}
                          className="p-1.5 bg-blue-100 text-blue-600 rounded hover:bg-blue-200 transition disabled:bg-gray-100 disabled:text-gray-400"
                          title="Bayar Cicilan"
                        ><CheckSquare size={16} /></button>

                        <button 
                          onClick={() => setEditParentModal(row)}
                          className="p-1.5 bg-orange-100 text-orange-600 rounded hover:bg-orange-200 transition"
                          title="Edit Data"
                        ><Pencil size={16} /></button>

                        <button 
                          onClick={() => confirmDeleteParent(row.id)}
                          className="p-1.5 bg-red-100 text-red-600 rounded hover:bg-red-200 transition"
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

      {/* --- MODAL EDIT DATA UTAMA (INDUK) --- */}
      {editParentModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-2xl relative">
            <button onClick={() => setEditParentModal(null)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X size={20} /></button>
            <h3 className="text-lg font-bold mb-4">Edit Data Hutang / Piutang</h3>
            
            <form onSubmit={handleEditParent} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Jenis</label>
                  <select value={editParentModal.type} onChange={(e) => setEditParentModal({...editParentModal, type: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="hutang">Hutang</option>
                    <option value="piutang">Piutang</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nama Pihak</label>
                  <input type="text" required value={editParentModal.person_name} onChange={(e) => setEditParentModal({...editParentModal, person_name: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Total Nominal</label>
                <input type="number" required value={editParentModal.total_amount} onChange={(e) => setEditParentModal({...editParentModal, total_amount: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Cicilan (Kali)</label>
                  <input type="number" required min="1" value={editParentModal.total_installments} onChange={(e) => setEditParentModal({...editParentModal, total_installments: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Jatuh Tempo</label>
                  <input type="date" required value={editParentModal.due_date || ''} onChange={(e) => setEditParentModal({...editParentModal, due_date: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>

              <button type="submit" className="w-full px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 font-medium">Simpan Perubahan</button>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL BAYAR CICILAN BARU --- */}
      {paymentModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-2xl relative">
            <button onClick={() => setPaymentModal(null)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X size={20} /></button>
            <h3 className="text-lg font-bold mb-1">Input Pembayaran</h3>
            <p className="text-sm text-gray-500 mb-4">{paymentModal.type === 'hutang' ? 'Bayar ke: ' : 'Terima dari: '} <span className="font-bold text-gray-800">{paymentModal.person_name}</span></p>
            
            <form onSubmit={handlePayment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal</label>
                <input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nominal Pokok (Sisa: {formatRupiah(getSisa(paymentModal.total_amount, paymentModal.installment_payments))})</label>
                <input type="number" required min="1" placeholder="Masukkan cicilan pokok..." value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Biaya Admin (Opsional)</label>
                <input type="number" placeholder="Contoh: 10000" value={paymentAdmin} onChange={(e) => setPaymentAdmin(e.target.value)} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">Simpan Transaksi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL DAFTAR RIWAYAT CICILAN --- */}
      {historyModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={() => setHistoryModal(null)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X size={20} /></button>
            <h3 className="text-lg font-bold mb-1">Riwayat Pembayaran</h3>
            <p className="text-sm text-gray-500 mb-4">{historyModal.type === 'hutang' ? 'Hutang ke: ' : 'Piutang di: '} <span className="font-bold text-gray-800">{historyModal.person_name}</span></p>

            <div className="space-y-3">
              {(!historyModal.installment_payments || historyModal.installment_payments.length === 0) ? (
                <div className="p-4 text-center text-gray-500 bg-gray-50 rounded-lg border border-dashed">Belum ada riwayat pembayaran.</div>
              ) : (
                historyModal.installment_payments.map((pay: any, index: number) => (
                  <div key={pay.id} className="flex items-center justify-between p-3 bg-gray-50 border rounded-lg">
                    <div>
                      <p className="text-xs text-gray-500">Cicilan ke-{historyModal.installment_payments.length - index}</p>
                      <p className="font-bold text-gray-800">{formatRupiah(pay.amount)}</p>
                      <p className="text-xs text-gray-500 mt-1">{pay.payment_date}</p>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => setEditPaymentModal({ payment: pay, parent: historyModal, amount: pay.amount, date: pay.payment_date })}
                        className="p-2 bg-white text-orange-600 border border-orange-200 rounded hover:bg-orange-50 transition" title="Edit Cicilan"
                      ><Pencil size={14} /></button>
                      <button 
                        onClick={() => confirmDeletePayment(pay.id, historyModal)}
                        className="p-2 bg-white text-red-600 border border-red-200 rounded hover:bg-red-50 transition" title="Hapus Cicilan"
                      ><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL EDIT SPESIFIK CICILAN --- */}
      {editPaymentModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-2xl relative">
            <button onClick={() => { setEditPaymentModal(null); setHistoryModal(editPaymentModal.parent) }} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><X size={20} /></button>
            <h3 className="text-lg font-bold mb-4">Edit Data Cicilan</h3>
            
            <form onSubmit={handleEditPayment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal Pembayaran</label>
                <input type="date" required value={editPaymentModal.date} onChange={(e) => setEditPaymentModal({...editPaymentModal, date: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nominal Pokok</label>
                <input type="number" required min="1" value={editPaymentModal.amount} onChange={(e) => setEditPaymentModal({...editPaymentModal, amount: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <button type="submit" className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">Simpan Perubahan</button>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL STATUS & KONFIRMASI (UNIVERSAL) --- */}
      <Modal 
        isOpen={actionModal.isOpen} 
        status={actionModal.status as any} 
        message={actionModal.message} 
        onClose={() => setActionModal({ ...actionModal, isOpen: false })} 
        onConfirm={
          actionModal.actionType === 'delete_payment' ? executeDeletePayment : 
          actionModal.actionType === 'delete_parent' ? executeDeleteParent : 
          undefined
        }
      />
    </>
  )
}