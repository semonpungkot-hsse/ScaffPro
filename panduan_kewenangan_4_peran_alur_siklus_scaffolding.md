# Panduan Kewenangan 4 Peran (RBAC) & Alur Siklus Hidup Scaffolding

Dokumen ini menjelaskan batas kewenangan masing-masing peran di **SmartScaff Pro** serta alur kerja lapangan dari awal perancah dirakit hingga mengalami *Red Tag*, *Expired*, atau modifikasi ulang.

---

## 1. Kewenangan Masing-Masing Peran (4 Role Authority)

### 1. SUPERVISOR (`SUP-01` — Scaffolding Construction Supervisor / Foreman)
* **Tanggung Jawab Utama:** Pembangunan, perbaikan, modifikasi struktur perancah, dan pengajuan pemeriksaan.
* **Kewenangan di Aplikasi:**
  * Membuat **Tiket RFI Baru** (tombol **`+`**) setelah perancah selesai dirakit.
  * Mengunggah 3 foto bukti fisik konstruksi (Tampak Depan, Fondasi Plat Dasar, Tangga Akses).
  * Mengajukan **Re-Inspeksi** apabila perancah terkena *Red Tag*, mendekati batas 7 hari (H-2), kedaluwarsa (*Expired*), atau setelah dilakukan modifikasi struktur.
* **Batasan:** Tidak dapat menerbitkan *Green Tag* sendiri guna menjaga independensi pemeriksaan keselamatan.

### 2. INSPECTOR (`INSP-01` — Certified 3rd-Party / Qualified Scaffolding Inspector)
* **Tanggung Jawab Utama:** Audit independen kelayakan teknis perancah sesuai standar **BS EN 12811** & **OSHA 1926 Subpart L**.
* **Kewenangan di Aplikasi:**
  * Menerima antrean tiket RFI di tab *My Responsibility* (target SLA respons 2 jam).
  * Melakukan **Audit Fisik 6 Titik Kritis**, mengunci koordinat GPS, mengukur kecepatan angin, dan membubuhkan tanda tangan digital.
  * Menerbitkan status tag resmi:
    * **GREEN TAG:** Jika 100% dari 6 titik lulus dan kecepatan angin $< 38\text{ km/jam}$ (berlaku otomatis $7 \times 24\text{ jam}$).
    * **YELLOW TAG:** Jika akses terbatas (wajib *harness* tambahan) atau kecepatan angin $\ge 38\text{ km/jam}$ (*Weather Hold*).
    * **RED TAG:** Jika ada salah satu titik kritis yang gagal/tidak aman.
  * Menautkan (*pairing*) stiker **QR Code / NFC** fisik pada tiang perancah.
* **Batasan:** Tidak ikut merakit/memodifikasi perancah; hanya mengaudit dan mengesahkan status tag.

### 3. USER (`USER-01` — Job Performer / Work Leader)
* **Tanggung Jawab Utama:** Pemimpin kru lapangan yang akan bekerja di atas perancah.
* **Kewenangan di Aplikasi:**
  * Memindai **QR Code** pada tiang perancah sebelum mulai bekerja untuk memastikan status **GREEN TAG** aktif serta mengecek batas beban (**SWL**) dan jumlah maksimal pekerja.
  * Melakukan **Sign Handover** (tanda tangan serah terima kesatu) sebagai bukti penerimaan perancah yang aman bagi kru.
  * Menekan tombol darurat **Laporkan Kondisi Bahaya (Force Red Tag)** kapan saja apabila menemukan papan bergeser, ikatan lepas, atau kondisi tidak aman saat bekerja.
* **Batasan:** Dilarang mengizinkan kru naik jika status masih *Pending RFI*, *Yellow Tag* tanpa pemenuhan syarat, atau *Red Tag*.

### 4. AUTHORITY (`AUTH-01` — Permit Approver / Area Authority)
* **Tanggung Jawab Utama:** Pemilik area fasilitas dan pengesah akhir Izin Kerja (*Permit to Work / PTW*).
* **Kewenangan di Aplikasi:**
  * Memverifikasi keabsahan *Green Tag* secara digital dan memberikan **Sign Handover (Otorisasi PTW Live)** sebagai persetujuan final sebelum pekerjaan dimulai di areanya.
  * Memantau status seluruh perancah di fasilitas, menerima peringatan H-2 sebelum *expired*, dan berwenang mengunci perancah (**Force Red Tag**) jika terjadi insiden atau keadaan darurat area.

---

## 2. Alur Siklus Hidup Perancah (End-to-End Lifecycle)

