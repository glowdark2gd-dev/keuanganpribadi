'use client'

import { useState } from 'react'
import FormPemasukan from '../_components/pemasukan/FormPemasukan'
import TabelPemasukan from '../_components/pemasukan/TabelPemasukan'

export default function PemasukanPage() {
  // State ini kita gunakan untuk me-refresh tabel secara otomatis 
  // setelah form berhasil disubmit
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  return (
    <div className="p-4 md:p-8">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Manajemen Pemasukan</h1>
      
      <FormPemasukan onSukses={() => setRefreshTrigger(prev => prev + 1)} />
      <TabelPemasukan refreshTrigger={refreshTrigger} />
      
    </div>
  )
}