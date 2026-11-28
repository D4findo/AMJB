# PANDUAN INSTALASI — AMJB (Backend GAS + Frontend GitHub Pages)

Arsitektur baru: **Google Apps Script = API JSON**, **GitHub Pages = tampilan (HTML/CSS/JS)**.
Data tetap di Google Sheets Anda. Urutan wajib: **A (backend) dulu, lalu B (frontend)**.

---
## A. BACKEND (Google Apps Script)

> Data lama aman: jika Anda memakai proyek Apps Script AMJB yang sudah ada, cukup **ganti isi Kode.gs**, lalu hapus file Index, Stylesheet, JavaScript (tidak dipakai lagi). Jangan jalankan setup ulang.

**Proyek baru:**
1. Buka https://script.google.com → **Proyek baru**.
2. Ganti nama `Code.gs` → `Kode`, hapus isinya, paste seluruh **Kode.gs**. Simpan.
3. Pilih fungsi **setupAppEnvironment** → ▶ Run (HANYA SEKALI). Izinkan akses Drive & Sheets.
4. Buka **Log eksekusi**: catat **PIN awal** tiap pengguna (hanya tampil sekali). Ganti setelah login.
5. **Deploy → Deployment baru → Aplikasi web**
   - Jalankan sebagai: **Saya (Me)**
   - Siapa yang punya akses: **Siapa saja (Anyone)**
   - Klik Deploy → **salin URL berakhiran `/exec`**.
6. Tes: buka URL `/exec?aksi=boot` di browser. Harus muncul JSON `{"success":true,...}`.

**Setiap kali Kode.gs diubah:** Deploy → **Kelola deployment** → ✏️ → Versi: **Versi baru** → Deploy (URL tetap sama).

---
## B. FRONTEND (GitHub Pages)

Isi folder frontend (hasil ekstrak ZIP):
```
index.html
css/style.css
js/config.js
js/app.js
README.md
PANDUAN-INSTALASI.md
```
**Folder ZIP inilah folder yang di-`git init`** (bukan folder di atasnya).

### B1. Isi alamat server (WAJIB sebelum push)
Buka `js/config.js` dengan Notepad, ganti:
```js
GAS_URL: 'https://script.google.com/macros/s/GANTI_DENGAN_ID_DEPLOYMENT/exec'
```
dengan URL `/exec` dari langkah A5. Simpan.

### B2. Install Git
Windows: https://git-scm.com/download/win (Next terus). Lalu buka PowerShell, cek: `git --version`

### B3. Identitas Git (sekali saja)
```
git config --global user.name "Nama Anda"
git config --global user.email "email@akun-github.com"
```

### B4. Buat repository
github.com → **+** → **New repository** → nama mis. `amjb` → **Public** → **jangan** centang README/.gitignore/license → Create.

### B5. Masuk ke folder yang benar
Buka folder hasil ekstrak ZIP di File Explorer → klik address bar → ketik `powershell` → Enter. Lalu cek:
```
dir
```
`index.html`, `css`, `js` **harus terlihat**. Jika yang terlihat folder lain, Anda salah level — masuk satu folder lagi.

### B6. Push pertama (satu per satu)
```
git init
git add .
git commit -m "Upload pertama"
git branch -M main
git remote add origin https://github.com/USERNAME/amjb.git
git push -u origin main
```
Login: **Username** = username GitHub; **Password** = **Personal Access Token** (bukan password akun).
Layar kosong saat paste token itu normal.

**Buat token:** https://github.com/settings/tokens → Generate new token (classic) → centang **repo** → Generate → salin `ghp_...` (hanya tampil sekali).

### B7. Aktifkan Pages
Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch **main** / **(root)** → Save. Centang **Enforce HTTPS**.
Tunggu 1–2 menit → situs: `https://USERNAME.github.io/amjb/`

### B8. Update di kemudian hari
```
git add .
git commit -m "Update"
git push
```
Jika tampilan lama: **Ctrl+Shift+R**.

---
## C. UJI
1. Buka situs → daftar pengguna muncul di layar login.
2. Login dengan PIN → dashboard tampil.
3. Catat 1 transaksi → cek tab Google Sheets.
4. F12 → Network: tidak ada error CORS.

## D. MASALAH UMUM
| Gejala | Solusi |
|---|---|
| "Alamat server belum diisi" | Edit `js/config.js`, push ulang |
| Daftar pengguna tidak muncul | Deploy harus *Execute as Me* + *Anyone*; tes `/exec?aksi=boot` |
| Login "Tidak dapat terhubung" | Pakai URL `/exec` (bukan `/dev`), deploy versi baru setelah ubah Kode.gs |
| 404 di GitHub Pages | `index.html` harus di root repo (lihat B5) |
| Tanpa gaya/CSS | Folder `css/` dan `js/` harus utuh; jangan upload lewat web GitHub |
| Perubahan backend tak terasa | Deploy → Kelola deployment → Versi baru |

## E. KEAMANAN
- Hanya URL `/exec` yang ada di frontend; rahasia (kunci sesi, hash PIN) ada di Script Properties.
- Repo publik tidak berisi data bisnis: data tetap di Google Sheets Anda.
- Akses aplikasi dijaga PIN + token sesi + batas percobaan (lockout).
