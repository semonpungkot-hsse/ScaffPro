# SmartScaff Pro — Master Architecture, PWA & Antigravity Vibe-Coding Guide

Dokumen ini adalah **Single Source of Truth** yang menyatukan cetak biru teknis **SmartScaff Pro**, aturan operasional perancah global (**BS EN 12811**, **OSHA 1926 Subpart L**, **ISO 45001**), batasan kuota **Google Apps Script Consumer (`@gmail.com` + 5 TB Google One)**, filosofi **Ponytail GAS**, konfigurasi **Cloudflare Workers + PWA**, serta kesiapan **Edge AI (Groq)** agar selalu konsisten untuk pengembangan lanjutan di **Antigravity**.

---

## 1. Struktur Paket Proyek (`smartscaff-pro-cloudflare-pwa`)

```text
smartscaff-pro-cloudflare-pwa/
├── ANTIGRAVITY_MASTER_GUIDE.md                              # Quick-Start & indeks navigasi dokumentasi
├── antigravity_master_guide_unified_documentation.md        # Single Source of Truth arsitektur & deploy (File ini)
├── AI_RULES_AND_SKILLS.md                                   # Aturan keras AI, kontrak API & playbook fitur (termasuk AI)
├── google_apps_script_ponytail_skill.md                     # Standar engineering GAS Ponytail (Batch I/O, Lock, Cache)
├── Google_Apps_Script_Consumer_Quotas_and_Limits_Reference-v2.md # Referensi kuota resmi @gmail.com + 5 TB Drive
├── wrangler.jsonc                                           # Konfigurasi Cloudflare Workers + Static Assets (./public)
├── package.json                                             # Script dev (wrangler dev), deploy & zip
├── build-zip.js                                             # Generator arsip .zip siap deploy (tanpa dependensi luar)
├── .env.example                                             # Template Environment Variables (.dev.vars / Cloudflare)
├── src/
│   └── index.js                                             # Cloudflare Worker Edge API Gateway (/api/gateway), Cache, Failover & Edge AI
├── public/
│   ├── index.html                                           # Frontend Single-File Mobile PWA (Zero GAS/AI secret exposure)
│   ├── manifest.webmanifest                                 # Web App Manifest (Standalone PWA Android & iOS)
│   ├── sw.js                                                # Service Worker (Offline App Shell + Network-Only /api/)
│   └── icon.svg                                             # Ikon Vektor PWA SmartScaff Pro
└── gas/
    ├── Code.gs                                              # Backend Google Apps Script (Batch I/O, Chunked Cache, RBAC, 7-Day Trigger)
    └── appsscript.json                                      # Manifest V8 Runtime (TimeZone Asia/Dubai & OAuth Scopes minimal)
```

---

## 2. Ringkasan Aturan Keras & Infrastruktur (`HARD RULES`)

> Detail lengkap dan *playbook* pengembangan fitur baru (termasuk AI) selalu mengacu ke [`AI_RULES_AND_SKILLS.md`](./AI_RULES_AND_SKILLS.md).

1. **Keamanan Rahasia & URL Backend (`Zero Exposure`):**
   - **DILARANG** menaruh URL `https://script.google.com/macros/s/.../exec`, `GROQ_API_KEY`, `SPREADSHEET_ID`, atau `DRIVE_FOLDER_ID` asli ke dalam `public/`, `gas/Code.gs` di Git, maupun file dokumentasi `.md`.
   - Semua panggilan API frontend wajib melalui endpoint relatif **`/api/gateway`**.
   - Simpan kredensial asli hanya di:
     - **GAS Editor:** konstanta `SPREADSHEET_ID` dan `DRIVE_FOLDER_ID` di baris atas `Code.gs` (atau `ScriptProperties`).
     - **Lokal:** file `.dev.vars` (dari `.env.example`, tidak di-commit).
     - **Produksi:** **Cloudflare Workers > Settings > Variables and Secrets** (`GAS_PRIMARY_URL`, `GAS_NODES`, `SUPPORT_WHATSAPP`, dan `GROQ_API_KEY` untuk fitur AI).
2. **Standar `gas-ponytail` & `CONSUMER_GAS_GUARDRAILS` (`gas/Code.gs`):**
   - **Batch I/O Mutlak:** Dilarang memanggil `getValue()`, `setValue()`, atau `appendRow()` di dalam perulangan. Gunakan `getValues()` dan `setValues()`.
   - **Chunked `CacheService` (`<= 90.000` karakter/key):** `handleGetFeed_()` memecah payload besar (`FEED_CACHE_CHUNK_SIZE = 90000`, `FEED_CACHE_TTL_SEC = 600`) + `FEED_VERSION_CACHE` agar `GET /api/gateway?action=getFeed` selesai cepat tanpa memboroskan kuota `PropertiesService` (50.000/hari).
   - **Upload Drive di Luar `LockService`:** `preUploadMediaIfNeeded_()` dan `uploadBase64ToDrive_()` wajib dijalankan **sebelum** `LockService.getScriptLock()`, dan `handleLogin_()` tidak boleh ditahan oleh `ScriptLock`.
   - **Invalidasi Cache:** Setiap mutasi (`submitRfi`, `submitAudit`, `submitHandover`, `reportHazard`) wajib memanggil `invalidateFeedCache_()` setelah `SpreadsheetApp.flush()`.
