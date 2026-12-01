'use client'

import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { createClient } from '../_utils/supabase/client'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const [nik, setNik] = useState('')
  const [password, setPassword] = useState('')
  const [isLogin, setIsLogin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    let timer: number | undefined
    try {
      const message = sessionStorage.getItem('login_notice')
      if (message) {
        sessionStorage.removeItem('login_notice')
        timer = window.setTimeout(() => setNotice(message), 0)
      }
    } catch (storageError) {
      console.error('Could not read the session notice:', storageError)
    }
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [])

  const registerAppSession = async (loginNik: string, intent?: 'signup') => {
    const response = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nik: loginNik, ...(intent ? { intent } : {}) }),
    })
    const result: { error?: string } = await response.json()
    if (!response.ok) throw new Error(result.error || 'Sesi login tidak dapat dibuat.')
  }

  const clearLocalSession = async () => {
    try {
      const response = await fetch('/api/auth/session', { method: 'DELETE' })
      if (!response.ok) console.error('Could not remove the incomplete app session.')
    } catch (cleanupError) {
      console.error('Could not contact the app session cleanup endpoint:', cleanupError)
    }

    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
    if (signOutError) console.error('Could not clear the local auth session:', signOutError.message)
  }

  const enterApp = async (loginNik: string) => {
    try {
      await registerAppSession(loginNik)
      router.replace('/')
      router.refresh()
    } catch (cause) {
      await clearLocalSession()
      throw cause
    }
  }

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setNotice('')

    const dummyEmail = `${nik}@keuangan.local`

    try {
      if (isLogin) {
        const { error: primaryLoginError } = await supabase.auth.signInWithPassword({
          email: dummyEmail,
          password
        })
        if (!primaryLoginError) {
          await enterApp(nik)
          return
        }
        if (primaryLoginError.code !== 'invalid_credentials') {
          throw primaryLoginError
        }

        const response = await fetch('/api/auth/family-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nik, password })
        })
        const result: { access_token?: string; refresh_token?: string; error?: string } = await response.json()
        if (!response.ok) throw new Error(result.error || 'Login gagal.')
        if (!result.access_token || !result.refresh_token) {
          throw new Error('Sesi login tidak valid.')
        }

        const { error: sessionError } = await supabase.auth.setSession({
          access_token: result.access_token,
          refresh_token: result.refresh_token
        })
        if (sessionError) throw sessionError
        await enterApp(nik)
      } else {
        if (!/^\d{16}$/.test(nik)) throw new Error('NIK harus terdiri dari 16 angka.')
        const checkResponse = await fetch('/api/auth/family-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nik, password, intent: 'check-registration' })
        })
        const checkResult: {
          error?: string
          access_token?: string
          refresh_token?: string
          familyAccount?: boolean
        } = await checkResponse.json()
        if (!checkResponse.ok) {
          throw new Error(checkResult.error || 'NIK tidak dapat digunakan untuk pendaftaran.')
        }
        if (checkResult.familyAccount) {
          if (!checkResult.access_token || !checkResult.refresh_token) {
            throw new Error('Sesi login tidak valid.')
          }
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: checkResult.access_token,
            refresh_token: checkResult.refresh_token
          })
          if (sessionError) throw sessionError
          await enterApp(nik)
          return
        }

        const { data, error } = await supabase.auth.signUp({
          email: dummyEmail,
          password,
        })
        if (error) throw error
        if (!data.user) throw new Error('Akun tidak berhasil dibuat. Silakan coba lagi.')
        if (!data.session) {
          throw new Error('Akun dibuat, tetapi sesi belum aktif. Masuk setelah proses konfirmasi email selesai.')
        }

        try {
          await registerAppSession(nik, 'signup')
        } catch (cause) {
          await clearLocalSession()
          throw cause
        }

        router.replace('/')
        router.refresh()
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat autentikasi.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4 z-50 fixed inset-0">
      <div className="bg-white p-8 rounded-xl shadow-lg w-full max-w-md">
        <h1 className="text-2xl font-bold text-center mb-6">
          {isLogin ? 'Login Keuangan' : 'Register Akun'}
        </h1>
        
        {error && <div className="bg-red-100 text-red-600 p-3 rounded mb-4 text-sm">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded bg-blue-50 p-3 text-sm text-blue-700">{notice}</div>}

        <form onSubmit={handleAuth} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">NIK (16 Digit)</label>
            <input
              type="text"
              inputMode="numeric"
              required
              maxLength={16}
              pattern="[0-9]{16}"
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Masukkan NIK"
              value={nik}
              onChange={(e) => setNik(e.target.value.replace(/\D/g, '').slice(0, 16))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition disabled:bg-blue-300"
          >
            {loading ? (
              <span className="inline-flex items-center justify-center gap-2">
                <LoaderCircle size={18} className="animate-spin" />
                {isLogin ? 'Memeriksa akun...' : 'Membuat akun...'}
              </span>
            ) : (isLogin ? 'Masuk' : 'Daftar')}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-gray-600">
          <button onClick={() => setIsLogin(!isLogin)} className="text-blue-600 font-semibold hover:underline">
            {isLogin ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Login'}
          </button>
        </p>
      </div>
    </div>
  )
}