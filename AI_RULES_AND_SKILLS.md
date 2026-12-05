# AI Development Rules, API Contracts & Skills — SmartScaff Pro

Dokumen ini adalah **pedoman wajib bagi AI Assistant** saat membaca, memodifikasi, atau menambahkan fitur baru (termasuk fitur **AI Assistant**) di proyek **SmartScaff Pro** (`smartscaff-pro-cloudflare-pwa`).

> **Dokumen Pendamping:**
> - Arsitektur & Deploy: [`antigravity_master_guide_unified_documentation.md`](./antigravity_master_guide_unified_documentation.md)
> - Standar Backend GAS: [`google_apps_script_ponytail_skill.md`](./google_apps_script_ponytail_skill.md)
> - Batas Kuota Akun Consumer (`@gmail.com`): [`Google_Apps_Script_Consumer_Quotas_and_Limits_Reference-v2.md`](./Google_Apps_Script_Consumer_Quotas_and_Limits_Reference-v2.md)

---

## 1. Aturan Keras (`HARD RULES`)

1. **Zero Secret & Zero Backend URL Exposure (Wajib Patuh):**
   - **DILARANG** menaruh URL `https://script.google.com/macros/s/.../exec`, `GROQ_API_KEY`, atau API key AI lainnya di folder `public/` (`public/index.html`, `public/sw.js`, `public/manifest.webmanifest`).
   - **DILARANG** meng-commit `SPREADSHEET_ID`, `DRIVE_FOLDER_ID`, atau `GAS_PRIMARY_URL` asli ke repository GitHub maupun file `.md`/`.js`. Gunakan placeholder (`YOUR_PRIMARY_SPREADSHEET_ID`, `YOUR_DRIVE_FOLDER_ID`) di `gas/Code.gs`, dan simpan nilai asli di:
     - **Lokal:** file `.dev.vars` (mengacu pada `.env.example`, di-gitignore) untuk `wrangler dev`.
     - **Produksi:** **Cloudflare Dashboard > Workers & Pages > Settings > Variables and Secrets** (`GAS_PRIMARY_URL`, `GAS_NODES`, `GROQ_API_KEY`, `SUPPORT_WHATSAPP`).
   - Semua panggilan API dari frontend wajib melalui endpoint relatif **`CONFIG.SCRIPT_URL = '/api/gateway'`**.

2. **Jangan Merusak Caching, Offline Outbox & Optimistic UI (`public/index.html` & `src/index.js`):**
   - **Backend (`gas/Code.gs`):** Semua operasi mutasi di `doPost` (`submitRfi`, `submitAudit`, `submitHandover`, `reportHazard`) **wajib** memanggil `invalidateFeedCache_()` setelah `SpreadsheetApp.flush()`.
   - **Chunked `CacheService` (`<= 90.000` karakter/key):** Pertahankan `FEED_CACHE_CHUNK_SIZE = 90000`, `FEED_CACHE_TTL_SEC = 600`, serta `FEED_VERSION_CACHE` agar `GET /api/gateway?action=getFeed` tidak membebani kuota `PropertiesService` (50.000/hari).
   - **Frontend Offline-First (`public/index.html`):** Pertahankan `saveFeedToCache()`, `loadFeedFromCache()`, `enqueueOfflineAction()` (`offlineQueue`), dan `pendingLocalMutations` agar aplikasi lapangan tetap tangguh saat sinyal proyek lemah/offline.
   - **Edge Gateway Failover (`src/index.js`):** Pertahankan `QUOTA_ERROR_PATTERNS` dan `isGoogleQuotaError()` pada `GET` (failover antar `GAS_NODES` + `caches.default`) dan `POST` (mengembalikan HTTP `429` dengan `quotaExceeded: true` saat limit Google tercapai).
   - **Service Worker (`public/sw.js`):** Setiap perubahan aset shell (`index.html`, `manifest.webmanifest`, `icon.svg`) **wajib** menaikkan versi `APP_SHELL_CACHE` (mis. `smartscaff-shell-v1` -> `smartscaff-shell-v2`) agar client PWA mendapat update bersih. Route `/api/` wajib tetap **Network-Only** (tidak di-cache oleh Service Worker).

3. **Consumer GAS Guardrails (`@gmail.com` + Google One 5 TB):**
   - Langganan Google One / Gemini Pro (5 TB) **hanya** menambah kapasitas Google Drive, **bukan** kuota Apps Script (tetap 30 eksekusi paralel, 50.000 `PropertiesService`/hari, 20.000 `UrlFetchApp`/hari, 100 email/hari, 100 KB/key `CacheService`).
   - **Upload Drive di Luar `LockService`:** `preUploadMediaIfNeeded_()` dan `uploadBase64ToDrive_()` wajib dieksekusi **sebelum** `LockService.getScriptLock()`.
   - **Login Bebas Lock:** `handleLogin_()` wajib dieksekusi **tanpa** `ScriptLock`.
   - **Kompresi Media Client-Side:** Tetap kompres foto di sisi klien sebelum dikirim sebagai Base64 agar `doPost` selesai cepat (< 4 detik) dan tidak memicu limit 30 eksekusi paralel.

