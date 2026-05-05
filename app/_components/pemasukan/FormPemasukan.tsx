'use client'

import { useState } from 'react'
import { createClient } from '../../_utils/supabase/client'
import Modal from '../ui/Modal' 

export default function FormPemasukan({ onSukses }: { onSukses: () => void }) {
  const [formData, setFormData] = useState({
    category: 'Gaji',
    description: '',
    amount: '',
    date: new Date().toISOString().split('T')[0],
  })
  const [file, setFile] = useState<File | null>(null)
  
  const [modal, setModal] = useState({
    isOpen: false,
    status: 'idle' as 'loading' | 'success' | 'error' | 'idle',
    message: ''
  })
  
  const supabase = createClient()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    setModal({
      isOpen: true,
      status: 'loading',
      message: file ? 'Mengunggah foto dan menyimpan data...' : 'Sedang menyimpan data pemasukan...'
    })

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Anda belum login atau sesi telah habis.')

      let proofUrl = ''

      // UPLOAD KE SUPABASE STORAGE
      if (file) {
        // Buat nama file unik (contoh: 167890123_nota.jpg)
        const fileExt = file.name.split('.').pop()
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
        const filePath = `pemasukan/${fileName}`

        // 1. Upload file ke bucket 'nota-keuangan'
        const { error: uploadError } = await supabase.storage
          .from('nota-keuangan')
          .upload(filePath, file)

        if (uploadError) throw new Error('Gagal unggah foto: ' + uploadError.message)

        // 2. Dapatkan URL publik dari foto yang diunggah
        const { data: publicUrlData } = supabase.storage
          .from('nota-keuangan')
          .getPublicUrl(filePath)

        proofUrl = publicUrlData.publicUrl
      }

      // SIMPAN DATA KE DATABASE (Tabel transactions)
      const { error } = await supabase
        .from('transactions')
        .insert([{
          user_id: user.id,
          type: 'pemasukan',
          category: formData.category,
          description: formData.description,
          amount: Number(formData.amount),
          transaction_date: formData.date,
          proof_url: proofUrl
        }])

      if (error) throw error 

      setModal({ isOpen: true, status: 'success', message: 'Data pemasukan berhasil dicatat!' })
      
      // Reset form
      setFormData({ ...formData, description: '', amount: '' })
      setFile(null)
      const fileInput = document.getElementById('file-upload') as HTMLInputElement
      if(fileInput) fileInput.value = ''
      
      onSukses()

    } catch (error: any) {
      setModal({ isOpen: true, status: 'error', message: error.message })
    }
  }

  return (
    <>
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm mb-6 relative z-10">
        <h2 className="text-lg font-bold mb-4">Input Pemasukan</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal</label>
              <input type="date" required value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
              <select value={formData.category} onChange={(e) => setFormData({...formData, category: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                <option value="Gaji">Gaji</option>
                <option value="Dagang">Dagang</option>
                <option value="Freelance">Freelance</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi</label>
            <input type="text" required placeholder="Contoh: Pembayaran proyek aplikasi..." value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nominal (Rp)</label>
              <input type="number" required placeholder="1000000" value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Foto Bukti (Opsional)</label>
              <input id="file-upload" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full p-2 border rounded-lg text-sm" />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={modal.status === 'loading'} 
            className="w-full md:w-auto px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-300 transition-colors"
          >
            Simpan Pemasukan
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