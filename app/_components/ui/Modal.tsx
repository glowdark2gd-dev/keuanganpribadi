'use client'

import { Loader2, CheckCircle, XCircle, AlertTriangle } from 'lucide-react'

interface ModalProps {
  isOpen: boolean
  status: 'loading' | 'success' | 'error' | 'idle' | 'confirm' // Tambahkan status 'confirm'
  message: string
  onClose: () => void
  onConfirm?: () => void // Tambahkan fungsi untuk tombol Ya
}

export default function Modal({ isOpen, status, message, onClose, onConfirm }: ModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm transition-opacity">
      <div className="bg-white rounded-2xl p-6 w-full max-w-sm text-center shadow-2xl transform transition-all">
        
        {/* Ikon sesuai status */}
        <div className="flex justify-center mb-4">
          {status === 'loading' && <Loader2 className="w-16 h-16 text-blue-600 animate-spin" />}
          {status === 'success' && <CheckCircle className="w-16 h-16 text-green-500" />}
          {status === 'error' && <XCircle className="w-16 h-16 text-red-500" />}
          {status === 'confirm' && <AlertTriangle className="w-16 h-16 text-orange-500" />}
        </div>

        {/* Judul sesuai status */}
        <h3 className="text-xl font-bold mb-2 text-gray-800">
          {status === 'loading' && 'Memproses...'}
          {status === 'success' && 'Berhasil!'}
          {status === 'error' && 'Terjadi Kesalahan'}
          {status === 'confirm' && 'Konfirmasi'}
        </h3>
        
        {/* Pesan detail */}
        <p className="text-gray-600 mb-6 text-sm">{message}</p>

        {/* Tombol (Beda tampilan jika statusnya confirm) */}
        {status === 'confirm' ? (
          <div className="flex gap-3">
            <button 
              onClick={onClose} 
              className="flex-1 py-2.5 rounded-xl font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
            >
              Batal
            </button>
            <button 
              onClick={onConfirm} 
              className="flex-1 py-2.5 rounded-xl font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors"
            >
              Ya, Lanjutkan
            </button>
          </div>
        ) : status !== 'loading' ? (
          <button 
            onClick={onClose} 
            className={`w-full py-2.5 rounded-xl font-semibold text-white transition-colors ${
              status === 'success' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            Tutup
          </button>
        ) : null}
      </div>
    </div>
  )
}