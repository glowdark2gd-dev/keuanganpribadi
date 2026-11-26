'use client'

import Link from 'next/link';
import { LayoutDashboard, TrendingDown, TrendingUp, Wallet, CreditCard, FileText, ArrowRightLeft, Scale, UserRound } from 'lucide-react';
import { usePathname } from 'next/navigation';

export default function Sidebar() {
  const pathname = usePathname();
  
  const menuItems = [
    { name: 'Dashboard', icon: LayoutDashboard, href: '/' },
    { name: 'Pemasukan', icon: TrendingUp, href: '/pemasukan' },
    { name: 'Pengeluaran', icon: TrendingDown, href: '/pengeluaran' },
    { name: 'Aset', icon: Wallet, href: '/aset' },
    { name: 'Hutang & Piutang', icon: ArrowRightLeft, href: '/hutang-piutang' },
    { name: 'Langganan', icon: CreditCard, href: '/langganan' }, // <-- Menu Langganan ditambahkan di sini
    { name: 'Arus Kas', icon: FileText, href: '/arus-kas' },
    { name: 'Neraca', icon: Scale, href: '/neraca' }, // <-- Ikon Neraca diubah menjadi Scale
    { name: 'Akun', icon: UserRound, href: '/akun' },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-slate-900 text-white min-h-screen p-4 fixed left-0 top-0 z-40">
      <div className="text-2xl font-bold mb-8 text-center border-b border-slate-700 pb-4 mt-4">
        KeuanganKu
      </div>
      <nav className="flex flex-col gap-2">
        {menuItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link 
              key={item.name} 
              href={item.href} 
              className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                isActive ? 'bg-blue-600 text-white' : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <item.icon size={20} />
              <span>{item.name}</span>
            </Link>
          )
        })}
      </nav>
    </aside>
  );
}