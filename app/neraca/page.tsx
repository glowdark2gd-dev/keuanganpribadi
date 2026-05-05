'use client'

import { useEffect, useState } from 'react'
import { createClient } from '../_utils/supabase/client'
import { Scale, Building2, Landmark, CheckCircle, AlertTriangle } from 'lucide-react'

export default function LaporanNeraca() {
  const [loading, setLoading] = useState(true)
  const [filterBulan, setFilterBulan] = useState(new Date().toISOString().slice(0, 7)) 

  const [neraca, setNeraca] = useState({
    kas: 0,
    piutang: 0,
    asetTetap: 0, // Ditambahkan ke state
    totalAset: 0,
    
    hutang: 0,
    modal: 0, 
    totalPasiva: 0,
    
    isBalanced: true,
    selisih: 0
  })

  const supabase = createClient()

  useEffect(() => {
    async function fetchNeraca() {
      setLoading(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const [year, month] = filterBulan.split('-')
      const nextMonth = new Date(Number(year), Number(month), 1)
      const endDate = nextMonth.toISOString().split('T')[0]

      // 1. DATA TRANSAKSI KAS
      const { data: transactions } = await supabase
        .from('transactions')
        .select('amount, type, category') // Category penting untuk filter jurnal otomatis
        .eq('user_id', user.id)
        .lt('transaction_date', endDate)

      // 2. DATA HUTANG PIUTANG
      const { data: debtsReceivables } = await supabase
        .from('debts_receivables')
        .select('id, type, total_amount, created_at')
        .eq('user_id', user.id)
        .lt('created_at', endDate)

      // 3. DATA CICILAN TERBAYAR
      const { data: installments } = await supabase
        .from('installment_payments')
        .select(`amount, debts_receivables!inner(type, user_id)`)
        .eq('debts_receivables.user_id', user.id)
        .lt('payment_date', endDate)

      // ==========================================
      // ALGORITMA PERHITUNGAN AKUNTANSI (AUTO-BALANCE)
      // ==========================================
      
      let totalKasIn = 0
      let totalKasOut = 0
      let totalPendapatanMurni = 0
      let totalBebanMurni = 0

      let saldoPiutangBerjalan = 0
      let saldoHutangBerjalan = 0
      let totalHutangPokok = 0
      let totalPiutangPokok = 0

      let totalPencairanPinjaman = 0
      let totalPemberianPinjaman = 0
      let totalDPBarang = 0

      // A. Pilah Arus Kas & Ekuitas Murni
      transactions?.forEach(trx => {
        const nominal = Number(trx.amount)
        if (trx.type === 'pemasukan') {
          totalKasIn += nominal
          // Pisahkan uang pinjaman agar tidak masuk ke Laba/Modal
          if (trx.category === 'Pencairan Pinjaman') totalPencairanPinjaman += nominal
          else if (trx.category === 'Terima DP Barang') { /* Diabaikan dari Modal */ }
          else totalPendapatanMurni += nominal
        }
        if (trx.type === 'pengeluaran') {
          totalKasOut += nominal
          // Pisahkan uang pinjaman & Aset agar tidak masuk ke Beban
          if (trx.category === 'Pemberian Pinjaman') totalPemberianPinjaman += nominal
          else if (trx.category === 'Bayar DP Barang') totalDPBarang += nominal
          else totalBebanMurni += nominal
        }
      })

      // B. Hitung Pokok Hutang/Piutang
      debtsReceivables?.forEach(item => {
        const nominal = Number(item.total_amount)
        if (item.type === 'piutang') {
          saldoPiutangBerjalan += nominal
          totalPiutangPokok += nominal
        }
        if (item.type === 'hutang') {
          saldoHutangBerjalan += nominal
          totalHutangPokok += nominal
        }
      })

      // C. Penyesuaian Saldo dengan Cicilan
      installments?.forEach(inst => {
        const type = (inst.debts_receivables as any).type
        const nominal = Number(inst.amount)
        
        if (type === 'piutang') {
          totalKasIn += nominal        
          saldoPiutangBerjalan -= nominal 
        }
        if (type === 'hutang') {
          totalKasOut += nominal       
          saldoHutangBerjalan -= nominal  
        }
      })

      // D. KALKULASI ASET TETAP & AKRUAL (AUTO-BALANCING MAGIC)
      // Jika Pokok Hutang lebih besar dari Kas yang dicairkan, selisihnya adalah wujud ASET TETAP (Barang)
      const hutangBarangPokok = Math.max(0, totalHutangPokok - totalPencairanPinjaman)
      const nilaiAsetTetap = totalDPBarang + hutangBarangPokok

      // Jika Piutang lebih besar dari Kas yang diberikan, itu adalah Pendapatan Penjualan Kredit
      const piutangBarangPokok = Math.max(0, totalPiutangPokok - totalPemberianPinjaman)
      totalPendapatanMurni += piutangBarangPokok

      // ===============================================
      // PENYUSUNAN NERACA (BALANCE SHEET)
      // ===============================================

      // 1. AKTIVA (Aset)
      const kasAkhir = totalKasIn - totalKasOut
      const totalAktiva = kasAkhir + saldoPiutangBerjalan + nilaiAsetTetap

      // 2. PASIVA (Hutang + Modal)
      const modalBersih = totalPendapatanMurni - totalBebanMurni
      const totalPasiva = saldoHutangBerjalan + modalBersih

      // 3. Validasi
      const selisih = Math.abs(totalAktiva - totalPasiva)
      const isBalanced = selisih <= 1 

      setNeraca({
        kas: kasAkhir,
        piutang: saldoPiutangBerjalan,
        asetTetap: nilaiAsetTetap,
        totalAset: totalAktiva,
        hutang: saldoHutangBerjalan,
        modal: modalBersih,
        totalPasiva: totalPasiva,
        isBalanced: isBalanced,
        selisih: selisih
      })
      
      setLoading(false)
    }

    fetchNeraca()
  }, [filterBulan, supabase])

  const formatRupiah = (angka: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka)
  }

  const getTanggalTerakhir = (yyyymm: string) => {
    const [y, m] = yyyymm.split('-')
    const date = new Date(Number(y), Number(m), 0)
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
  }

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-col md:flex-row justify-between items-md-center mb-6 gap-4">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <Scale size={28} className="text-blue-600" />
          Neraca Keuangan (Balance Sheet)
        </h1>
        <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border shadow-sm w-fit">
          <span className="text-sm font-medium text-gray-600">Per Akhir Bulan:</span>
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
        <div className="max-w-5xl mx-auto">
          {/* INDIKATOR BALANCE */}
          <div className={`mb-6 p-4 rounded-xl border flex items-start gap-3 shadow-sm ${
            neraca.isBalanced ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'
          }`}>
            <div className="mt-0.5">
              {neraca.isBalanced ? <CheckCircle size={24} className="text-green-600" /> : <AlertTriangle size={24} className="text-red-600" />}
            </div>
            <div>
              <h3 className="font-bold text-lg">
                {neraca.isBalanced ? 'Neraca Seimbang (Balanced)' : 'Neraca Tidak Seimbang (Unbalanced)'}
              </h3>
              <p className="text-sm opacity-90 mt-1">
                {neraca.isBalanced 
                  ? 'Sempurna! Pencatatan keuangan Anda sinkron secara logis. Total Aktiva sama persis dengan Total Pasiva.' 
                  : `Terdapat selisih misterius sebesar ${formatRupiah(neraca.selisih)}. Pastikan tidak ada data yang dihapus manual dari database.`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* KIRI: AKTIVA (ASET) */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
              <div className="bg-blue-600 text-white p-4 flex items-center gap-2">
                <Landmark size={20} />
                <h2 className="font-bold text-lg tracking-wide">AKTIVA (ASET)</h2>
              </div>
              
              <div className="p-6 flex-1 space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-blue-800 border-b border-blue-100 pb-2 mb-3 uppercase">Aset Lancar</h3>
                  <div className="space-y-3 pl-2">
                    <div className="flex justify-between items-center text-gray-700">
                      <span>Kas & Bank (Saldo Akhir)</span>
                      <span className="font-bold">{formatRupiah(neraca.kas)}</span>
                    </div>
                    <div className="flex justify-between items-center text-gray-700">
                      <span>Piutang Usaha/Pribadi</span>
                      <span className="font-medium">{formatRupiah(neraca.piutang)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-blue-800 border-b border-blue-100 pb-2 mb-3 uppercase">Aset Tetap</h3>
                  <div className="space-y-3 pl-2">
                    <div className="flex justify-between items-center text-gray-700">
                      <span className="flex flex-col">
                        Nilai Buku Aset/Barang
                        <span className="text-xs text-gray-400 mt-0.5">*Terkalkulasi otomatis dari kredit barang/DP</span>
                      </span>
                      <span className="font-medium text-blue-700">{formatRupiah(neraca.asetTetap)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* TOTAL AKTIVA */}
              <div className="bg-blue-50 p-5 border-t border-blue-100 flex justify-between items-center">
                <span className="font-bold text-blue-900 text-lg">TOTAL AKTIVA</span>
                <span className="font-bold text-blue-700 text-xl">{formatRupiah(neraca.totalAset)}</span>
              </div>
            </div>

            {/* KANAN: PASIVA (HUTANG & MODAL) */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
              <div className="bg-slate-800 text-white p-4 flex items-center gap-2">
                <Building2 size={20} />
                <h2 className="font-bold text-lg tracking-wide">PASIVA (KEWAJIBAN & EKUITAS)</h2>
              </div>
              
              <div className="p-6 flex-1 space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-700 border-b border-slate-200 pb-2 mb-3 uppercase">Kewajiban (Hutang)</h3>
                  <div className="space-y-3 pl-2">
                    <div className="flex justify-between items-center text-gray-700">
                      <span>Hutang Jangka Pendek/Panjang</span>
                      <span className="font-medium text-red-600">{formatRupiah(neraca.hutang)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-700 border-b border-slate-200 pb-2 mb-3 uppercase mt-6">Ekuitas (Modal)</h3>
                  <div className="space-y-3 pl-2">
                    <div className="flex justify-between items-center text-gray-700">
                      <span className="flex flex-col">
                        Laba Ditahan / Modal Bersih
                        <span className="text-xs text-gray-400 mt-0.5">*Akumulasi Pemasukan Murni dikurangi Pengeluaran</span>
                      </span>
                      <span className="font-medium">{formatRupiah(neraca.modal)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* TOTAL PASIVA */}
              <div className="bg-slate-100 p-5 border-t border-slate-200 flex justify-between items-center">
                <span className="font-bold text-slate-900 text-lg">TOTAL PASIVA</span>
                <span className="font-bold text-slate-700 text-xl">{formatRupiah(neraca.totalPasiva)}</span>
              </div>
            </div>
          </div>
          
          <div className="mt-8 text-center text-sm font-medium text-gray-400">
            Kalkulasi Laporan Neraca Per Tanggal {getTanggalTerakhir(filterBulan)}
          </div>
        </div>
      )}
    </div>
  )
}