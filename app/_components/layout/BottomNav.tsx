import Link from 'next/link';
import { LayoutDashboard, TrendingUp, TrendingDown, Wallet, Menu } from 'lucide-react';

export default function BottomNav() {
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around p-3 pb-safe z-50">
      <Link href="/" className="flex flex-col items-center text-gray-500 hover:text-blue-600">
        <LayoutDashboard size={24} />
        <span className="text-[10px] mt-1">Home</span>
      </Link>
      <Link href="/pemasukan" className="flex flex-col items-center text-gray-500 hover:text-blue-600">
        <TrendingUp size={24} />
        <span className="text-[10px] mt-1">Masuk</span>
      </Link>
      <Link href="/pengeluaran" className="flex flex-col items-center text-gray-500 hover:text-blue-600">
        <TrendingDown size={24} />
        <span className="text-[10px] mt-1">Keluar</span>
      </Link>
      <Link href="/aset" className="flex flex-col items-center text-gray-500 hover:text-blue-600">
        <Wallet size={24} />
        <span className="text-[10px] mt-1">Aset</span>
      </Link>
      <Link href="/menu" className="flex flex-col items-center text-gray-500 hover:text-blue-600">
        <Menu size={24} />
        <span className="text-[10px] mt-1">Menu</span>
      </Link>
    </nav>
  );
}