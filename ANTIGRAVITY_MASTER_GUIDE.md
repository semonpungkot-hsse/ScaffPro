# SmartScaff Pro — Quick Start & Indeks Dokumentasi

Gunakan file ini sebagai titik masuk cepat. Untuk aturan pengembangan AI, kontrak API, dan panduan lengkap, rujuk dokumen berikut:

1. **[`AI_RULES_AND_SKILLS.md`](./AI_RULES_AND_SKILLS.md)** — **Wajib dibaca AI Assistant** sebelum mengubah kode: aturan keras (*Zero Secret Exposure*, *Consumer GAS Guardrails*, *PWA Safe-Area*), kontrak `/api/gateway`, blueprint **Edge AI (`aiAssist` via Groq)**, dan command verifikasi.
2. **[`antigravity_master_guide_unified_documentation.md`](./antigravity_master_guide_unified_documentation.md)** — **Single Source of Truth** arsitektur `smartscaff-pro-cloudflare-pwa`, matriks 4 peran RBAC, siklus hidup perancah, preview lokal (`npm run dev`), dan deploy produksi.
3. **[`google_apps_script_ponytail_skill.md`](./google_apps_script_ponytail_skill.md)** — Standar engineering backend Google Apps Script (*Batch I/O*, `Chunked CacheService`, `LockService`, `appsscript.json`).
4. **[`Google_Apps_Script_Consumer_Quotas_and_Limits_Reference-v2.md`](./Google_Apps_Script_Consumer_Quotas_and_Limits_Reference-v2.md)** — Referensi kuota resmi akun Consumer (`@gmail.com` + Google One 5 TB).

---

## Ringkasan Cepat Preview & Deploy

- **Preview Lokal:**
  1. `npm install`
  2. Salin `.env.example` menjadi `.dev.vars` lalu isi `GAS_PRIMARY_URL` & `GAS_NODES` (jangan di-commit).
  3. `npm run dev` (buka `http://localhost:8787`).
- **Deploy Cloudflare Workers:**
  - Jalankan `npm run deploy` (atau hubungkan repo GitHub di Cloudflare Dashboard yang otomatis membaca `wrangler.jsonc`), lalu isi `GAS_PRIMARY_URL`, `GAS_NODES`, dan `GROQ_API_KEY` (untuk AI) di **Settings > Variables and Secrets**.
- **Paket Arsip:**
  - `npm run zip` (menjalankan `node build-zip.js`).
