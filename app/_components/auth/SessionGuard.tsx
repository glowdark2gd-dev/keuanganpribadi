'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { createClient } from '../../_utils/supabase/client'

export default function SessionGuard({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), [])
  const pathname = usePathname()
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (pathname === '/login') return

    let active = true
    let checking = false
    const verifySession = async () => {
      if (checking) return
      checking = true

      try {
        const { error: authStateError } = await supabase.auth.getSession()
        if (authStateError) console.error('Could not restore the browser auth session:', authStateError.message)
        if (!active) return

        const response = await fetch('/api/auth/session', { cache: 'no-store' })
        if (!active) return

        if (response.status === 401) {
          const result = await response.json().catch(() => ({})) as { reason?: string }
          if (!active) return
          try {
            sessionStorage.setItem(
              'login_notice',
              result.reason === 'replaced'
                ? 'Sesi berakhir karena akun ini masuk dari perangkat lain.'
                : 'Sesi login telah berakhir. Silakan masuk kembali.'
            )
          } catch (storageError) {
            console.error('Could not save the session notice:', storageError)
          }

          try {
            const cleanupResponse = await fetch('/api/auth/session', { method: 'DELETE' })
            if (!cleanupResponse.ok) console.error('Could not remove the expired app session.')
          } catch (cleanupError) {
            console.error('Could not contact the app session cleanup endpoint:', cleanupError)
          }
          if (!active) return
          const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
          if (signOutError) console.error('Could not clear the local auth session:', signOutError.message)
          if (active) router.replace('/login')
          return
        }

        if (!response.ok) {
          const result = await response.json().catch(() => ({})) as { error?: string }
          if (active) setError(result.error || 'Sesi tidak dapat diverifikasi. Coba lagi.')
          return
        }

        if (active) {
          setReady(true)
          setError('')
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Sesi tidak dapat diverifikasi. Coba lagi.')
        }
      } finally {
        checking = false
      }
    }

    void verifySession()
    const interval = window.setInterval(verifySession, 30_000)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void verifySession()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [pathname, retry, router, supabase])

  if (pathname === '/login') return children

  if (ready) {
    return (
      <>
        {error && (
          <div role="alert" className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            <span>{error}</span>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="font-semibold underline">
              Coba lagi
            </button>
          </div>
        )}
        {children}
      </>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert" className="max-w-md text-sm text-red-700">{error}</p>
        <button
          type="button"
          onClick={() => {
            setError('')
            setRetry((value) => value + 1)
          }}
          className="rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700"
        >
          Verifikasi ulang
        </button>
      </div>
    )
  }

  return (
    <div role="status" className="flex min-h-[70vh] flex-col items-center justify-center gap-3 p-6 text-center text-slate-600">
      <LoaderCircle size={34} className="animate-spin text-blue-600" />
      <p className="font-semibold">Memeriksa sesi login...</p>
      <p className="text-sm">Mohon tunggu sebentar.</p>
    </div>
  )
}
