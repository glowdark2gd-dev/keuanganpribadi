'use client'

import { useEffect, useState } from 'react'
import { createClient } from '../../_utils/supabase/client'
import { Pencil, Trash2, X } from 'lucide-react'
import Modal from '../ui/Modal' // Import komponen Modal

export default function TabelPemasukan({ refreshTrigger }: { refreshTrigger: number }) {
  const [data, setData] = useState<any[]>([])
  const [filterBulan, setFilterBulan] = useState('')
  const [filterTanggal, setFilterTanggal] = useState('')
  
  const [reloadTrigger, setReloadTrigger] = useState(0)
  const [editingItem, setEditingItem] = useState<any | null>(null)
  
  // State untuk mengontrol Modal Aksi (Hapus/Notifikasi)
  const [actionModal, setActionModal] = useState({
    isOpen: false,
    status: 'idle' as 'loading' | 'success' | 'error' | 'idle' | 'confirm',
    message: '',
    targetId: '' // Menyimpan ID data yang akan dihapus
  })

  const supabase = createClient()

  useEffect(() => {
    async function fetchData() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      let query = supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .eq('type', 'pemasukan')
        .order('transaction_date', { ascending: false })

      if (filterTanggal) {
        query = query.eq('transaction_date', filterTanggal)
      } else if (filterBulan) {
        query = query.gte('transaction_date', `${filterBulan}-01`)
                     .lte('transaction_date', `${filterBulan}-31`)
      }

      const { data: result } = await query
      if (result) setData(result)
    }

    fetchData()
  }, [refreshTrigger, filterBulan, filterTanggal, reloadTrigger, supabase])

  const formatRupiah = (angka: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka)
  }

  // --- TRIGGER MODAL KONFIRMASI HAPUS ---
  const confirmDelete = (id: string) => {
    setActionModal({
      isOpen: true,
      status: 'confirm',
      message: 'Yakin ingin menghapus data pemasukan ini? Data yang dihapus tidak dapat dikembalikan.',
      targetId: id
    })
  }

  // --- EKSEKUSI HAPUS ---
  const executeDelete = async () => {
    setActionModal({ ...actionModal, status: 'loading', message: 'Sedang menghapus data...' })
    
    try {
      const response = await fetch('/api/transactions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: actionModal.targetId }),
      })
      const result = await response.json() as { error?: string }

      if (!response.ok) throw new Error(result.error || 'Gagal menghapus transaksi.')
      
      setActionModal({ isOpen: true, status: 'success', message: 'Data berhasil dihapus!', targetId: '' })
      setReloadTrigger(prev => prev + 1)
    } catch (error: any) {
      setActionModal({ isOpen: true, status: 'error', message: 'Gagal menghapus: ' + error.message, targetId: '' })
    }
  }

  // --- EKSEKUSI UPDATE / EDIT ---
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Sembunyikan form edit, tampilkan modal loading
    const currentEdit = editingItem
    setEditingItem(null) 
    setActionModal({ isOpen: true, status: 'loading', message: 'Menyimpan perubahan...', targetId: '' })

    try {
      const { error } = await supabase
        .from('transactions')
        .update({
          transaction_date: currentEdit.transaction_date,
          category: currentEdit.category,
          description: currentEdit.description,
          amount: Number(currentEdit.amount)
        })
        .eq('id', currentEdit.id)

      if (error) throw error

      setActionModal({ isOpen: true, status: 'success', message: 'Perubahan berhasil disimpan!', targetId: '' })
      setReloadTrigger(prev => prev + 1) 
    } catch (error: any) {
      setActionModal({ isOpen: true, status: 'error', message: 'Gagal menyimpan: ' + error.message, targetId: '' })
    }
  }

  return (
    <>
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm overflow-hidden mt-6">
        <div className="flex flex-col md:flex-row justify-between items-md-center mb-4 gap-4">
          <h2 className="text-lg font-bold">Riwayat Pemasukan</h2>
          <div className="flex gap-2">
            <input type="month" value={filterBulan} onChange={(e) => { setFilterBulan(e.target.value); setFilterTanggal(''); }} className="p-2 border rounded-lg text-sm outline-none" title="Filter Bulan" />
            <input type="date" value={filterTanggal} onChange={(e) => { setFilterTanggal(e.target.value); setFilterBulan(''); }} className="p-2 border rounded-lg text-sm outline-none" title="Filter Tanggal" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-700">
              <tr>
                <th className="p-3 border-b">Tanggal</th>
                <th className="p-3 border-b">Kategori</th>
                <th className="p-3 border-b">Deskripsi</th>
                <th className="p-3 border-b text-right">Nominal</th>
                <th className="p-3 border-b text-center">Bukti</th>
                <th className="p-3 border-b text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-center text-gray-500">Tidak ada data pemasukan.</td></tr>
              ) : (
                data.map((row) => (
                  <tr key={row.id} className="border-b hover:bg-gray-50">
                    <td className="p-3">{row.transaction_date}</td>
                    <td className="p-3 font-medium text-gray-800">{row.category}</td>
                    <td className="p-3 truncate max-w-[200px]" title={row.description}>{row.description}</td>
                    <td className="p-3 text-right font-bold text-green-600">{formatRupiah(row.amount)}</td>
                    <td className="p-3 text-center">
                      {row.proof_url ? (
                        <a href={typeof row.proof_url === 'string' && row.proof_url.startsWith('r2:') ? `/api/proofs?key=${encodeURIComponent(row.proof_url.slice(3))}` : row.proof_url} className="text-xs bg-blue-100 hover:bg-blue-200 text-blue-700 px-2 py-1 rounded transition">
                          Lihat
                        </a>
                      ) : (
                        <span className="text-xs text-gray-400">-</span>
                      )}
                    </td>
                    <td className="p-3 text-center flex justify-center gap-2">
                      <button 
                        onClick={() => setEditingItem(row)}
                        className="p-1.5 bg-orange-100 text-orange-600 rounded hover:bg-orange-200 transition"
                        title="Edit Data"
                      >
                        <Pencil size={16} />
                      </button>
                      <button 
                        onClick={() => confirmDelete(row.id)}
                        className="p-1.5 bg-red-100 text-red-600 rounded hover:bg-red-200 transition"
                        title="Hapus Data"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL FORM EDIT DATA */}
      {editingItem && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-2xl relative">
            <button 
              onClick={() => setEditingItem(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <X size={20} />
            </button>
            
            <h3 className="text-lg font-bold mb-4">Edit Pemasukan</h3>
            
            <form onSubmit={handleUpdate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal</label>
                <input 
                  type="date" 
                  required 
                  value={editingItem.transaction_date} 
                  onChange={(e) => setEditingItem({...editingItem, transaction_date: e.target.value})} 
                  className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
                <select 
                  value={editingItem.category} 
                  onChange={(e) => setEditingItem({...editingItem, category: e.target.value})} 
                  className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Gaji">Gaji</option>
                  <option value="Dagang">Dagang</option>
                  <option value="Freelance">Freelance</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi</label>
                <input 
                  type="text" 
                  required 
                  value={editingItem.description} 
                  onChange={(e) => setEditingItem({...editingItem, description: e.target.value})} 
                  className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nominal (Rp)</label>
                <input 
                  type="number" 
                  required 
                  value={editingItem.amount} 
                  onChange={(e) => setEditingItem({...editingItem, amount: e.target.value})} 
                  className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
              
              <div className="flex gap-3 pt-2">
                <button 
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                >
                  Batal
                </button>
                <button 
                  type="submit" 
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL AKSI (Hapus / Status Berhasil & Gagal) */}
      <Modal 
        isOpen={actionModal.isOpen} 
        status={actionModal.status} 
        message={actionModal.message} 
        onClose={() => setActionModal({ ...actionModal, isOpen: false })} 
        onConfirm={executeDelete}
      />
    </>
  )
}