3. **Standar UI/UX Mobile-First, Bilingual, Navigasi & PWA (`public/index.html` & `public/sw.js`):**
   - **Z-Index & Safe-Area:** `.bottom-nav-bar` (`z-40`, auto-hide saat keyboard fokus), `rfiModal`/`inspectionModal`/`advancedFilterModal` (`z-50`), `qrScannerModal`/`historyModal` (`z-[65]`), `scafftagModal` (`z-[75]`), `hazardModal`/`handoverModal` (`z-[80]`), `iosInstallModal` (`z-[85]`), `lightboxModal` (`z-[90]`), `#toastContainer` (`z-[95]`). Footer aksi memakai `.safe-bottom-pad`, dan `apple-mobile-web-app-status-bar-style` wajib `"default"`.
   - **Login Clean & Bilingual (`ID` Default / `EN`):** Tombol Install App (kiri atas), WhatsApp Support (kanan atas, **hanya** di Login), pemilih bahasa bendera SVG (`scaff_lang`), copyright `&copy; 2025 HSSE.Tech`, serta kamus `I18N` penuh.
   - **Smart Android Back & 1-Handed UX:** `MODAL_STACK_IDS` + `popstate` + `scopeScrollTop`, tombol **Kembali / Back** di footer modal, drag handle bottom sheet, Detail 2-Tab (`Overview` & `Timeline` lengkap + 3 foto), Lightbox pinch-to-zoom, short unique QR `SC-XXXXX`, label bebas underscore (`formatCodeLabel`), serta paginasi `FEED_PAGE_SIZE = 25` + `ETag` sync.
   - **Offline-First & Optimistic UI:** Pertahankan `saveFeedToCache()`, `loadFeedFromCache()`, `enqueueOfflineAction()`, dan `pendingLocalMutations`. Setiap perubahan aset shell wajib menaikkan `APP_SHELL_CACHE` di `public/sw.js`.
4. **Kesiapan Edge AI (`src/index.js`):**
   - Fitur AI (seperti `action: 'aiAssist'` untuk analisis RFI/inspeksi/rekomendasi keselamatan perancah) dieksekusi di **Cloudflare Worker (`src/index.js`)** menggunakan `env.GROQ_API_KEY` dengan output JSON terstruktur—**tanpa** memakan kuota `UrlFetchApp` atau slot konkurensi Google Apps Script.

---

## 3. Matriks Kewenangan 4 Peran (RBAC) & Siklus Hidup Scaffolding

1. **`SUPERVISOR` (Scaffolding Construction Supervisor / Foreman):**
   - Mengajukan **Tiket RFI Baru** setelah struktur selesai dirakit (disertai dimensi & 3 foto wajib terkompresi).
   - Mengajukan **Re-Inspeksi** apabila perancah terkena `RED_TAG`, mendekati batas 7 hari (H-2), `EXPIRED`, atau mengalami **Modifikasi Struktur**.
2. **`INSPECTOR` (Certified 3rd-Party / Qualified Scaffolding Inspector):**
   - Menerima antrean tiket RFI dan melakukan **Audit Fisik 6 Titik Kritis** (`BaseFoundationOk`, `StructuralPipesOk`, `BracingTiesOk`, `DeckPlanksOk`, `GuardrailsOk`, `AccessLadderOk`), mengunci koordinat GPS, mengecek kecepatan angin (otomatis `YELLOW_TAG` jika $\ge 38\text{ km/jam}$), menautkan QR Code fisik, dan membubuhkan tanda tangan digital.
   - Menerbitkan `GREEN_TAG` (berlaku otomatis $7 \times 24\text{ jam}$), `YELLOW_TAG`, atau `RED_TAG`.
3. **`USER` (Job Performer / Work Leader):**
   - Memindai QR Code pada tiang perancah untuk mengecek validitas `GREEN_TAG` dan batas beban (**SWL**).
   - Menandatangani **Sign Handover** (tanda tangan pertama) sebelum kru naik ke ketinggian.
   - Berhak menekan tombol darurat **Laporkan Kondisi Bahaya (`reportHazard` / Force Red Tag)** kapan saja.
4. **`AUTHORITY` (Permit Approver / Area Authority):**
   - Memverifikasi keabsahan `GREEN_TAG` dan memberikan **Sign Handover (Otorisasi PTW Live)** sebagai persetujuan akhir izin kerja.
   - Memantau perancah di area kerjanya dan berwenang melakukan **Force Red Tag** jika terjadi keadaan darurat.

---

