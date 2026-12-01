import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import Sidebar from './_components/layout/Sidebar'
import BottomNav from './_components/layout/BottomNav'
import SessionGuard from './_components/auth/SessionGuard'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Aplikasi Keuangan',
  description: 'Catat arus kas dan neraca keuangan',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id">
      <body className={`${inter.className} bg-gray-50 text-gray-900`}>
        <div className="flex h-screen overflow-hidden">
          {/* Sidebar Desktop */}
          <Sidebar />
          
          {/* Konten Halaman */}
          {/* KUNCI PERBAIKAN: Ditambahkan md:ml-64 di sini */}
          <main className="flex-1 overflow-y-auto pb-20 md:pb-0 md:ml-64">
            <SessionGuard>{children}</SessionGuard>
          </main>

          {/* Navigasi Bawah Mobile */}
          <BottomNav />
        </div>
      </body>
    </html>
  )
}