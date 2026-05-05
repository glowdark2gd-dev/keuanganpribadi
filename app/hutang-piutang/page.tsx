'use client'

import { useState } from 'react'
import FormHutangPiutang from '../_components/hutang-piutang/FormHutangPiutang'
import TabelHutangPiutang from '../_components/hutang-piutang/TabelHutangPiutang'

export default function HutangPiutangPage() {
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  return (
    <div className="p-4 md:p-8">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Manajemen Hutang & Piutang</h1>
      
      <FormHutangPiutang onSukses={() => setRefreshTrigger(prev => prev + 1)} />
      <TabelHutangPiutang refreshTrigger={refreshTrigger} />
    </div>
  )
}