## 4. Kontrak API (`/api/gateway`)

| Method | Endpoint / Action | Deskripsi & Payload | Caching & Failover |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/gateway?action=getFeed` | Mengambil `masterSettings` & daftar `scaffolds` (beserta `Rfis`, `Audits`, `Handover`). Mendukung `&etag=...` (`not_modified` fast-path). | Load-balanced ke `GAS_NODES` + Edge Cache Cloudflare (`caches.default`) + GAS `FEED_ETAG`. |
| `POST` | `/api/gateway` (`action: "login"`) | Autentikasi `accessCode` terhadap sheet `user` + proteksi *Brute-Force Lockout*. | Diteruskan langsung ke `GAS_PRIMARY_URL` tanpa `ScriptLock`. |
| `POST` | `/api/gateway` (`action: "submitRfi"`) | Menyimpan pengajuan RFI baru / re-inspeksi + unggah foto ke Google Drive. | Upload Drive di luar `ScriptLock`, invalidasi cache otomatis. |
| `POST` | `/api/gateway` (`action: "submitAudit"`) | Menyimpan hasil audit 6 titik + validasi server angin $\ge 38\text{ km/jam}$ + timer 7 hari. | Enforced server-side safety rules + tanda tangan ke Drive. |
| `POST` | `/api/gateway` (`action: "submitHandover"`) | Menyimpan tanda tangan serah terima 2 arah (`USER` & `AUTHORITY`) untuk aktivasi `PTW LIVE`. | Memperbarui `TabHandoverAuth` & status operasional. |
| `POST` | `/api/gateway` (`action: "reportHazard"`) | Mengunci perancah seketika menjadi `RED_TAG` (*Force Red Tag*) dan mencatat pelapor. | Prioritas tinggi dengan `LockService` + invalidasi cache. |
| `POST` | `/api/gateway` (`action: "aiAssist"`) | *(Planned Edge AI)* Analisis deskripsi RFI/cacat & rekomendasi standar BS EN 12811 / OSHA. | Langsung di Cloudflare Worker (`env.GROQ_API_KEY`), 0 kuota GAS. |

---

## 5. Panduan Preview Lokal & Deploy (GAS + Cloudflare Workers)

### Langkah A: Setup Backend Google Apps Script (Sekali Jalan)
1. Buka proyek Google Apps Script Anda, tampilkan `appsscript.json` melalui **Project Settings**, lalu salin isi `gas/appsscript.json`.
2. Buka `Code.gs`, salin isi `gas/Code.gs`, lalu isi dua konstanta di baris paling atas langsung di editor GAS (jangan di-commit ke Git):
   - `SPREADSHEET_ID = 'YOUR_PRIMARY_SPREADSHEET_ID'`
   - `DRIVE_FOLDER_ID = 'YOUR_DRIVE_FOLDER_ID'`
3. Pilih fungsi **`setupAllOnce`** di dropdown toolbar atas dan klik **Run** satu kali (setujui izin Google Sheets, Google Drive, dan Trigger per jam).
4. Klik **Deploy > New deployment > Web app** (*Execute as: Me*, *Who has access: Anyone*) dan salin URL Web App yang dihasilkan.

### Langkah B: Preview Lokal di Komputer Anda
1. Install dependencies:
   ```powershell
   npm install
   ```
2. Buat file `.dev.vars` di root project (salin dari `.env.example`, jangan di-commit) dan isi URL GAS Anda:
   ```env
   GAS_PRIMARY_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
   GAS_NODES=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
   SUPPORT_WHATSAPP=6281366303014
   # GROQ_API_KEY=gsk_... (opsional saat mengembangkan fitur Edge AI)
   ```
3. Jalankan server preview lokal:
   ```powershell
   npm run dev
   ```
   Buka URL lokal yang muncul di terminal (umumnya `http://localhost:8787`).

### Langkah C: Build ZIP & Deploy ke Cloudflare Workers
1. Untuk membuat arsip `.zip` secara lokal:
   ```powershell
   npm run zip
   ```
   Perintah ini menjalankan `node build-zip.js` dan menghasilkan `smartscaff-pro-cloudflare-pwa.zip`.
2. Untuk deploy ke **Cloudflare Workers**:
   - Push ke GitHub lalu hubungkan di **Cloudflare Dashboard > Workers & Pages > Create > Import a repository** (otomatis membaca `wrangler.jsonc`), **ATAU** jalankan `npm run deploy` (`wrangler deploy`).
   - Di **Settings > Variables and Secrets**, tambahkan `GAS_PRIMARY_URL`, `GAS_NODES`, `SUPPORT_WHATSAPP`, dan (jika mengaktifkan AI) `GROQ_API_KEY` sebagai Secret.
3. **Instalasi PWA di Smartphone:**
   - Buka URL `https://smartscaff-pro.<subdomain>.workers.dev` di **Chrome Android** (*Install app*) atau **Safari iOS** (*Share > Add to Home Screen*).
