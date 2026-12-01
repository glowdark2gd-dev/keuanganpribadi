'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { createClient } from '../_utils/supabase/client'
import { LoaderCircle, LogOut, Plus, Trash2, UserRound } from 'lucide-react'
import { useRouter } from 'next/navigation'

type FamilyNik = {
  id: string
  nik: string
  created_at: string
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error &&
      typeof error.message === 'string') {
    return error.message
  }
  return 'Terjadi kesalahan yang tidak dapat dikenali. Silakan coba lagi.'
}

export default function AkunPage() {
  const supabase = createClient()
  const router = useRouter()
  const [userId, setUserId] = useState('')
  const [primaryNik, setPrimaryNik] = useState('')
  const [fullName, setFullName] = useState('')
  const [familyNiks, setFamilyNiks] = useState<FamilyNik[]>([])
  const [newFamilyNik, setNewFamilyNik] = useState('')
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [processingAction, setProcessingAction] = useState<'save-profile' | 'add-family' | 'remove-family' | 'sign-out' | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadAccount = useCallback(async () => {
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError) throw authError
    if (!user) return null

    const [{ data: profile, error: profileError }, { data: aliases, error: aliasesError }] = await Promise.all([
      supabase.from('profiles').select('nik').eq('id', user.id).single(),
      supabase.from('family_niks').select('id, nik, created_at').eq('owner_user_id', user.id).order('created_at')
    ])
    if (profileError) throw profileError
    if (aliasesError) throw aliasesError

    return { user, profile, aliases: aliases || [] }
  }, [supabase])

  useEffect(() => {
    let active = true
    loadAccount()
      .then((account) => {
        if (!active) return
        if (!account) {
          router.replace('/login')
          return
        }
        setUserId(account.user.id)
        setPrimaryNik(account.profile.nik)
        setFullName(typeof account.user.user_metadata.full_name === 'string' ? account.user.user_metadata.full_name : '')
        setFamilyNiks(account.aliases)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Gagal memuat profil.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [loadAccount, router])

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProcessing(true)
    setProcessingAction('save-profile')
    setError('')
    setNotice('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        data: { full_name: fullName.trim() }
      })
      if (updateError) throw updateError
      setNotice('Profil berhasil diperbarui.')
    } catch (cause) {
      setError(`Gagal menyimpan profil: ${cause instanceof Error ? cause.message : 'Kesalahan tidak diketahui.'}`)
    } finally {
      setProcessing(false)
      setProcessingAction(null)
    }
  }

  const handleAddFamilyNik = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProcessing(true)
    setProcessingAction('add-family')
    setError('')
    setNotice('')

    try {
      if (!/^\d{16}$/.test(newFamilyNik)) {
        throw new Error('NIK keluarga harus terdiri dari 16 angka.')
      }
      if (newFamilyNik === primaryNik) {
        throw new Error('Gunakan NIK yang berbeda dari NIK akun utama.')
      }

      const { data: insertedFamilyNik, error: insertError } = await supabase
        .from('family_niks')
        .insert([{ owner_user_id: userId, nik: newFamilyNik }])
        .select('id, nik, created_at')
        .single()
      if (insertError) {
        if (insertError.code === '23505') {
          throw new Error('NIK tersebut sudah digunakan oleh akun atau keluarga lain.')
        }
        if (insertError.code === '42P01' || insertError.code === 'PGRST205') {
          throw new Error('Tabel NIK keluarga belum tersedia. Jalankan migrasi 20261126140000_add_family_nik_aliases.sql di Supabase.')
        }
        if (insertError.code === '42501') {
          throw new Error(`Akses database ditolak. Pastikan migrasi NIK keluarga dan kebijakan RLS sudah dijalankan. ${insertError.message}`)
        }
        throw insertError
      }

      setNewFamilyNik('')
      setNotice('NIK keluarga berhasil ditambahkan. Anggota dapat masuk menggunakan NIK tersebut dan password akun utama.')
      setFamilyNiks((current) => [...current, insertedFamilyNik])
    } catch (cause) {
      setError(`Gagal menambahkan NIK keluarga: ${getErrorMessage(cause)}`)
    } finally {
      setProcessing(false)
      setProcessingAction(null)
    }
  }

  const handleRemoveFamilyNik = async (familyNik: FamilyNik) => {
    if (!window.confirm(`Hapus NIK keluarga ${familyNik.nik}? NIK ini tidak dapat digunakan untuk login lagi.`)) return
    setProcessing(true)
    setProcessingAction('remove-family')
    setError('')
    setNotice('')

    try {
      const { error: deleteError } = await supabase
        .from('family_niks')
        .delete()
        .eq('id', familyNik.id)
        .eq('owner_user_id', userId)
      if (deleteError) throw deleteError

      setFamilyNiks((current) => current.filter((entry) => entry.id !== familyNik.id))
      setNotice('NIK keluarga dihapus. Sesi yang sedang aktif pada perangkat anggota perlu keluar secara manual.')
    } catch (cause) {
      setError(`Gagal menghapus NIK keluarga: ${cause instanceof Error ? cause.message : 'Kesalahan tidak diketahui.'}`)
    } finally {
      setProcessing(false)
      setProcessingAction(null)
    }
  }

  const handleSignOut = async () => {
    setProcessing(true)
    setProcessingAction('sign-out')
    try {
      const response = await fetch('/api/auth/session', { method: 'DELETE' })
      const result: { error?: string } = await response.json()
      if (!response.ok) throw new Error(result.error || 'Sesi tidak dapat diakhiri.')

      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) throw signOutError
      router.replace('/login')
      router.refresh()
    } catch (cause) {
      setError(`Gagal keluar: ${cause instanceof Error ? cause.message : 'Kesalahan tidak diketahui.'}`)
      setProcessing(false)
      setProcessingAction(null)
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Memuat akun...</div>
  }

  return (
    <div className="mx-auto max-w-3xl p-4 pb-24 md:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-blue-100 p-3 text-blue-700"><UserRound size={24} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Akun</h1>
          <p className="text-sm text-gray-500">Kelola profil dan akses keluarga ke akun bersama.</p>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}

      <section className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-gray-800">Profil</h2>
        <form onSubmit={handleProfileSave} className="space-y-4">
          <label className="block text-sm font-medium text-gray-700">
            Nama
            <input
              type="text"
              maxLength={100}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Nama Anda"
              className="mt-1 w-full rounded-lg border p-2.5 font-normal outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            NIK akun utama
            <input value={primaryNik} readOnly className="mt-1 w-full rounded-lg border bg-gray-50 p-2.5 text-gray-600" />
          </label>
          <button type="submit" disabled={processing} className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white hover:bg-slate-900 disabled:opacity-50">
            {processingAction === 'save-profile' ? (
              <span className="inline-flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" /> Menyimpan...</span>
            ) : 'Simpan Profil'}
          </button>
        </form>
      </section>

      <section className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-gray-800">Akses Keluarga</h2>
        <p className="mt-1 text-sm text-gray-600">
          Tambahkan NIK keluarga. Mereka masuk dengan NIK masing-masing dan password akun utama, lalu menggunakan data dan fitur akun ini.
        </p>
        <form onSubmit={handleAddFamilyNik} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            required
            maxLength={16}
            pattern="[0-9]{16}"
            aria-label="NIK keluarga"
            placeholder="NIK keluarga (16 angka)"
            value={newFamilyNik}
            onChange={(event) => setNewFamilyNik(event.target.value.replace(/\D/g, '').slice(0, 16))}
            className="min-w-0 flex-1 rounded-lg border p-2.5 outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button type="submit" disabled={processing} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {processingAction === 'add-family'
              ? <><LoaderCircle size={18} className="animate-spin" /> Menambahkan...</>
              : <><Plus size={18} /> Tambahkan NIK</>}
          </button>
        </form>

        {familyNiks.length === 0 ? (
          <p className="mt-5 rounded-lg border border-dashed p-4 text-center text-sm text-gray-500">Belum ada NIK keluarga yang ditambahkan.</p>
        ) : (
          <ul className="mt-5 divide-y rounded-lg border">
            {familyNiks.map((familyNik) => (
              <li key={familyNik.id} className="flex items-center justify-between gap-3 p-3">
                <span className="font-medium tracking-wide text-gray-800">{familyNik.nik}</span>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handleRemoveFamilyNik(familyNik)}
                  aria-label={`Hapus NIK ${familyNik.nik}`}
                  className="rounded-lg bg-red-50 p-2 text-red-700 hover:bg-red-100 disabled:opacity-50"
                >{processingAction === 'remove-family'
                  ? <LoaderCircle size={16} className="animate-spin" />
                  : <Trash2 size={16} />}</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button
        type="button"
        disabled={processing}
        onClick={handleSignOut}
        className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
      >
        {processingAction === 'sign-out'
          ? <><LoaderCircle size={18} className="animate-spin" /> Mengakhiri sesi...</>
          : <><LogOut size={18} /> Keluar</>}
      </button>
    </div>
  )
}
