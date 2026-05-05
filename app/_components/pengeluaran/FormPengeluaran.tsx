'use client'

import { useState } from 'react'
import { createClient } from '../../_utils/supabase/client'
import Modal from '../ui/Modal'

export default function FormPengeluaran({ onSukses }: { onSukses: () => void }) {
  const [formData, setFormData] = useState({
    category: 'Belanja Rumah',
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
      message: file ? 'Mengunggah kwitansi dan menyimpan data...' : 'Sedang menyimpan data pengeluaran...'
    })

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Anda belum login atau sesi telah habis.')

      let proofUrl = ''

      // UPLOAD FOTO KWITANSI KE SUPABASE STORAGE
      if (file) {
        const fileExt = file.name.split('.').pop()
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
        const filePath = `pengeluaran/${fileName}`

        const { error: uploadError } = await supabase.storage
          .from('nota-keuangan')
          .upload(filePath, file)

        if (uploadError) throw new Error('Gagal unggah foto: ' + uploadError.message)

        const { data: publicUrlData } = supabase.storage
          .from('nota-keuangan')
          .getPublicUrl(filePath)

        proofUrl = publicUrlData.publicUrl
      }

      // SIMPAN DATA KE DATABASE DENGAN TYPE 'pengeluaran'
      const { error } = await supabase
        .from('transactions')
        .insert([{
          user_id: user.id,
          type: 'pengeluaran',
          category: formData.category,
          description: formData.description,
          amount: Number(formData.amount),
          transaction_date: formData.date,
          proof_url: proofUrl
        }])

      if (error) throw error 

      setModal({ isOpen: true, status: 'success', message: 'Data pengeluaran berhasil dicatat!' })
      
      setFormData({ ...formData, description: '', amount: '' })
      setFile(null)
      const fileInput = document.getElementById('file-upload-pengeluaran') as HTMLInputElement
      if(fileInput) fileInput.value = ''
      
      onSukses()

    } catch (error: any) {
      setModal({ isOpen: true, status: 'error', message: error.message })
    }
  }

  return (
    <>
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm mb-6 relative z-10">
        <h2 className="text-lg font-bold mb-4">Input Pengeluaran</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal</label>
              <input type="date" required value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
              <select value={formData.category} onChange={(e) => setFormData({...formData, category: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                <option value="Belanja Rumah">Belanja Rumah</option>
                <option value="Beli Barang">Beli Barang</option>
                <option value="Operasional Bisnis">Operasional Bisnis</option>
                <option value="Makan di Luar">Makan di Luar</option>
                <option value="Transportasi">Transportasi</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi / Diserahkan Kepada</label>
            <input type="text" required placeholder="Contoh: Beli bahan baku ke Pak Budi..." value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nominal (Rp)</label>
              <input type="number" required placeholder="150000" value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Foto Kwitansi/Nota (Opsional)</label>
              <input id="file-upload-pengeluaran" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full p-2 border rounded-lg text-sm" />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={modal.status === 'loading'} 
            className="w-full md:w-auto px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-red-300 transition-colors"
          >
            Simpan Pengeluaran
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