'use client'

import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, TrendingUp, TrendingDown, Wallet, Menu, X, ArrowRightLeft, FileText, CreditCard, Scale, UserRound } from 'lucide-react';

export default function BottomNav() {
  const pathname = usePathname();
  const [showMenu, setShowMenu] = useState(false); // State untuk memunculkan laci menu

  // Menu tambahan yang akan disembunyikan di dalam Pop-up
  const extraMenus = [
    { name: 'Hutang & Piutang', icon: ArrowRightLeft, href: '/hutang-piutang' },
    { name: 'Langganan', icon: CreditCard, href: '/langganan' }, // Menu Langganan ditambahkan
    { name: 'Arus Kas', icon: FileText, href: '/arus-kas' },
    { name: 'Neraca', icon: Scale, href: '/neraca' }, // Ikon Neraca diubah menjadi Scale
    { name: 'Akun', icon: UserRound, href: '/akun' },
  ];

  return (
    <>
      {/* NAVIGASI BAWAH UTAMA */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around p-3 pb-safe z-40">
        <Link href="/" className={`flex flex-col items-center ${pathname === '/' ? 'text-blue-600' : 'text-gray-500 hover:text-blue-600'}`}>
          <LayoutDashboard size={24} />
          <span className="text-[10px] mt-1 font-medium">Home</span>
        </Link>
        <Link href="/pemasukan" className={`flex flex-col items-center ${pathname === '/pemasukan' ? 'text-blue-600' : 'text-gray-500 hover:text-blue-600'}`}>
          <TrendingUp size={24} />
          <span className="text-[10px] mt-1 font-medium">Masuk</span>
        </Link>
        <Link href="/pengeluaran" className={`flex flex-col items-center ${pathname === '/pengeluaran' ? 'text-blue-600' : 'text-gray-500 hover:text-blue-600'}`}>
          <TrendingDown size={24} />
          <span className="text-[10px] mt-1 font-medium">Keluar</span>
        </Link>
        <Link href="/aset" className={`flex flex-col items-center ${pathname === '/aset' ? 'text-blue-600' : 'text-gray-500 hover:text-blue-600'}`}>
          <Wallet size={24} />
          <span className="text-[10px] mt-1 font-medium">Aset</span>
        </Link>
        
        {/* INI KUNCINYA: Mengganti Link menjadi Button onClick */}
        <button 
          onClick={() => setShowMenu(true)} 
          className="flex flex-col items-center text-gray-500 hover:text-blue-600"
        >
          <Menu size={24} />
          <span className="text-[10px] mt-1 font-medium">Menu</span>
        </button>
      </nav>

      {/* POP-UP LACI MENU TAMBAHAN */}
      {showMenu && (
        <div className="md:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm">
          {/* Latar belakang transparan untuk menutup menu jika diklik area kosong */}
          <div className="absolute inset-0" onClick={() => setShowMenu(false)}></div>
          
          {/* Kotak Putih yang muncul dari bawah */}
          <div className="relative w-full bg-white rounded-t-3xl p-6 pb-12 shadow-2xl transform transition-transform">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-lg text-gray-800">Menu Lainnya</h3>
              <button 
                onClick={() => setShowMenu(false)}
                className="p-2 bg-gray-100 rounded-full text-gray-600 hover:bg-gray-200"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="flex flex-col gap-3">
              {extraMenus.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link 
                    key={item.name}
                    href={item.href}
                    onClick={() => setShowMenu(false)} // Tutup laci setelah menu diklik
                    className={`flex items-center gap-4 p-4 rounded-xl border ${
                      isActive ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-gray-50 border-gray-100 text-gray-700'
                    }`}
                  >
                    <item.icon size={22} className={isActive ? 'text-blue-600' : 'text-gray-500'} />
                    <span className="font-semibold">{item.name}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}