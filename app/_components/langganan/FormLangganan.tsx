'use client'

import { useState } from 'react'
import { createClient } from '../../_utils/supabase/client'
import { Plus, CheckCircle2, AlertCircle, X } from 'lucide-react'

export default function FormLangganan({ onSukses }: { onSukses: () => void }) {
  const [formData, setFormData] = useState({ name: '', amount: '', billing_date: '', category: 'Tagihan & Langganan' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  // State untuk Modal Notifikasi
  const [modalNotif, setModalNotif] = useState<{ type: 'success' | 'error', message: string } | null>(null)
  
  const supabase = createClient()

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('User tidak ditemukan')

      const { error } = await supabase.from('subscriptions').insert([{ 
        ...formData, 
        user_id: user.id, 
        amount: Number(formData.amount), 
        billing_date: Number(formData.billing_date) 
      }])

      if (error) throw error

      setFormData({ name: '', amount: '', billing_date: '', category: 'Tagihan & Langganan' })
      setModalNotif({ type: 'success', message: 'Data langganan berhasil disimpan!' })
      onSukses() // Refresh tabel
    } catch (error: any) {
      setModalNotif({ type: 'error', message: 'Gagal menyimpan data: ' + error.message })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <div className="bg-white p-6 rounded-xl border border-gray-200 mb-8 shadow-sm">
        <h3 className="font-bold mb-4 text-gray-800">Tambah Tagihan / Langganan Baru</h3>
        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <input type="text" placeholder="Nama (Netflix, PDAM...)" required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50" />
          <input type="number" placeholder="Nominal per Bulan" required value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50" />
          <input type="number" min="1" max="31" placeholder="Tgl Tagihan (1-31)" required value={formData.billing_date} onChange={e => setFormData({...formData, billing_date: e.target.value})} className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50" />
          
          <button type="submit" disabled={isSubmitting} className="bg-slate-800 text-white px-4 py-2 rounded-lg font-bold hover:bg-slate-900 transition flex items-center justify-center gap-2 disabled:opacity-50">
            <Plus size={18} /> {isSubmitting ? 'Menyimpan...' : 'Simpan Data'}
          </button>
        </form>
      </div>

      {/* MODAL NOTIFIKASI FORM */}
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