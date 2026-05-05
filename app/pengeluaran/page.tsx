'use client'

import { useState } from 'react'
import FormPengeluaran from '../_components/pengeluaran/FormPengeluaran'
import TabelPengeluaran from '../_components/pengeluaran/TabelPengeluaran'

export default function PengeluaranPage() {
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  return (
    <div className="p-4 md:p-8">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Manajemen Pengeluaran</h1>
      
      <FormPengeluaran onSukses={() => setRefreshTrigger(prev => prev + 1)} />
      <TabelPengeluaran refreshTrigger={refreshTrigger} />
      
    </div>
  )
}