4. **Aturan Bisnis Scaffolding, RBAC, Short QR & Label Bersih (`gas/Code.gs` & `public/index.html`):**
   - **4 Peran Resmi (`role` di tab `user`):** `SUPERVISOR`, `INSPECTOR`, `USER`, `AUTHORITY`. Jangan tambahkan kartu login *dummy* di layar Login.
   - **Aturan Keselamatan Server-Side (Tidak Boleh Diloncati):**
     - `WIND_LIMIT_KMH = 38.0`: Jika kecepatan angin $\ge 38\text{ km/jam}$, server wajib memaksa `AuditVerdict` menjadi `YELLOW_TAG` (atau `RED_TAG` jika ada cacat kritis).
     - `SEVEN_DAYS_MS`: Masa berlaku `GREEN_TAG` otomatis $7 \times 24\text{ jam}$, dipantau juga oleh `runHourlyExpiryCheck()` via trigger per jam.
     - **Force Red Tag (`reportHazard`):** `USER` dan `AUTHORITY` berhak mengunci perancah seketika menjadi `RED_TAG`.
   - **Short Unique QR / NFC UID (`SC-XXXXX`):** `QrCodeUID` wajib berformat pendek 8 karakter (`SC-` + 5 karakter dari `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` tanpa `0/O/1/I/L`), di-generate otomatis & dicek keunikannya di `generateShortQrUid()` (frontend) dan `generateShortQrUid_()` (`gas/Code.gs`), serta dikirim pada `submitRfi` dan `submitAudit` (`qrCodeUid`).
   - **Zero-Underscore UI Labels:** Seluruh status/verdict/kode (`GREEN_TAG`, `PASSED_GREEN`, `MEDIUM_DUTY`, dll.) yang tampil di UI wajib melewati `formatCodeLabel()` atau `formatNoteText()` agar bebas underscore (`_`).
   - **Defensive Default Fallbacks:** Setiap pemetaan warna, badge, status tag, atau dropdown dinamis dari `Master_Settings` wajib memiliki fallback default agar perubahan data di Google Sheets tidak pernah menyebabkan crash UI.

5. **UI/UX Mobile-First, Navigasi Android Back, Bilingual & PWA (`public/index.html`):**
   - **Login Clean & Bilingual (`ID` Default / `EN`):**
     - Tombol **Install App** di pojok kiri atas dan tombol ikon **WhatsApp Support** di pojok kanan atas (**hanya** di halaman Login, tidak di header dalam aplikasi), pemilih bahasa berbendera SVG (`scaff_lang` di `localStorage`, default `'id'`), serta copyright `&copy; 2025 HSSE.Tech`.
     - Seluruh teks UI (Login, Header, Scope, Feed, Detail, Timeline, Modal, Checkpoints, Toast) wajib memakai kamus `I18N` (`t(key)`, `applyTranslations()`).
     - `#loginForm` wajib memakai `action="javascript:void(0)"` dan `#botTrapField` tanpa atribut `name` agar tidak pernah memicu reload `/?website=`.
   - **Hierarki Z-Index & Safe-Area (Jangan Diubah Sembarangan):**
     - `.bottom-nav-bar` (`z-40`, auto-hide saat `#quickSearchInput` fokus), `rfiModal`/`inspectionModal`/`advancedFilterModal` (`z-50`), `qrScannerModal`/`historyModal` (`z-[65]`), `scafftagModal` (`z-[75]` — **wajib** di atas `historyModal` agar tombol `Tag Card & QR` dari Detail tidak tertumpuk di belakang), `hazardModal`/`handoverModal` (`z-[80]`), `iosInstallModal` (`z-[85]`), `lightboxModal` (`z-[90]`), `#toastContainer` (`z-[95]`).
     - Footer aksi wajib memakai `.safe-bottom-pad` (`env(safe-area-inset-bottom)`), dan `<meta name="apple-mobile-web-app-status-bar-style" content="default" />` wajib bernilai `"default"`.
   - **Smart Android Back (`popstate`), Scroll Restoration & 1-Handed UX:**
     - Pertahankan `MODAL_STACK_IDS`, `openModalEl()`, `closeModal()`, `scopeHistory`, dan `scopeScrollTop` agar tombol Back Android menutup modal teratas / dropdown / kembali ke tab sebelumnya tanpa keluar dari PWA, serta memulihkan posisi scroll per tab.
     - Pertahankan tombol **Kembali / Back** di footer bawah tiap modal, drag handle pada bottom sheet, dan indikator tab aktif di Bottom Nav (`updateBottomNavActive()`).
   - **Foto RFI, Detail 2-Tab & Lightbox Pinch-Zoom:**
     - `handleRfiPhoto()` wajib mengompresi foto via Canvas (`max 1200px`, JPEG `0.78`), menampilkan thumbnail preview, dan memunculkan tombol `X` (`removeRfiPhoto()`).
     - `uploadBase64ToDrive_()` di `gas/Code.gs` memisahkan `try/catch` untuk `setSharing()` dan fallback ke root Drive bila folder gagal diakses, serta `handleGetFeed_()` menyertakan array `Rfis` untuk galeri 3 foto & timeline lengkap di `openDetailModal()`.
     - Semua `<img>` URL Google Drive wajib memakai `referrerpolicy="no-referrer"` dan membuka `#lightboxModal` (pinch-to-zoom, pan, double-tap, tombol `-/Reset/+`, dan tombol `X`).
   - **Skalabilitas Ribuan Data (`FEED_PAGE_SIZE = 25` & `ETag`):**
     - `renderFeed()` wajib merender bertahap (`visibleFeedLimit`, `FEED_PAGE_SIZE = 25`) + `IntersectionObserver` infinite scroll, dan `backgroundSyncFeed()` mengirim `etag` (`lastFeedEtag`) agar `gas/Code.gs` membalas `{"status":"not_modified"}` dari `CacheService` saat data belum berubah.
   - **DOM Guard (`MutationObserver` di `<head>`):** Wajib mengecualikan `node.tagName !== 'SCRIPT' && node.tagName !== 'STYLE'` agar tag `<script>` utama aplikasi tidak ikut terhapus saat parsing HTML.
   - **Single-File Frontend:** `public/index.html` dirancang tanpa *build step* (Tailwind CDN + Vanilla JS). Jangan menambahkan `import`/`export` ES module yang membutuhkan bundler.

