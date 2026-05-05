'use client'

import { useState } from 'react'
import { createClient } from '../../_utils/supabase/client'
import Modal from '../ui/Modal'
import { Info } from 'lucide-react'

export default function FormHutangPiutang({ onSukses }: { onSukses: () => void }) {
  const [formData, setFormData] = useState({
    type: 'hutang', 
    objek: 'uang', // Baru: 'uang' atau 'barang'
    person_name: '',
    total_amount: '', // Pokok yang dicicil
    dp_amount: '', // Baru: Nominal DP jika pilih barang
    total_installments: '1',
    due_date: '', 
  })
  
  const [modal, setModal] = useState({
    isOpen: false,
    status: 'idle' as 'loading' | 'success' | 'error' | 'idle',
    message: ''
  })
  
  const supabase = createClient()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setModal({ isOpen: true, status: 'loading', message: `Sedang mencatat data ${formData.type}...` })

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Anda belum login.')

      const pokokAmount = Number(formData.total_amount)
      const dpAmount = Number(formData.dp_amount || 0)

      // 1. SIMPAN DATA HUTANG / PIUTANG KE DATABASE
      const { error: debtError } = await supabase
        .from('debts_receivables')
        .insert([{
          user_id: user.id,
          type: formData.type,
          person_name: formData.person_name,
          total_amount: pokokAmount, // Hanya pokok yang dicicil
          total_installments: Number(formData.total_installments),
          due_date: formData.due_date,
          paid_installments: 0,
          status: 'belum_lunas'
        }])

      if (debtError) throw debtError 

      // 2. LOGIKA JURNAL OTOMATIS ARUS KAS (PENTING!)
      let trxType = ''
      let trxCategory = ''
      let trxDesc = ''
      let trxAmount = 0
      const today = new Date().toISOString().split('T')[0]

      if (formData.objek === 'uang') {
        // Jika Pinjam/Meminjamkan UANG
        trxAmount = pokokAmount
        if (formData.type === 'hutang') {
          trxType = 'pemasukan' // Dapat pinjaman = Kas Bertambah
          trxCategory = 'Pencairan Pinjaman'
          trxDesc = `Pencairan pinjaman tunai dari ${formData.person_name}`
        } else {
          trxType = 'pengeluaran' // Kasih pinjaman = Kas Berkurang
          trxCategory = 'Pemberian Pinjaman'
          trxDesc = `Meminjamkan dana tunai ke ${formData.person_name}`
        }
      } else if (formData.objek === 'barang' && dpAmount > 0) {
        // Jika Kredit BARANG dan ada DP
        trxAmount = dpAmount
        if (formData.type === 'hutang') {
          trxType = 'pengeluaran' // Bayar DP = Kas Berkurang
          trxCategory = 'Bayar DP Barang'
          trxDesc = `Bayar DP pengambilan barang dari ${formData.person_name}`
        } else {
          trxType = 'pemasukan' // Terima DP = Kas Bertambah
          trxCategory = 'Terima DP Barang'
          trxDesc = `Terima uang muka/DP kredit barang dari ${formData.person_name}`
        }
      }

      // 3. EKSEKUSI JURNAL OTOMATIS KE TABEL TRANSACTIONS
      if (trxAmount > 0) {
        const { error: trxError } = await supabase.from('transactions').insert([{
          user_id: user.id,
          type: trxType,
          category: trxCategory,
          description: trxDesc,
          amount: trxAmount,
          transaction_date: today
        }])
        if (trxError) throw trxError
      }

      setModal({ isOpen: true, status: 'success', message: `Data berhasil dicatat & jurnal kas otomatis dibuat!` })
      
      // Reset form
      setFormData({ type: 'hutang', objek: 'uang', person_name: '', total_amount: '', dp_amount: '', total_installments: '1', due_date: '' })
      onSukses()

    } catch (error: any) {
      setModal({ isOpen: true, status: 'error', message: error.message })
    }
  }

  return (
    <>
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm mb-6 relative z-10">
        <h2 className="text-lg font-bold mb-4">Input Hutang / Piutang Baru</h2>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status Transaksi</label>
              <select value={formData.type} onChange={(e) => setFormData({...formData, type: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50 font-medium">
                <option value="hutang">Hutang (Saya yang berhutang)</option>
                <option value="piutang">Piutang (Orang berhutang ke saya)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bentuk Pinjaman/Kredit</label>
              <select value={formData.objek} onChange={(e) => setFormData({...formData, objek: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 font-medium">
                <option value="uang">Uang Tunai (Lending / Transfer)</option>
                <option value="barang">Barang (Cicilan / Kredit Motor dll)</option>
              </select>
            </div>
          </div>

          {/* KOTAK INFORMASI OTOMATIS */}
          <div className={`p-3 rounded-lg border text-sm flex gap-2 ${formData.type === 'hutang' && formData.objek === 'uang' ? 'bg-green-50 border-green-200 text-green-700' : formData.type === 'piutang' && formData.objek === 'uang' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-blue-50 border-blue-200 text-blue-700'}`}>
            <Info size={18} className="shrink-0 mt-0.5" />
            <div>
              {formData.objek === 'uang' 
                ? (formData.type === 'hutang' 
                    ? <span><b>Pencairan Tunai:</b> Saldo Kas Anda akan <b>Otomatis Bertambah</b> sesuai dengan Nominal Hutang.</span>
                    : <span><b>Pemberian Dana:</b> Saldo Kas Anda akan <b>Otomatis Berkurang</b> sebesar Nominal yang dipinjamkan.</span>)
                : (formData.type === 'hutang'
                    ? <span><b>Kredit Barang:</b> Nominal DP (jika ada) akan <b>Otomatis Mengurangi</b> Kas Anda. Nominal cicilan dimasukkan di kolom bawah.</span>
                    : <span><b>Jual Kredit:</b> Nominal DP (jika ada) akan <b>Otomatis Menambah</b> Kas Anda. Nominal piutang adalah sisa cicilan.</span>)
              }
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nama Pihak / Lembaga (Bank, Leasing, dll)</label>
            <input type="text" required placeholder="Contoh: BCA Finance / Pak Budi..." value={formData.person_name} onChange={(e) => setFormData({...formData, person_name: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-dashed pt-4">
            {formData.objek === 'barang' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Uang Muka / DP (Rp)</label>
                <input type="number" placeholder="Contoh: 1000000" value={formData.dp_amount} onChange={(e) => setFormData({...formData, dp_amount: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-blue-50" />
                <p className="text-xs text-gray-500 mt-1">*Kosongkan jika tanpa DP</p>
              </div>
            )}
            
            <div className={formData.objek === 'uang' ? 'md:col-span-2' : ''}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {formData.objek === 'uang' ? 'Total Pinjaman / Nominal (Rp)' : 'Total Sisa yang Dicicil / Plafon (Rp)'}
              </label>
              <input type="number" required placeholder="Contoh: 12000000" value={formData.total_amount} onChange={(e) => setFormData({...formData, total_amount: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
              {formData.objek === 'barang' && <p className="text-xs text-gray-500 mt-1">*Bukan harga total barang, melainkan total yang akan diangsur.</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tenor / Jumlah Cicilan (Bulan/Kali)</label>
              <input type="number" required min="1" placeholder="Contoh: 12" value={formData.total_installments} onChange={(e) => setFormData({...formData, total_installments: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Jatuh Tempo Pembayaran Pertama</label>
              <input type="date" required value={formData.due_date} onChange={(e) => setFormData({...formData, due_date: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>

          <button type="submit" disabled={modal.status === 'loading'} className="w-full md:w-auto px-6 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-900 transition-colors mt-2">
            Simpan & Catat Jurnal Kas
          </button>
        </form>
      </div>

      <Modal 
        isOpen={modal.isOpen} 
        status={modal.status} 
        message={modal.message} 
        onClose={() => setModal({ ...modal, isOpen: false })} 
      />
    </>
  )
}