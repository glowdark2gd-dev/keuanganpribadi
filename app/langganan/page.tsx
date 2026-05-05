'use client'

import { useState } from 'react'
import { CreditCard } from 'lucide-react'
import FormLangganan from '../_components/langganan/FormLangganan'
import TabelLangganan from '../_components/langganan/TabelLangganan'

export default function LanggananPage() {
  // State ini digunakan sebagai "pemicu" (trigger) agar Tabel me-refresh data
  // setiap kali Form berhasil menambahkan data baru.
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  const handleRefresh = () => {
    setRefreshTrigger((prev) => prev + 1)
  }

  return (
    <div className="p-4 md:p-8 pb-24 md:pb-8">
      <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
        <CreditCard className="text-blue-600" /> 
        Langganan Rutin
      </h1>
      
      {/* Komponen Form Input */}
      <FormLangganan onSukses={handleRefresh} />

      {/* Komponen Tabel Daftar & Pembayaran */}
      <TabelLangganan refreshTrigger={refreshTrigger} />
    </div>
  )
}