---

## 2. Kontrak API (`/api/gateway`)

Semua komunikasi frontend-backend melewati Cloudflare Worker (`src/index.js`) pada path `/api/gateway`.

| Method | Action | Handler | Deskripsi & Aturan |
| :--- | :--- | :--- | :--- |
| `GET` | `getFeed` | `src/index.js` -> `GAS_NODES` | Mengambil `masterSettings` & `scaffolds` (mendukung `?force=1` untuk bypass edge cache & GAS cache). |
| `POST` | `login` | `src/index.js` -> `GAS_PRIMARY_URL` | Validasi `accessCode` & `deviceId` terhadap sheet `user` tanpa `ScriptLock`. |
| `POST` | `submitRfi` | `src/index.js` -> `GAS_PRIMARY_URL` | Pengajuan RFI baru / Re-Inspeksi + upload 3 foto ke Drive di luar lock + `invalidateFeedCache_()`. |
| `POST` | `submitAudit` | `src/index.js` -> `GAS_PRIMARY_URL` | Audit fisik 6 titik + validasi `WIND_LIMIT_KMH` + tanda tangan + timer 7 hari + `invalidateFeedCache_()`. |
| `POST` | `submitHandover` | `src/index.js` -> `GAS_PRIMARY_URL` | Tanda tangan serah terima 2 arah (`USER` & `AUTHORITY`) untuk aktivasi `PTW LIVE` + `invalidateFeedCache_()`. |
| `POST` | `reportHazard` | `src/index.js` -> `GAS_PRIMARY_URL` | Mengunci perancah seketika menjadi `RED_TAG` (*Force Red Tag*) + `invalidateFeedCache_()`. |
| `POST` | `aiAssist` *(Planned / Edge AI)* | `src/index.js` -> **Groq API** | **Ditangani langsung di Cloudflare Worker (`env.GROQ_API_KEY`) tanpa menyentuh GAS!** |

---

## 3. Blueprint & Skills Pengembangan Fitur Baru (Termasuk AI)

### Skill 1: Menambah Kemampuan AI di Cloudflare Worker (`aiAssist` via Groq)
Pola ini diadopsi dari arsitektur production yang sudah terbukti cepat dan hemat kuota GAS:
1. **Eksekusi di Edge (`src/index.js`), Bukan di GAS:**
   - Tangani `action === 'aiAssist'` (atau action AI spesifik lain) langsung di `handleApiGateway()` sebelum meneruskan request ke GAS. Ini menjaga **0 pemakaian kuota `UrlFetchApp` dan 0 slot konkurensi GAS**.
