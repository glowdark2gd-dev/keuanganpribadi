This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Aset yang Dimiliki

Jalankan SQL di `supabase/migrations/20261126111700_create_assets.sql` pada SQL Editor proyek Supabase sebelum menggunakan halaman Aset. Migrasi ini membuat tabel aset dan kebijakan Row Level Security agar setiap pengguna hanya dapat mengakses aset miliknya sendiri.

## Deploy on Netlify

Jalankan migrasi Supabase sesuai urutan nama file di `supabase/migrations/` pada SQL Editor sebelum menggunakan fitur aset dan akun keluarga. Untuk Netlify, atur `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` pada environment variables site. `SUPABASE_SERVICE_ROLE_KEY` hanya digunakan server untuk menyelesaikan login NIK keluarga; jangan pernah memberi awalan `NEXT_PUBLIC_` atau mengirimkannya ke browser.

Untuk sesi login 24 jam per NIK dan satu perangkat aktif per NIK, jalankan juga `supabase/migrations/20261201070000_enforce_device_sessions.sql` di Supabase. Login dengan NIK yang sama dari perangkat lain akan mengakhiri sesi sebelumnya; NIK keluarga memiliki sesi terpisah. Fitur ini memerlukan `SUPABASE_SERVICE_ROLE_KEY` di environment server.

Bukti transaksi baru disimpan di bucket Cloudflare R2 privat. Atur `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, dan `R2_BUCKET_NAME` (nama bucket dari dashboard Cloudflare) sebagai environment variables server di Netlify, lalu deploy ulang. Token R2 sebaiknya hanya memiliki izin baca/tulis objek pada bucket tersebut. Jangan gunakan awalan `NEXT_PUBLIC_` untuk kredensial R2 atau mengirimkannya ke browser. Upload bukti menerima gambar JPG, PNG, WebP, atau GIF hingga 5 MB. Menghapus transaksi juga menghapus bukti R2-nya. Bukti lama yang URL-nya tersimpan di Supabase tetap dapat dibuka dan tidak otomatis dipindahkan.
