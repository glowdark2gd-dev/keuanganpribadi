'use client'

import { useEffect, useState } from 'react'
import { createClient } from './_utils/supabase/client'
import { calculatePaidInstallments } from './_utils/debt-progress'
import { useRouter } from 'next/navigation'
import { Wallet, TrendingUp, TrendingDown, ArrowRightLeft, CalendarClock, AlertCircle, ShieldCheck, Activity, AlertOctagon, CreditCard } from 'lucide-react'

export default function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState({
    saldo: 0,
    pemasukan: 0,
    pengeluaran: 0,
    hutang: 0,
    totalCicilanPerBulan: 0,
    avgBelanjaHarian: 0,
    totalLanggananPerBulan: 0
  })
  
  // State untuk menyimpan daftar hutang & langganan terdekat
  const [upcomingDebts, setUpcomingDebts] = useState<any[]>([])
  const [subsReminders, setSubsReminders] = useState<any[]>([])
  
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
        .select('amount, type, category')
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
          debts_receivables!inner(id, type, user_id)
        `)
        .eq('debts_receivables.user_id', user.id)

      // 5. Ambil data Langganan
      const { data: subs } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', user.id)
        .order('billing_date', { ascending: true })

      // Total kartu dan saldo memakai arus kas yang benar-benar terjadi.
      let totalMasuk = 0
      let totalKeluar = 0
      let sisaHutang = 0
      let totalBayarHutang = 0
      let totalTerimaPiutang = 0
      
      let akumulasiCicilanPerBulan = 0
      let totalBelanjaRumahBulanIni = 0
      let totalSubs = 0

      // Hitung total dari transaksi biasa dan ambil data Belanja Rumah
      if (transactions) {
        transactions.forEach(trx => {
          const nominal = Number(trx.amount)
          if (trx.type === 'pemasukan') totalMasuk += nominal
          if (trx.type === 'pengeluaran') {
            totalKeluar += nominal
            // Kumpulkan total belanja rumah untuk dihitung rata-rata hariannya
            if (trx.category === 'Belanja Rumah') {
                totalBelanjaRumahBulanIni += nominal
            }
          }
        })
      }

      // Kumpulkan data langganan
      if (subs) {
        subs.forEach(s => totalSubs += Number(s.amount))
        setSubsReminders(subs)
      }

      const nearestDebts: any[] = []

      const paymentsByDebt = new Map<string, { amount: number }[]>()

      // Hitung arus kas cicilan sekaligus kumpulkan pembayaran per hutang.
      if (installments) {
        installments.forEach(inst => {
          const parentData = inst.debts_receivables as any;
          const amount = Number(inst.amount)
          const debtPayments = paymentsByDebt.get(parentData.id) || []
          debtPayments.push({ amount })
          paymentsByDebt.set(parentData.id, debtPayments)

          if (parentData.type === 'hutang') {
            totalBayarHutang += amount
          }
          if (parentData.type === 'piutang') {
            totalTerimaPiutang += amount
          }
        })
      }

      // Sisa hutang dihitung per tagihan agar cicilan lunas tidak mengurangi
      // tagihan lain dan status lama di database tidak memengaruhi saldo.
      if (debtsReceivables) {
        debtsReceivables.forEach(item => {
          if (item.type !== 'hutang') return

          const totalAmount = Number(item.total_amount)
          const totalInstallments = Number(item.total_installments)
          const payments = paymentsByDebt.get(item.id) || []
          const paidAmount = payments.reduce((sum, payment) => sum + payment.amount, 0)
          const remainingAmount = Math.max(0, totalAmount - paidAmount)
          if (remainingAmount === 0) return

          sisaHutang += remainingAmount
          const paidInstallments = calculatePaidInstallments(totalAmount, totalInstallments, payments)
          const remainingInstallments = Math.max(1, totalInstallments - paidInstallments)
          akumulasiCicilanPerBulan += remainingAmount / remainingInstallments

          if (item.due_date) {
            const now = new Date()
            now.setHours(0, 0, 0, 0)
            const targetDate = new Date(`${item.due_date}T00:00:00`)
            const diffTime = targetDate.getTime() - now.getTime()
            const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

            nearestDebts.push({
              ...item,
              remaining_amount: remainingAmount,
              paid_installments: paidInstallments,
              days_left: daysLeft
            })
          }
        })
      }

      // Pembayaran/ penerimaan cicilan ikut masuk total kas masuk/keluar.
      totalMasuk += totalTerimaPiutang
      totalKeluar += totalBayarHutang

      // Urutkan hutang terdekat berdasarkan sisa hari (yang paling sedikit / minus di atas)
      nearestDebts.sort((a, b) => a.days_left - b.days_left)
      setUpcomingDebts(nearestDebts.slice(0, 3)) // Tampilkan maksimal 3 terdekat

      // 6. Kalkulasi Saldo Akhir
      const saldoAkhir = totalMasuk - totalKeluar

      // 7. Simpan ke state
      setData({
        saldo: saldoAkhir,
        pemasukan: totalMasuk,
        pengeluaran: totalKeluar,
        hutang: sisaHutang,
        totalCicilanPerBulan: akumulasiCicilanPerBulan,
        avgBelanjaHarian: totalBelanjaRumahBulanIni / 30, // Rata-rata dari sebulan
        totalLanggananPerBulan: totalSubs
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

  // ==========================================
  // LOGIKA KESEHATAN FINANSIAL & TIPS DINAMIS
  // ==========================================
  const getFinancialHealth = () => {
    const { saldo, hutang, totalCicilanPerBulan, avgBelanjaHarian, totalLanggananPerBulan } = data;
    
    // RUMUS: (Cicilan Harian + Belanja Rumah Harian + Langganan Harian) + 30% Save
    const cicilanHarian = totalCicilanPerBulan / 30;
    const langgananHarian = totalLanggananPerBulan / 30;
    const totalBebanHarian = cicilanHarian + avgBelanjaHarian + langgananHarian;
    const tabunganHarian = totalBebanHarian * 0.30; 
    const targetPemasukanHarian = totalBebanHarian + tabunganHarian;

    let ratio = saldo > 0 ? (hutang / saldo) * 100 : (hutang > 0 ? 100 : 0);

    const tipText = `Dari data keuangan Anda, Anda memiliki rasio hutang ${ratio.toFixed(1)}% dari saldo kas saat ini. Target pemasukan minimum yang Anda butuhkan adalah ${formatRupiah(targetPemasukanHarian)} per hari. Angka ini mencakup cicilan hutang, rata-rata belanja rumah (${formatRupiah(avgBelanjaHarian)}/hari), tagihan langganan (${formatRupiah(langgananHarian)}/hari), serta alokasi tabungan sebesar 30%. Hindari hutang berlebih agar hidup lebih nyaman.`;

    const statusMap = [
      { cond: ratio === 0, status: 'Sangat Sehat', color: 'bg-green-50 border-green-200 text-green-800', icon: <ShieldCheck size={28} className="text-green-600" /> },
      { cond: ratio <= 10, status: 'Sehat', color: 'bg-blue-50 border-blue-200 text-blue-800', icon: <Activity size={28} className="text-blue-600" /> },
      { cond: ratio <= 30, status: 'Tidak Sehat', color: 'bg-yellow-50 border-yellow-300 text-yellow-800', icon: <AlertCircle size={28} className="text-yellow-600" /> },
      { cond: true, status: 'Collapse', color: 'bg-red-50 border-red-200 text-red-800', icon: <AlertOctagon size={28} className="text-red-600" /> }
    ];

    const currentStatus = statusMap.find(s => s.cond)!;
    return { ...currentStatus, tip: tipText };
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-3 text-gray-600">Memuat dashboard...</span>
      </div>
    )
  }

  const healthData = getFinancialHealth();

  return (
    <div className="p-4 md:p-8 pb-24 md:pb-8">
      {/* HEADER DENGAN TANGGAL HARI INI */}
      <div className="flex flex-col md:flex-row justify-between md:items-end mb-6 gap-2">
        <h1 className="text-2xl font-bold text-gray-800">Dashboard Keuangan</h1>
        <div className="flex items-center gap-2 text-gray-600 bg-white px-4 py-2 rounded-lg border shadow-sm w-fit">
          <CalendarClock size={18} className="text-blue-600" />
          <span className="text-sm font-medium">{formatTanggalLengkap}</span>
        </div>
      </div>
      
      {/* KARTU RINGKASAN */}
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

      {/* INDIKATOR KESEHATAN FINANSIAL */}
      <div className={`mb-8 p-6 rounded-2xl border shadow-sm flex flex-col md:flex-row items-start gap-5 ${healthData.color}`}>
        <div className="p-3 bg-white/70 rounded-2xl shrink-0 shadow-sm">{healthData.icon}</div>
        <div className="flex-1">
          <h2 className="text-lg font-bold mb-2 text-gray-800">Status: {healthData.status}</h2>
          <p className="text-sm font-medium leading-relaxed text-justify opacity-90 text-gray-700">
            {healthData.tip}
          </p>
        </div>
      </div>
      
      {/* PENGINGAT LANGGANAN RUTIN */}
      <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
        <CreditCard size={20} className="text-blue-500" /> 
        Tagihan Langganan Bulan Ini
      </h2>
      
      {subsReminders.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-gray-500 shadow-sm mb-8">
          <p>Belum ada langganan yang dicatat.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {subsReminders.map(sub => (
            <div key={sub.id} className="bg-white p-4 rounded-xl border flex justify-between items-center shadow-sm border-l-4 border-l-blue-500 hover:bg-gray-50 transition">
              <div>
                <p className="text-sm font-bold text-gray-700">{sub.name}</p>
                <p className="text-xs text-gray-400 mt-1">Tiap tanggal {sub.billing_date}</p>
              </div>
              <p className="font-bold text-blue-600 text-sm">{formatRupiah(sub.amount)}</p>
            </div>
          ))}
        </div>
      )}

      {/* PENGINGAT JATUH TEMPO HUTANG */}
      <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
        <AlertCircle size={20} className="text-orange-500" /> 
        Pengingat Cicilan Hutang Terdekat
      </h2>
      
      {upcomingDebts.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-gray-500 shadow-sm">
          <p>Yeay! Tidak ada tagihan hutang yang mendekati jatuh tempo.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {upcomingDebts.map(debt => {
            const nominalPerBulan = Math.round(debt.remaining_amount / Math.max(1, debt.total_installments - debt.paid_installments));
            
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