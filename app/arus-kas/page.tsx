'use client'

import { useEffect, useState } from 'react'
import { createClient } from '../_utils/supabase/client'
import { FileText, ArrowDownRight, ArrowUpRight, Wallet } from 'lucide-react'

export default function LaporanArusKas() {
  const [loading, setLoading] = useState(true)
  const [filterBulan, setFilterBulan] = useState(new Date().toISOString().slice(0, 7)) // YYYY-MM
  
  const [reportData, setReportData] = useState({
    saldoAwal: 0,
    pemasukanBiasa: 0,
    penerimaanPiutang: 0,
    pengeluaranBiasa: 0,
    pembayaranHutang: 0,
    saldoAkhir: 0
  })

  const [detailTransactions, setDetailTransactions] = useState<any[]>([])

  const supabase = createClient()

  useEffect(() => {
    async function fetchArusKas() {
      setLoading(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const [year, month] = filterBulan.split('-')
      const startDate = `${filterBulan}-01` 
      const nextMonth = new Date(Number(year), Number(month), 1) 
      const endDate = nextMonth.toISOString().split('T')[0] 

      // 1. MENGHITUNG SALDO AWAL (Semua transaksi SEBELUM tanggal 1 bulan ini)
      const { data: pastTransactions } = await supabase
        .from('transactions')
        .select('amount, type')
        .eq('user_id', user.id)
        .lt('transaction_date', startDate)

      const { data: pastInstallments } = await supabase
        .from('installment_payments')
        .select(`amount, debts_receivables!inner(type, user_id)`)
        .eq('debts_receivables.user_id', user.id)
        .lt('payment_date', startDate)

      let saldoAwal = 0
      pastTransactions?.forEach(trx => {
        if (trx.type === 'pemasukan') saldoAwal += Number(trx.amount)
        if (trx.type === 'pengeluaran') saldoAwal -= Number(trx.amount)
      })
      pastInstallments?.forEach(inst => {
        const type = (inst.debts_receivables as any).type
        if (type === 'piutang') saldoAwal += Number(inst.amount)
        if (type === 'hutang') saldoAwal -= Number(inst.amount)
      })

      // 2. MENGAMBIL TRANSAKSI BULAN INI
      const { data: currentTransactions } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .gte('transaction_date', startDate)
        .lt('transaction_date', endDate)

      const { data: currentInstallments } = await supabase
        .from('installment_payments')
        .select(`*, debts_receivables!inner(type, person_name, user_id)`)
        .eq('debts_receivables.user_id', user.id)
        .gte('payment_date', startDate)
        .lt('payment_date', endDate)

      let pemasukanBiasa = 0
      let pengeluaranBiasa = 0
      let pembayaranHutang = 0
      let penerimaanPiutang = 0
      let gabunganList: any[] = []

      currentTransactions?.forEach(trx => {
        if (trx.type === 'pemasukan') {
          pemasukanBiasa += Number(trx.amount)
          gabunganList.push({ ...trx, sortDate: trx.transaction_date, label: 'Pemasukan', isMasuk: true })
        }
        if (trx.type === 'pengeluaran') {
          pengeluaranBiasa += Number(trx.amount)
          gabunganList.push({ ...trx, sortDate: trx.transaction_date, label: 'Pengeluaran', isMasuk: false })
        }
      })

      currentInstallments?.forEach(inst => {
        const parentData = inst.debts_receivables as any
        if (parentData.type === 'piutang') {
          penerimaanPiutang += Number(inst.amount)
          gabunganList.push({
            id: inst.id, sortDate: inst.payment_date, transaction_date: inst.payment_date,
            category: 'Cicilan Piutang', description: `Terima dari: ${parentData.person_name}`,
            amount: inst.amount, label: 'Pemasukan (Piutang)', isMasuk: true
          })
        }
        if (parentData.type === 'hutang') {
          pembayaranHutang += Number(inst.amount)
          gabunganList.push({
            id: inst.id, sortDate: inst.payment_date, transaction_date: inst.payment_date,
            category: 'Bayar Hutang', description: `Bayar ke: ${parentData.person_name}`,
            amount: inst.amount, label: 'Pengeluaran (Hutang)', isMasuk: false
          })
        }
      })

      // Urutkan rincian transaksi berdasarkan tanggal dari terlama ke terbaru
      gabunganList.sort((a, b) => new Date(a.sortDate).getTime() - new Date(b.sortDate).getTime())

      // LOGIKA RUNNING BALANCE (Saldo Berjalan)
      let currentRunningBalance = saldoAwal
      const listDenganSaldo = gabunganList.map(trx => {
        if (trx.isMasuk) {
          currentRunningBalance += Number(trx.amount)
        } else {
          currentRunningBalance -= Number(trx.amount)
        }
        return { ...trx, runningBalance: currentRunningBalance }
      })

      setDetailTransactions(listDenganSaldo)

      // 3. KALKULASI SALDO AKHIR
      const totalUangMasuk = pemasukanBiasa + penerimaanPiutang
      const totalUangKeluar = pengeluaranBiasa + pembayaranHutang
      const saldoAkhir = saldoAwal + totalUangMasuk - totalUangKeluar

      setReportData({
        saldoAwal, pemasukanBiasa, penerimaanPiutang, pengeluaranBiasa, pembayaranHutang, saldoAkhir
      })
      
      setLoading(false)
    }

    fetchArusKas()
  }, [filterBulan, supabase])

  const formatRupiah = (angka: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka)
  }

  const getNamaBulanLalu = (yyyymm: string) => {
    const [y, m] = yyyymm.split('-')
    const date = new Date(Number(y), Number(m) - 2, 1) // Mundur 1 bulan
    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(date)
  }

  const getNamaBulanSekarang = (yyyymm: string) => {
    const [y, m] = yyyymm.split('-')
    const date = new Date(Number(y), Number(m) - 1, 1)
    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(date)
  }

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-col md:flex-row justify-between items-md-center mb-6 gap-4">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <FileText size={28} className="text-blue-600" />
          Laporan Arus Kas
        </h1>
        <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border shadow-sm w-fit">
          <span className="text-sm font-medium text-gray-600">Pilih Bulan:</span>
          <input 
            type="month" 
            value={filterBulan} 
            onChange={(e) => setFilterBulan(e.target.value)} 
            className="p-1 border rounded outline-none focus:ring-2 focus:ring-blue-500 text-sm font-bold text-gray-800" 
          />
        </div>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-8">
            <div className="bg-slate-800 text-white p-4 flex justify-between items-center">
              <h2 className="font-bold">Ringkasan Bulan {getNamaBulanSekarang(filterBulan)}</h2>
            </div>
            
            <div className="p-6">
              <div className="flex justify-between items-center pb-4 border-b border-gray-100">
                <span className="text-gray-600 font-medium flex items-center gap-2">
                  <Wallet size={18} className="text-gray-400" /> Saldo Awal (Bawaan {getNamaBulanLalu(filterBulan)})
                </span>
                <span className="font-bold text-lg text-gray-800">{formatRupiah(reportData.saldoAwal)}</span>
              </div>

              <div className="py-4 border-b border-gray-100">
                <h3 className="text-sm font-bold text-green-700 flex items-center gap-1 mb-2">
                  <ArrowDownRight size={16} /> ARUS KAS MASUK (DEBET)
                </h3>
                <div className="pl-5 space-y-1">
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>Pemasukan Usaha/Gaji/Pencairan</span>
                    <span>{formatRupiah(reportData.pemasukanBiasa)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>Penerimaan Piutang</span>
                    <span>{formatRupiah(reportData.penerimaanPiutang)}</span>
                  </div>
                </div>
              </div>

              <div className="py-4 border-b border-gray-100">
                <h3 className="text-sm font-bold text-red-700 flex items-center gap-1 mb-2">
                  <ArrowUpRight size={16} /> ARUS KAS KELUAR (KREDIT)
                </h3>
                <div className="pl-5 space-y-1">
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>Pengeluaran Belanja/Operasional/DP</span>
                    <span>{formatRupiah(reportData.pengeluaranBiasa)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>Pembayaran Cicilan Hutang</span>
                    <span>{formatRupiah(reportData.pembayaranHutang)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-between items-center pt-4 mt-2">
                <span className="text-gray-800 font-bold text-lg flex items-center gap-2">
                  <Wallet size={20} className="text-blue-600" /> Saldo Akhir Bulan Ini
                </span>
                <span className={`font-bold text-2xl ${reportData.saldoAkhir < 0 ? 'text-red-600' : 'text-blue-600'}`}>
                  {formatRupiah(reportData.saldoAkhir)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="bg-gray-50 p-4 border-b">
              <h2 className="font-bold text-gray-700">Buku Kas Harian (Ledger)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="text-gray-500 bg-white">
                  <tr>
                    <th className="p-3 border-b">Tanggal</th>
                    <th className="p-3 border-b">Jenis</th>
                    <th className="p-3 border-b">Kategori & Keterangan</th>
                    <th className="p-3 border-b text-right text-green-700">Masuk (Debet)</th>
                    <th className="p-3 border-b text-right text-red-700">Keluar (Kredit)</th>
                    <th className="p-3 border-b text-right bg-blue-50">Saldo Berjalan</th>
                  </tr>
                </thead>
                <tbody>
                  {/* BARIS SALDO AWAL */}
                  <tr className="bg-blue-50/50 border-b">
                    <td className="p-3 text-gray-500 text-xs text-center">-</td>
                    <td className="p-3" colSpan={2}>
                      <span className="font-bold text-gray-700">Saldo Awal Bulan {getNamaBulanLalu(filterBulan)}</span>
                    </td>
                    <td className="p-3 text-right text-gray-400">-</td>
                    <td className="p-3 text-right text-gray-400">-</td>
                    <td className="p-3 text-right font-bold text-blue-700 bg-blue-50/50">{formatRupiah(reportData.saldoAwal)}</td>
                  </tr>

                  {/* DAFTAR TRANSAKSI HARIAN */}
                  {detailTransactions.map((row, index) => (
                    <tr key={index} className="border-b hover:bg-gray-50">
                      <td className="p-3">{row.transaction_date}</td>
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${row.isMasuk ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                          {row.label}
                        </span>
                      </td>
                      <td className="p-3">
                        <p className="font-bold text-gray-800">{row.category}</p>
                        <p className="text-xs text-gray-500 truncate max-w-[200px]">{row.description}</p>
                      </td>
                      <td className="p-3 text-right font-semibold text-green-600">
                        {row.isMasuk ? formatRupiah(row.amount) : '-'}
                      </td>
                      <td className="p-3 text-right font-semibold text-red-600">
                        {!row.isMasuk ? formatRupiah(row.amount) : '-'}
                      </td>
                      <td className="p-3 text-right font-bold text-blue-800 bg-blue-50/20">
                        {formatRupiah(row.runningBalance)}
                      </td>
                    </tr>
                  ))}
                  
                  {/* BARIS PENUTUP (SALDO AKHIR) */}
                  <tr className="bg-gray-100 border-t-2 border-gray-300">
                    <td colSpan={5} className="p-3 text-right font-bold text-gray-700">Saldo Akhir Per {getNamaBulanSekarang(filterBulan)}:</td>
                    <td className="p-3 text-right font-bold text-blue-800 bg-blue-100">{formatRupiah(reportData.saldoAkhir)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}