2. **Manajemen Secret AI:**
   - Baca `env.GROQ_API_KEY` di Cloudflare Worker (`src/index.js`).
   - Untuk lokal, tambahkan `GROQ_API_KEY=...` di `.dev.vars` (dan dokumentasikan placeholder-nya di `.env.example`).
   - Untuk produksi, set via `npx wrangler secret put GROQ_API_KEY` atau Cloudflare Dashboard.
3. **Structured JSON Output & Domain Scaffolding:**
   - Gunakan `response_format: { type: 'json_object' }` pada panggilan API Groq (mis. model aktif seperti `openai/gpt-oss-120b` atau `llama-3.3-70b-versatile` yang tersedia di akun Groq).
   - Konteks prompt wajib mengacu pada standar **BS EN 12811**, **OSHA 1926 Subpart L**, **ISO 45001**, batas angin `38 km/jam`, dan SWL dari `Master_Settings`.
   - Contoh payload `POST /api/gateway` (`action: 'aiAssist'`):
     ```json
     {
       "action": "aiAssist",
       "data": {
         "mode": "rfi_or_defect_analysis",
         "description": "string (>= 5 chars)",
         "areaZone": "string",
         "scaffType": "string",
         "dutyRating": "string",
         "windSpeedKmh": 25
       }
     }
     ```
   - Contoh response terstruktur:
     ```json
     {
       "status": "success",
       "result": {
         "refinedNote": "...",
         "suggestedVerdict": "GREEN_TAG | YELLOW_TAG | RED_TAG",
         "complianceRef": "BS EN 12811 / OSHA 1926 Subpart L",
         "hazardSummary": "...",
         "recommendedAction": "..."
       }
     }
     ```
4. **Fallback Aman di Frontend (`public/index.html`):**
   - Jika `aiAssist` gagal atau user sedang offline di lapangan, UI **tidak boleh memblokir** submit RFI/Audit manual.

### Skill 2: Menambah Kolom / Field Baru pada Scaffolding (`TabScaffMaster` / `TabRfiRequest` / `TabInspectionAudit`)
1. Tambahkan nama kolom baru di `SCHEMA` pada `gas/Code.gs` dan pastikan `setupDatabaseStructure()` / handler terkait (`handleSubmitRfi_`, `handleSubmitAudit_`, `handleSubmitHandover_`) membaca & menulisnya dalam batch.
2. Tambahkan elemen input di modal terkait pada `public/index.html` beserta validasinya.
3. Pastikan `gas/Code.gs` memanggil `invalidateFeedCache_()` setelah mutasi berhasil.
4. Pastikan setiap field baru di UI memiliki fallback default jika data lama di Google Sheets belum memiliki kolom tersebut.

### Skill 3: Menambah Node Load Balancer GAS (Read-Replica)
1. Buat project GAS baru di akun Google cadangan (`@gmail.com`) dengan kode `gas/Code.gs` yang sama (atau arahkan ke Sheet `IMPORTRANGE` jika traffic baca sangat tinggi).
2. Deploy sebagai Web App (`Execute as: Me`, `Who has access: Anyone`).
3. Tambahkan URL Web App baru ke variabel `GAS_NODES` di Cloudflare Dashboard / `.dev.vars` (pisahkan dengan koma). `src/index.js` akan otomatis melakukan *random load balancing* dan *failover* saat kuota node penuh.

---

## 4. Checklist Verifikasi Wajib Sebelum Selesai

Setiap kali mengubah kode di proyek ini, jalankan verifikasi sintaks & keamanan berikut di PowerShell:

```powershell
node -e "const fs = require('fs'); const html = fs.readFileSync('public/index.html', 'utf8'); if (html.includes('script.google.com')) throw new Error('GAS URL exposed in public/index.html!'); if (html.includes('GROQ_API_KEY') || html.includes('gsk_')) throw new Error('AI API Key exposed in public/index.html!'); const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]); scripts.forEach((s, i) => { if (s.trim()) { new Function(s); console.log('public/index.html script', i, 'OK'); } }); ['public/sw.js', 'gas/Code.gs', 'build-zip.js'].forEach(f => { new Function(fs.readFileSync(f, 'utf8')); console.log(f, 'OK'); }); console.log('Note: src/index.js uses ES module syntax (verify via wrangler dev)');"
```

Untuk pengujian interaktif lokal (Cloudflare Workers + Static Assets):
1. Pastikan `npm install` sudah dijalankan.
2. Jalankan `npm run dev` (menjalankan `wrangler dev`).
3. Buka URL lokal yang ditampilkan Wrangler (biasanya `http://localhost:8787`).
4. Uji alur: Login personel (`user` sheet), pengajuan RFI (`SUPERVISOR`), Audit 6 Titik + Wind Speed (`INSPECTOR`), Handover PTW (`USER` & `AUTHORITY`), Force Red Tag, mode Offline/Outbox, dan fitur AI (jika sudah diaktifkan).
