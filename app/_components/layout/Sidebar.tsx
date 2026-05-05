import Link from 'next/link';
import { LayoutDashboard, TrendingDown, TrendingUp, Wallet, CreditCard, FileText, ArrowRightLeft } from 'lucide-react';

export default function Sidebar() {
  const menuItems = [
    { name: 'Dashboard', icon: LayoutDashboard, href: '/' },
    { name: 'Pemasukan', icon: TrendingUp, href: '/pemasukan' },
    { name: 'Pengeluaran', icon: TrendingDown, href: '/pengeluaran' },
    { name: 'Aset', icon: Wallet, href: '/aset' },
    { name: 'Hutang & Piutang', icon: ArrowRightLeft, href: '/hutang-piutang' },
    { name: 'Arus Kas', icon: FileText, href: '/arus-kas' },
    { name: 'Neraca', icon: CreditCard, href: '/neraca' },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-slate-900 text-white min-h-screen p-4">
      <div className="text-2xl font-bold mb-8 text-center border-b border-slate-700 pb-4">
        KeuanganKu
      </div>
      <nav className="flex flex-col gap-2">
        {menuItems.map((item) => (
          <Link key={item.name} href={item.href} className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-800 transition-colors">
            <item.icon size={20} />
            <span>{item.name}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}