```text
[1. Rakit Selesai] ──(SUPERVISOR)──> Ajukan Tiket RFI + 3 Foto ──> Status: PENDING RFI (Biru)
                                                                           │
                                                                           ▼
[2. Audit 6 Titik] ──(INSPECTOR)───┬──> Gagal / Tidak Aman ───────> Status: RED TAG (Merah) ──┐
                                   ├──> Angin >= 38 km/jam ───────> Status: YELLOW TAG (Kuning) │
                                   └──> Lulus 100% (< 38 km/jam) ─> Status: GREEN TAG (Hijau)  │
                                                                           │                   │
                                                                           ▼                   │
[3. Serah Terima]  ──(USER & AUTHORITY)──> Sign Handover 2 Arah ──> Status: PTW LIVE (Bekerja)  │
                                                                           │                   │
                     ┌─────────────────────────────────────────────────────┘                   │
                     ▼                                                                         │
[4. Siklus 7 Hari] ──┼──> Sisa Waktu <= 48 Jam (H-2) ──> Peringatan Kuning ke Supervisor       │
                     ├──> Lewat 7 x 24 Jam (Expired) ──> AUTO LOCK: RED TAG (Merah) ───────────┤
                     ├──> Temuan Bahaya di Lapangan ───> Force Red Tag: RED TAG (Merah) ───────┤
                     └──> Butuh Ubah Bentuk/Tinggi ────> Supervisor Ajukan RFI Modifikasi ─────┘
                                                                           │
                                                                           ▼
                                               [5. Perbaikan & Re-Inspeksi ke INSPECTOR]
```

### Penjelasan Langkah Demi Langkah:

1. **Tahap 1 — Pengajuan RFI (`SUPERVISOR`):**
   Perancah selesai dirakit. Supervisor membuka aplikasi, menekan tombol **`+`**, mengisi nomor PTW, area, dimensi, dan 3 foto fisik. Status langsung menjadi **`PENDING RFI`**.
2. **Tahap 2 — Inspeksi & Penerbitan Tag (`INSPECTOR`):**
   Inspektur datang ke lokasi, mengecek 6 titik keselamatan kritis, kecepatan angin, dan GPS:
   * Jika **lolos semua**, terbit **`GREEN TAG`** yang otomatis aktif selama **7 hari ($7 \times 24\text{ jam}$)**.
   * Jika **ada cacat**, terbit **`RED TAG`** — perancah dikunci dan dikembalikan ke Supervisor untuk diperbaiki.
3. **Tahap 3 — Serah Terima / Aktivasi PTW (`USER` & `AUTHORITY`):**
   Meski sudah *Green Tag*, kru belum boleh bekerja sebelum **Job Performer (`USER`)** dan **Area Authority (`AUTHORITY`)** masing-masing menandatangani **Sign Handover** di kartu tag. Setelah keduanya tanda tangan, status menjadi **`PTW LIVE`** dan pekerjaan dimulai.
4. **Tahap 4 — Kembali Menjadi `RED TAG` atau `MODIFIKASI`:**
   Dalam operasionalnya, perancah akan kembali terkunci atau masuk siklus ulang melalui 3 jalur berikut:
   * **Jalur A — Masa Berlaku 7 Hari Habis (`EXPIRED`):** Pada hari ke-5 (H-2), sistem memberi peringatan kuning. Jika lewat 7 hari belum diinspeksi ulang, sistem **otomatis mengubah `GREEN TAG` menjadi `RED TAG`**. Supervisor wajib menekan **Ajukan Re-Inspeksi (Rutin 7 Hari)** agar Inspektur memeriksa ulang.
   * **Jalur B — Modifikasi Struktur (`MODIFICATION`):** Jika di tengah pekerjaan perancah perlu ditambah tinggi, digeser, atau diubah bentuknya, pekerjaan dihentikan sementara. Supervisor menekan **Ajukan Re-Inspeksi** dengan memilih jenis **`Modifikasi`**. Status otomatis berubah menjadi **`PENDING RFI`** (kru dilarang naik selama proses modifikasi) hingga Inspektur mengaudit ulang dan menerbitkan *Green Tag* baru.
   * **Jalur C — Laporan Bahaya Darurat (`FORCE RED TAG`):** Jika `USER`, `AUTHORITY`, atau siapa pun melihat kerusakan atau cuaca ekstrem di lapangan, mereka cukup menekan tombol **Laporkan Kondisi Bahaya**. Seketika status terkunci menjadi **`RED TAG`**, seluruh pekerjaan berhenti, Supervisor melakukan perbaikan, lalu mengajukan **Re-Inspeksi** ke Inspektur.

---

## 3. Ringkasan Cepat (Siapa Melakukan Apa?)

| Kondisi / Status Perancah | Siapa yang Bertindak? | Tombol / Aksi di Aplikasi | Hasil Perubahan Status |
| :--- | :--- | :--- | :--- |
| Perancah baru selesai dirakit | **SUPERVISOR** | **`+` (Buat Tiket RFI)** | `PENDING RFI` |
| Tiket RFI masuk antrean | **INSPECTOR** | **Audit 6 Titik** & TTD | `GREEN TAG` / `YELLOW TAG` / `RED TAG` |
| *Green Tag* terbit, kru mau naik | **USER** & **AUTHORITY** | **Kartu Tag &rarr; Sign Handover** | `PTW LIVE` (Aman Digunakan) |
| Ditemukan bahaya saat bekerja | **USER** / **AUTHORITY** / Semua | **Force Red Tag** | `RED TAG` (Pekerjaan Stop) |
| Perancah *Red Tag* / *Expired* / Mau diubah bentuk | **SUPERVISOR** | **Ajukan Re-Inspeksi** | `PENDING RFI` (Kembali ke Inspektur) |