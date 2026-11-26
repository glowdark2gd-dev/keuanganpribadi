'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { createClient } from '../_utils/supabase/client'
import { Package, Pencil, Plus, Save, Trash2, X } from 'lucide-react'

type Asset = {
  id: string
  name: string
  category: string
  purchase_date: string
  purchase_value: number
  current_value: number
  notes: string | null
}

type AssetForm = {
  name: string
  category: string
  purchase_date: string
  purchase_value: string
  current_value: string
  notes: string
}

const today = () => {
  const date = new Date()
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 10)
}

const emptyForm = (): AssetForm => ({
  name: '',
  category: 'Lainnya',
  purchase_date: today(),
  purchase_value: '',
  current_value: '',
  notes: ''
})

export default function AsetPage() {
  const supabase = createClient()
  const [assets, setAssets] = useState<Asset[]>([])
  const [form, setForm] = useState<AssetForm>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingAsset, setDeletingAsset] = useState<Asset | null>(null)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)

  const fetchAssets = useCallback(async () => {
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError) throw authError
    if (!user) throw new Error('Silakan masuk untuk melihat aset Anda.')

    const { data, error } = await supabase
      .from('assets')
      .select('id, name, category, purchase_date, purchase_value, current_value, notes')
      .eq('user_id', user.id)
      .order('purchase_date', { ascending: false })

    if (error) throw error
    return (data || []) as Asset[]
  }, [supabase])

  useEffect(() => {
    let active = true
    fetchAssets()
      .then((loadedAssets) => {
        if (!active) return
        setAssets(loadedAssets)
        setLoadError('')
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadError(error instanceof Error ? `Gagal memuat aset: ${error.message}` : 'Gagal memuat aset.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [fetchAssets])

  const refreshAssets = async () => {
    try {
      setAssets(await fetchAssets())
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof Error ? `Gagal memuat aset: ${error.message}` : 'Gagal memuat aset.')
    }
  }

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(Number(amount) || 0)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProcessing(true)
    setNotice(null)

    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!user) throw new Error('Silakan masuk untuk mencatat aset.')

      const purchaseValue = Number(form.purchase_value)
      const currentValue = Number(form.current_value)
      if (!Number.isFinite(purchaseValue) || purchaseValue < 0 ||
          !Number.isFinite(currentValue) || currentValue < 0) {
        throw new Error('Nilai aset harus berupa angka nol atau lebih.')
      }

      const assetData = {
        name: form.name.trim(),
        category: form.category,
        purchase_date: form.purchase_date,
        purchase_value: purchaseValue,
        current_value: currentValue,
        notes: form.notes.trim() || null
      }
      if (!assetData.name) throw new Error('Nama aset wajib diisi.')

      const result = editingId
        ? await supabase.from('assets').update(assetData).eq('id', editingId).eq('user_id', user.id)
        : await supabase.from('assets').insert([{ ...assetData, user_id: user.id }])
      if (result.error) throw result.error

      setForm(emptyForm())
      setEditingId(null)
      setNotice({ type: 'success', message: editingId ? 'Aset berhasil diperbarui.' : 'Aset berhasil ditambahkan.' })
      await refreshAssets()
    } catch (error) {
      setNotice({
        type: 'error',
        message: error instanceof Error ? error.message : 'Terjadi kesalahan saat menyimpan aset.'
      })
    } finally {
      setProcessing(false)
    }
  }

  const startEditing = (asset: Asset) => {
    setEditingId(asset.id)
    setForm({
      name: asset.name,
      category: asset.category,
      purchase_date: asset.purchase_date,
      purchase_value: String(asset.purchase_value),
      current_value: String(asset.current_value),
      notes: asset.notes || ''
    })
    setNotice(null)
  }

  const handleDelete = async () => {
    if (!deletingAsset) return
    setProcessing(true)

    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!user) throw new Error('Silakan masuk untuk menghapus aset.')

      const { error } = await supabase
        .from('assets')
        .delete()
        .eq('id', deletingAsset.id)
        .eq('user_id', user.id)
      if (error) throw error

      setDeletingAsset(null)
      setNotice({ type: 'success', message: 'Aset berhasil dihapus.' })
      await refreshAssets()
    } catch (error) {
      setNotice({
        type: 'error',
        message: error instanceof Error ? error.message : 'Terjadi kesalahan saat menghapus aset.'
      })
    } finally {
      setProcessing(false)
    }
  }

  const totalNilai = assets.reduce((sum, asset) => sum + Number(asset.current_value), 0)

  return (
    <div className="p-4 pb-24 md:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-blue-100 p-3 text-blue-700"><Package size={24} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Aset yang Dimiliki</h1>
          <p className="text-sm text-gray-500">Catat barang dan aset beserta perkiraan nilainya saat ini.</p>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-blue-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-gray-500">Jumlah Aset</p>
          <p className="mt-1 text-2xl font-bold text-gray-800">{assets.length}</p>
        </div>
        <div className="rounded-xl border border-blue-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-gray-500">Total Nilai Saat Ini</p>
          <p className="mt-1 text-2xl font-bold text-blue-700">{formatRupiah(totalNilai)}</p>
        </div>
      </div>

      <section className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 font-bold text-gray-800">{editingId ? 'Ubah Data Aset' : 'Tambah Aset'}</h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-gray-700">
            Nama aset
            <input
              required
              maxLength={120}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Contoh: Motor, laptop, rumah"
              className="mt-1 w-full rounded-lg border p-2.5 font-normal outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Kategori
            <select
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
              className="mt-1 w-full rounded-lg border p-2.5 font-normal outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option>Kendaraan</option>
              <option>Properti</option>
              <option>Elektronik</option>
              <option>Perabot</option>
              <option>Investasi</option>
              <option>Lainnya</option>
            </select>
          </label>
          <label className="text-sm font-medium text-gray-700">
            Tanggal diperoleh
            <input
              type="date"
              required
              value={form.purchase_date}
              onChange={(event) => setForm({ ...form, purchase_date: event.target.value })}
              className="mt-1 w-full rounded-lg border p-2.5 font-normal outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Harga perolehan (Rp)
            <input
              type="number"
              required
              min="0"
              step="any"
              value={form.purchase_value}
              onChange={(event) => setForm({ ...form, purchase_value: event.target.value })}
              placeholder="0"
              className="mt-1 w-full rounded-lg border p-2.5 font-normal outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Perkiraan nilai saat ini (Rp)
            <input
              type="number"
              required
              min="0"
              step="any"
              value={form.current_value}
              onChange={(event) => setForm({ ...form, current_value: event.target.value })}
              placeholder="0"
              className="mt-1 w-full rounded-lg border p-2.5 font-normal outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Catatan (opsional)
            <input
              maxLength={500}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="Kondisi, lokasi, atau informasi lain"
              className="mt-1 w-full rounded-lg border p-2.5 font-normal outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <div className="flex gap-2 md:col-span-2">
            <button
              type="submit"
              disabled={processing}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2.5 font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
            >
              {editingId ? <Save size={18} /> : <Plus size={18} />}
              {processing ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Aset'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => { setEditingId(null); setForm(emptyForm()) }}
                className="rounded-lg bg-gray-100 px-4 py-2.5 font-semibold text-gray-700 hover:bg-gray-200"
              >
                Batal
              </button>
            )}
          </div>
        </form>
        {notice && (
          <p role="status" className={`mt-4 rounded-lg p-3 text-sm ${notice.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
            {notice.message}
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <h2 className="border-b p-5 font-bold text-gray-800">Daftar Aset</h2>
        {loading ? (
          <p className="p-6 text-center text-gray-500">Memuat aset...</p>
        ) : loadError ? (
          <p role="alert" className="p-6 text-center text-red-700">{loadError}</p>
        ) : assets.length === 0 ? (
          <p className="p-6 text-center text-gray-500">Belum ada aset yang dicatat.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-4">Nama Aset</th>
                  <th className="p-4">Kategori</th>
                  <th className="p-4">Tanggal Diperoleh</th>
                  <th className="p-4 text-right">Harga Perolehan</th>
                  <th className="p-4 text-right">Nilai Saat Ini</th>
                  <th className="p-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((asset) => (
                  <tr key={asset.id} className="border-t hover:bg-gray-50">
                    <td className="p-4">
                      <p className="font-semibold text-gray-800">{asset.name}</p>
                      {asset.notes && <p className="mt-1 max-w-xs truncate text-xs text-gray-500">{asset.notes}</p>}
                    </td>
                    <td className="p-4 text-gray-600">{asset.category}</td>
                    <td className="p-4 text-gray-600">{asset.purchase_date}</td>
                    <td className="p-4 text-right text-gray-600">{formatRupiah(asset.purchase_value)}</td>
                    <td className="p-4 text-right font-semibold text-gray-800">{formatRupiah(asset.current_value)}</td>
                    <td className="p-4">
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(asset)}
                          className="rounded-lg bg-orange-50 p-2 text-orange-700 hover:bg-orange-100"
                          aria-label={`Ubah ${asset.name}`}
                        ><Pencil size={16} /></button>
                        <button
                          type="button"
                          onClick={() => setDeletingAsset(asset)}
                          className="rounded-lg bg-red-50 p-2 text-red-700 hover:bg-red-100"
                          aria-label={`Hapus ${asset.name}`}
                        ><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {deletingAsset && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="delete-asset-title" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="delete-asset-title" className="text-lg font-bold text-gray-800">Hapus Aset?</h2>
              <button type="button" onClick={() => setDeletingAsset(null)} aria-label="Tutup" className="text-gray-500 hover:text-gray-800"><X size={20} /></button>
            </div>
            <p className="mb-6 text-sm text-gray-600">Data {deletingAsset.name} akan dihapus permanen.</p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setDeletingAsset(null)} disabled={processing} className="flex-1 rounded-lg bg-gray-100 py-2 font-semibold text-gray-700 hover:bg-gray-200">Batal</button>
              <button type="button" onClick={handleDelete} disabled={processing} className="flex-1 rounded-lg bg-red-600 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                {processing ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
