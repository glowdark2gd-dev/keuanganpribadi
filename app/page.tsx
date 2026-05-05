'use client'

import { useEffect, useState } from 'react'
import { createClient } from './_utils/supabase/client'
import { useRouter } from 'next/navigation'
import { Wallet, TrendingUp, TrendingDown, ArrowRightLeft, CalendarClock, AlertCircle } from 'lucide-react'

export default function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState({
    saldo: 0,
    pemasukan: 0,
    pengeluaran: 0,
    hutang: 0
  })
  
  // State untuk menyimpan daftar hutang terdekat
  const [upcomingDebts, setUpcomingDebts] = useState<any[]>([])
  
  const router = useRouter()
  const supabase = createClient()

  // Dapatkan tanggal hari ini dengan format bahasa Indonesia
  const today = new Date()
  const formatTanggalLengkap = new Intl.DateTimeFormat('id-ID', { 
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' 
  }).format(today)

  useEffect(() => {
    async function fetchDashboardData() {
      // 1. Cek apakah user sudah login
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      
      if (authError || !user) {
        router.push('/login')
        return
      }

      // 2. Ambil data Transaksi (Pemasukan & Pengeluaran)
      const { data: transactions } = await supabase
        .from('transactions')
        .select('amount, type')
        .eq('user_id', user.id)

      // 3. Ambil data Hutang & Piutang (TERMASUK due_date, total_installments, paid_installments)
      const { data: debtsReceivables } = await supabase
        .from('debts_receivables')
        .select('id, type, total_amount, status, due_date, total_installments, paid_installments, person_name')
        .eq('user_id', user.id)

      // 4. Ambil data Cicilan (Pembayaran hutang/piutang)
      const { data: installments } = await supabase
        .from('installment_payments')
        .select(`
          amount,
          debts_receivables!inner(type, user_id)
        `)
        .eq('debts_receivables.user_id', user.id)

      // Inisialisasi variabel perhitungan
      let totalMasuk = 0
      let totalKeluar = 0
      let sisaHutang = 0
      let totalBayarHutang = 0
      let totalTerimaPiutang = 0

      // Hitung total dari transaksi biasa
      if (transactions) {
        transactions.forEach(trx => {
          if (trx.type === 'pemasukan') totalMasuk += Number(trx.amount)
          if (trx.type === 'pengeluaran') totalKeluar += Number(trx.amount)
        })
      }

      let nearestDebts: any[] = []

      // Hitung sisa hutang dan list pengingat
      if (debtsReceivables) {
        debtsReceivables.forEach(item => {
          if (item.type === 'hutang' && item.status === 'belum_lunas') {
             sisaHutang += Number(item.total_amount)
             
             // Karena due_date dari Supabase sudah dikalkulasi maju/mundur saat bayar/hapus
             if (item.due_date) {
               const now = new Date()
               now.setHours(0,0,0,0)
               const targetDate = new Date(item.due_date)
               targetDate.setHours(0,0,0,0)
               
               const diffTime = targetDate.getTime() - now.getTime()
               const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

               nearestDebts.push({
                 ...item,
                 days_left: daysLeft
               })
             }
          }
        })
      }

      // Hitung arus kas dari cicilan
      if (installments) {
        installments.forEach(inst => {
          const parentData = inst.debts_receivables as any;
          if (parentData.type === 'hutang') {
            totalBayarHutang += Number(inst.amount) 
            sisaHutang -= Number(inst.amount) 
          }
          if (parentData.type === 'piutang') {
            totalTerimaPiutang += Number(inst.amount) 
          }
        })
      }

      // Urutkan hutang terdekat berdasarkan sisa hari (yang paling sedikit / minus di atas)
      nearestDebts.sort((a, b) => a.days_left - b.days_left)
      setUpcomingDebts(nearestDebts.slice(0, 3)) // Tampilkan maksimal 3 terdekat

      // 5. Kalkulasi Saldo Akhir
      const saldoAkhir = totalMasuk - totalKeluar + totalTerimaPiutang - totalBayarHutang

      // 6. Simpan ke state
      setData({
        saldo: saldoAkhir,
        pemasukan: totalMasuk,
        pengeluaran: totalKeluar,
        hutang: sisaHutang < 0 ? 0 : sisaHutang 
      })
      
      setLoading(false)
    }

    fetchDashboardData()
  }, [router, supabase])

  const formatRupiah = (angka: number) => {
    return new Intl.NumberFormat('id-ID', { 
      style: 'currency', 
      currency: 'IDR', 
      minimumFractionDigits: 0 
    }).format(angka)
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-3 text-gray-600">Memuat dashboard...</span>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-8">
      {/* HEADER DENGAN TANGGAL HARI INI */}
      <div className="flex flex-col md:flex-row justify-between md:items-end mb-6 gap-2">
        <h1 className="text-2xl font-bold text-gray-800">Dashboard Keuangan</h1>
        <div className="flex items-center gap-2 text-gray-600 bg-white px-4 py-2 rounded-lg border shadow-sm w-fit">
          <CalendarClock size={18} className="text-blue-600" />
          <span className="text-sm font-medium">{formatTanggalLengkap}</span>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        
        <div className="bg-blue-600 text-white rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-blue-100 text-sm font-medium mb-1">Saldo Kas Saat Ini</p>
              <h3 className="text-2xl font-bold">{formatRupiah(data.saldo)}</h3>
            </div>
            <div className="bg-blue-500 p-3 rounded-lg">
              <Wallet size={24} className="text-white" />
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-gray-500 text-sm font-medium mb-1">Total Pemasukan</p>
              <h3 className="text-xl font-bold text-gray-800">{formatRupiah(data.pemasukan)}</h3>
            </div>
            <div className="bg-green-100 p-3 rounded-lg">
              <TrendingUp size={24} className="text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-gray-500 text-sm font-medium mb-1">Total Pengeluaran</p>
              <h3 className="text-xl font-bold text-gray-800">{formatRupiah(data.pengeluaran)}</h3>
            </div>
            <div className="bg-red-100 p-3 rounded-lg">
              <TrendingDown size={24} className="text-red-600" />
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-gray-500 text-sm font-medium mb-1">Sisa Hutang</p>
              <h3 className="text-xl font-bold text-gray-800">{formatRupiah(data.hutang)}</h3>
            </div>
            <div className="bg-orange-100 p-3 rounded-lg">
              <ArrowRightLeft size={24} className="text-orange-600" />
            </div>
          </div>
        </div>

      </div>
      
      {/* PENGINGAT JATUH TEMPO */}
      <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
        <AlertCircle size={20} className="text-orange-500" /> 
        Pengingat Cicilan Terdekat
      </h2>
      
      {upcomingDebts.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-gray-500 shadow-sm">
          <p>Yeay! Tidak ada tagihan hutang yang mendekati jatuh tempo.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {upcomingDebts.map(debt => {
            const nominalPerBulan = Math.round(debt.total_amount / debt.total_installments);
            
            let statusWarna = "bg-green-50 text-green-700 border-green-200"
            let teksWaktu = `${debt.days_left} hari lagi`

            if (debt.days_left < 0) {
              statusWarna = "bg-red-50 text-red-700 border-red-200"
              teksWaktu = `Terlewat ${Math.abs(debt.days_left)} hari!`
            } else if (debt.days_left === 0) {
              statusWarna = "bg-orange-100 text-orange-700 border-orange-300"
              teksWaktu = "Jatuh Tempo Hari Ini!"
            } else if (debt.days_left <= 7) {
              statusWarna = "bg-orange-50 text-orange-600 border-orange-200"
            }

            return (
              <div key={debt.id} className={`p-4 rounded-xl border shadow-sm ${statusWarna}`}>
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-bold text-lg">{debt.person_name}</h4>
                  <span className={`text-xs font-bold px-2 py-1 rounded-lg ${debt.days_left <= 0 ? 'bg-red-500 text-white' : 'bg-white/60'}`}>
                    {teksWaktu}
                  </span>
                </div>
                <div className="text-sm opacity-90 mb-1 flex justify-between">
                  <span>Jatuh Tempo:</span>
                  <span className="font-semibold">{debt.due_date}</span>
                </div>
                <div className="text-sm opacity-90 mb-1 flex justify-between">
                  <span>Progress:</span>
                  <span className="font-semibold">{debt.paid_installments} / {debt.total_installments} kali</span>
                </div>
                <p className="text-lg font-bold mt-2 border-t border-black/10 pt-2">
                  {formatRupiah(nominalPerBulan)} <span className="text-xs font-normal opacity-80">/ bln</span>
                </p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}