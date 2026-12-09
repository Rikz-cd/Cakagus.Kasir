# CAK AGUS – Kasir & Pencatatan Keuangan dengan Asisten AI

Aplikasi web untuk toko **CAK AGUS** (print/fotocopy, ATK, minuman). Admin mencatat pemasukan dan pengeluaran, melihat laporan, dan memakai **asisten AI lewat chat** yang mengerti bahasa sehari-hari: cukup ketik `jual es teh 2 qris`, transaksi tercatat otomatis.


- **Demo online:** https://cakagus-comp.web.app
- **Login:** username `admin` / password `toko123`
- **Link n8n** https://n8n.yadikazone.my.id/workflow/eEHQdKAZOODnuvmK
- **Database Menggunakan Firebase**

## Manfaat

| Masalah di toko | Solusi di aplikasi |
|---|---|
| Mencatat penjualan satu per satu lewat form itu lambat | Cukup ketik kalimat di chat, AI mengisi jenis, nama, jumlah, harga, dan metode bayar |
| Catatan buku kas di Excel sulit dijumlah dan dibandingkan | Import Excel sekali klik, lalu dashboard menghitung laba, tren, dan produk terlaris |
| Pemilik tidak tahu hari atau barang mana yang paling untung | Panel analisis menampilkan hari terbaik, 5 terlaris, dan perbandingan dengan periode sebelumnya |
| Admin bergantian, tidak jelas siapa yang mencatat | Setiap transaksi menyimpan nama admin yang login |

## Fitur

### Dashboard (`admin/`)
- Kartu ringkasan: total tunai, QRIS, pengeluaran, laba/rugi.
- Filter: pencarian, kategori, metode bayar, periode (hari ini, kemarin, minggu ini, bulan ini, rentang tanggal).
- **Panel analisis:** perbandingan dengan periode sebelumnya, grafik tren harian/bulanan, 5 produk terlaris, komposisi pemasukan (kategori, tunai vs QRIS), statistik cepat.
- Riwayat transaksi dengan subtotal per hari, edit, hapus, dan *Input Data Lalu* (backdate). Tampil 100 baris per halaman.
- Export Excel sesuai filter aktif.
- Hapus semua transaksi (harus mengetik `HAPUS`).

### Halaman lain
| Folder | Fungsi |
|---|---|
| `pemasukan/` | Input pemasukan (print/fotocopy, barang ATK, minuman, lainnya) |
| `pengeluaran/` | Input pengeluaran |
| `barang/` | Kelola daftar barang dan harga |

### Chat AI (tombol bulat di dashboard)
- Catat transaksi dari bahasa biasa: `jual es teh 2 qris`, `beli kertas hvs 50000`.
- Laporan lewat chat: `laporan hari ini`.
- Tanya jawab singkat dan percakapan umum.
- Mengingat nama admin yang sedang login.
- Import file Excel buku kas dengan pratinjau dan konfirmasi.

## Integrasi AI

**Model:** DeepSeek (`deepseek-chat`) lewat node *AI Agent* di n8n.

**Alur input → AI → output:**

```
Admin mengetik pesan di chat dashboard
        │  POST { sessionId, admin, chatInput }
        ▼
Webhook n8n ──► ambil daftar barang dari Firestore (katalog harga)
        ▼
AI Agent (DeepSeek) + katalog
        │  menentukan intent: transaksi | laporan | tanya | chat
        │  dan mengekstrak jenis, nama, jumlah, harga, metode, total
        ▼
Percabangan intent
  ├─ transaksi ► normalisasi data ► simpan ke Firestore ► balasan sukses
  ├─ laporan   ► tentukan periode ► query Firestore ► hitung ► balasan laporan
  └─ lainnya   ► balasan chat
        ▼
Respond to Webhook  { output } ► tampil di bubble chat
```

Pilihan desain:
- AI hanya **menafsirkan** kalimat menjadi data terstruktur. Penyimpanan dan penjumlahan laporan dilakukan kode, bukan AI, sehingga angka tidak "dikarang".
- Katalog barang dikirim ke AI agar harga otomatis terisi untuk barang yang sudah terdaftar.
- Import Excel (ribuan baris) sengaja diproses di browser, bukan lewat AI/n8n, karena cepat, gratis, dan hasilnya deterministik.

## Workflow n8n

Node utama (18 node, file workflow diekspor dari n8n):

```mermaid
flowchart LR
  A[Webhook Chat] --> B{Ada Data Excel?}
  B -- ya --> C[Pecah Baris Excel] --> N
  B -- tidak --> D[Ambil Daftar Barang] --> E[Siapkan Katalog] --> F[AI Agent<br/>DeepSeek] --> G[Parse Jawaban AI] --> H{Transaksi?}
  H -- ya --> N[Normalisasi Data] --> S[Simpan ke Firestore] --> OK[Balasan Sukses] --> R[Respond to Webhook]
  H -- tidak --> L{Laporan?}
  L -- ya --> P[Siapkan Periode] --> T[Ambil Transaksi] --> HL[Hitung Laporan] --> R
  L -- tidak --> BC[Balasan Chat] --> R
```

