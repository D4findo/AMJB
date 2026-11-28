/* AMJB — aplikasi (frontend statis). Backend: Google Apps Script REST API. */
/* =====================================================================
   AMJB — Klien SPA (JavaScript.html)
   Prinsip Instant UX:
   • Navigasi = tampil/sembunyi section (0 ms), tanpa google.script.run (kini fetch ke GAS REST API)
   • Data lokal (localStorage) dirender dulu, server disinkronkan di latar belakang
   • Simpan = Optimistic UI + antrean idempoten (aman offline & retry)
   ===================================================================== */
(function () {
'use strict';

/* ------------------------------ Util ------------------------------ */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, cls) => '<i data-lucide="' + n + '"' + (cls ? ' class="' + cls + '"' : '') + '></i>';
const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const rp = n => { n = Math.round(Number(n) || 0); return (n < 0 ? '-' : '') + 'Rp ' + nf0.format(Math.abs(n)); };
const num = (n, d) => (d === 1 ? nf1 : d === 2 ? nf2 : nf0).format(Number(n) || 0);
const rpS = n => {
  n = Number(n) || 0; const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e9) return s + nf2.format(a / 1e9) + ' M';
  if (a >= 1e6) return s + nf1.format(a / 1e6) + ' jt';
  if (a >= 1e3) return s + nf0.format(a / 1e3) + ' rb';
  return s + nf0.format(a);
};
const pct = (a, b) => (b ? (a / b) * 100 : 0);
const r2 = x => Math.round(x * 100) / 100;
const parseNum = s => { const n = Number(String(s == null ? '' : s).replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const fmtInput = (n, dec) => { if (n === '' || n == null || isNaN(n)) return ''; return (dec ? nf2 : nf0).format(Number(n)); };
const MON = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const pad2 = n => ('0' + n).slice(-2);
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const todayStr = () => ymd(new Date());
const nowHM = () => { const d = new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const thisYM = () => todayStr().slice(0, 7);
const fmtTgl = d => d ? (+d.slice(8, 10)) + ' ' + MON3[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : '—';
const fmtYM = ym => MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
const addMonth = (ym, k) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); };
const ymRange = ym => [ym + '-01', ym + '-31'];
const newId = p => p + '-' + (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).slice(-10);
const debounce = (fn, ms) => { let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(() => fn.apply(c, a), ms); }; };
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } };
const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const uniq = a => Array.from(new Set(a));
const first = s => String(s || '').split(' ')[0];
const initials = s => String(s || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const cmpTxn = (a, b) => (b.Tanggal + (b.Waktu || '')).localeCompare(a.Tanggal + (a.Waktu || '')) || String(b.DibuatPada).localeCompare(String(a.DibuatPada));

function refreshIcons() { try { if (window.lucide) window.lucide.createIcons(); } catch (e) { /* ikon opsional */ } }

/* ------------------------------ State ------------------------------ */
const EMPTY_DB = () => ({ sawit: [], kayu: [], biaya: [], pribadi: [], mitra: [], bayar: [], harga: [], modal: [], hargakayu: [] });
const S = {
  token: null, me: null, users: [], set: {}, vers: {}, db: EMPTY_DB(), queue: [], busy: false, online: navigator.onLine,
  lastSync: 0, charts: {}, rendered: {}, dirty: {}, fotoCache: {},
  ui: {
    page: 'dashboard', ym: thisYM(), all: false,
    f: {
      sawit: { tab: 'all', tipe: '', mitra: '', status: '', q: '', p: 1 },
      kayu: { tab: 'all', tipe: '', mitra: '', status: '', q: '', p: 1 },
      biaya: { tab: 'all', q: '', p: 1 },
      pribadi: { jenis: '', pemilik: '', q: '', p: 1 },
      mitra: { tab: 'all', q: '' },
      dash: { tab: 'all' },
      lap: { preset: 'bulan', from: '', to: '', usaha: 'all', tab: 'ringkasan', q: '', tipe: '', status: '', mitra: '', p: 1 },
      atur: { tab: 'akun' }
    }
  }
};
const LAYER = [];
let pullTimer = null, retryTimer = null, retryDelay = 5000;

/* ------------------------------ Pengaturan turunan ------------------------------ */
const setList = k => { try { const v = JSON.parse(S.set[k] || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const setNum = (k, d) => { const n = Number(S.set[k]); return isFinite(n) && S.set[k] !== undefined && S.set[k] !== '' ? n : d; };
const appName = () => S.set.APP_NAME || (window.BOOT && window.BOOT.app) || 'AMJB';
const userName = id => { const u = S.users.find(x => x.ID === id); return u ? u.Nama : (id || '—'); };
const mitraById = id => S.db.mitra.find(m => m.ID === id);
const mitraName = r => { const m = mitraById(r.MitraID); return m ? m.Nama : (r.MitraNama || (r.MitraID ? '—' : 'Tanpa nama')); };
const isAdmin = () => !!(S.me && S.me.peran === 'admin');
const OWNER = { sawit: 'DicatatOleh', kayu: 'DicatatOleh', biaya: 'DicatatOleh', pribadi: 'Pemilik', mitra: null, harga: null, modal: 'DicatatOleh', hargakayu: null };
const canEdit = (tabel, rec) => isAdmin() || (OWNER[tabel] ? rec[OWNER[tabel]] === (S.me && S.me.id) : (tabel === 'mitra' || tabel === 'harga' || tabel === 'hargakayu'));
const canDelete = (tabel, rec) => tabel === 'mitra' ? isAdmin() : canEdit(tabel, rec);
const statusOf = (total, dibayar) => total - dibayar <= 0 ? 'Lunas' : dibayar > 0 ? 'Sebagian' : 'Belum Lunas';

/* ------------------------------ Persistensi lokal ------------------------------ */
function cacheKey() { return 'amjb_cache_' + (S.me ? S.me.id : ''); }
const saveCacheNow = () => {
  if (!S.me) return;
  const slim = {};
  Object.keys(S.db).forEach(k => { slim[k] = S.db[k].map(r => { if (!r._q) return r; const c = Object.assign({}, r); delete c._q; return c; }); });
  lsSet(cacheKey(), { db: slim, vers: S.vers, users: S.users, set: S.set, t: S.lastSync });
};
const saveCache = debounce(saveCacheNow, 400);
const saveQueue = () => {
  const ok = lsSet('amjb_queue', S.queue);
  if (!ok) { /* kuota penuh (mis. banyak foto antre) — antrean tetap di memori */ }
};
function saveSession() { lsSet('amjb_sess', { token: S.token, me: S.me, exp: Date.now() + 23.5 * 3600e3 }); }

/* ------------------------------ Toast & konfirmasi ------------------------------ */
function toast(type, title, msg) {
  const box = $('#toasts'); if (!box) return;
  const icon = { success: 'circle-check', error: 'circle-x', info: 'info', warning: 'triangle-alert' }[type] || 'info';
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = ic(icon) + '<div><b>' + esc(title) + '</b>' + (msg ? '<span>' + esc(msg) + '</span>' : '') + '</div>';
  box.appendChild(el); refreshIcons();
  setTimeout(() => { el.style.transition = 'opacity .25s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 260); }, type === 'error' ? 5200 : 3200);
  while (box.children.length > 3) box.removeChild(box.firstChild);
}

/* ------------------------------ Layer (sheet / modal / popover) ------------------------------ */
function pushLayer(el, scrim, opt) {
  opt = opt || {};
  const layer = $('#layer');
  let sc = null;
  if (scrim) {
    sc = document.createElement('div'); sc.className = 'scrim'; layer.appendChild(sc);
    sc.addEventListener('click', () => { if (!opt.lock) popLayer(); });
  }
  layer.appendChild(el);
  const item = { el, sc, onClose: opt.onClose, lock: !!opt.lock };
  LAYER.push(item);
  requestAnimationFrame(() => { el.classList.add('in'); if (sc) sc.classList.add('in'); });
  refreshIcons();
  return item;
}
function popLayer(item) {
  item = item || LAYER[LAYER.length - 1]; if (!item) return;
  const i = LAYER.indexOf(item); if (i >= 0) LAYER.splice(i, 1);
  item.el.classList.remove('in'); if (item.sc) item.sc.classList.remove('in');
  setTimeout(() => { item.el.remove(); if (item.sc) item.sc.remove(); }, 230);
  if (item.onClose) item.onClose();
}
function closeAllLayers() { while (LAYER.length) popLayer(); closePopover(); }
function openSheet(html, opt) {
  opt = opt || {};
  const el = document.createElement('div');
  el.className = 'sheet' + (opt.wide ? ' wide' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = html;
  const item = pushLayer(el, true, opt);
  return item;
}
function openModal(html, opt) {
  opt = opt || {};
  const el = document.createElement('div');
  el.className = 'modal' + (opt.cls ? ' ' + opt.cls : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = html;
  return pushLayer(el, true, opt);
}
function confirmDlg(o) {
  return new Promise(resolve => {
    let done = false;
    const item = openModal('<h3>' + esc(o.title) + '</h3><div class="m-body"><p class="mute">' + esc(o.text || '') + '</p></div>' +
      '<div class="m-actions"><button class="btn btn-ghost" data-r="0">' + esc(o.cancel || 'Batal') + '</button>' +
      '<button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-r="1">' + esc(o.ok || 'Ya') + '</button></div>',
      { onClose: () => { if (!done) { done = true; resolve(false); } } });
    item.el.addEventListener('click', e => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      done = true; resolve(b.dataset.r === '1'); popLayer(item);
    });
    const ok = item.el.querySelector('[data-r="1"]'); if (ok) setTimeout(() => ok.focus(), 60);
  });
}
let popEl = null;
function closePopover() { if (popEl) { popEl.remove(); popEl = null; } }
function openPopover(anchor, html, opt) {
  closePopover(); opt = opt || {};
  const el = document.createElement('div'); el.className = 'popover'; el.innerHTML = html;
  document.body.appendChild(el); popEl = el;
  const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  let left = opt.align === 'left' ? r.left : r.right - w;
  left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
  let top = r.bottom + 6; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  el.style.left = left + 'px'; el.style.top = top + 'px';
  refreshIcons();
  return el;
}

/* ------------------------------ Panggilan server ------------------------------ */
const gasUrl = () => String((window.APP_CONFIG && window.APP_CONFIG.GAS_URL) || '');
const gasSiap = () => /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gasUrl()) && !/GANTI|XXXX/.test(gasUrl());
function call(aksi, data) {
  if (!gasSiap()) return Promise.resolve({ success: false, code: 'NET', message: 'Alamat server belum diisi. Edit js/config.js.' });
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 90000);
  return fetch(gasUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // WAJIB text/plain: menghindari preflight CORS
    body: JSON.stringify({ aksi, token: S.token, data: data || {} }),
    signal: ctl.signal
  }).then(r => r.json())
    .then(r => r || { success: false, message: 'Respons kosong.' })
    .catch(e => ({ success: false, code: 'NET', message: e && e.name === 'AbortError' ? 'Server tidak merespons.' : 'Tidak dapat terhubung ke server.' }))
    .finally(() => clearTimeout(t));
}

/* ------------------------------ Data lokal (optimistik) ------------------------------ */
function localUpsert(t, rec) {
  const a = S.db[t], i = a.findIndex(x => x.ID === rec.ID);
  if (i >= 0) a[i] = rec; else a.unshift(rec);
}
function localDelete(t, id) {
  S.db[t] = S.db[t].filter(x => x.ID !== id);
  if (t === 'sawit' || t === 'kayu') S.db.bayar = S.db.bayar.filter(x => x.RefID !== id);
}
function localBayar(p) {
  if (S.db.bayar.some(x => x.ID === p.id)) return;
  const t = S.db[p.refTabel].find(x => x.ID === p.refId);
  if (t) { t.Dibayar = (Number(t.Dibayar) || 0) + p.nominal; t.Sisa = t.Total - t.Dibayar; t.StatusBayar = statusOf(t.Total, t.Dibayar); t._q = 1; }
  S.db.bayar.unshift({ ID: p.id, Tanggal: p.tanggal, Ref: p.refTabel, RefID: p.refId, Nominal: p.nominal, Metode: p.metode || '', Catatan: p.catatan || '', DicatatOleh: S.me.id, _q: 1 });
}
function applyOp(q) {
  if (q.aksi === 'simpan') localUpsert(q.payload.tabel, q.local);
  else if (q.aksi === 'hapus') localDelete(q.payload.tabel, q.payload.id);
  else if (q.aksi === 'bayar') localBayar(q.payload);
}
function applyQueueToDb() { S.queue.forEach(q => { if (q.status !== 'gagal') applyOp(q); }); }

function markDirty() { for (let i = 0; i < arguments.length; i++) S.dirty[arguments[i]] = true; if (!arguments.length) ['dashboard', 'sawit', 'kayu', 'biaya', 'mitra', 'pribadi', 'laporan', 'pengaturan'].forEach(k => { S.dirty[k] = true; }); }
const PAGES_OF = { sawit: ['dashboard', 'sawit', 'mitra', 'laporan', 'pribadi'], kayu: ['dashboard', 'kayu', 'mitra', 'laporan', 'pribadi'], biaya: ['dashboard', 'biaya', 'laporan'], pribadi: ['pribadi'], mitra: ['mitra', 'sawit', 'kayu', 'dashboard'], bayar: ['mitra', 'sawit', 'kayu', 'dashboard', 'pribadi'], harga: ['sawit'], modal: ['pribadi', 'dashboard'], hargakayu: ['kayu'] };

/** Tambahkan operasi ke antrean: UI berubah SEKETIKA, server menyusul di latar belakang. */
function enqueue(aksi, payload, local) {
  const q = { qid: newId('Q'), aksi, payload, local: local || null, status: 'antri', t: Date.now(), pesan: '' };
  S.queue.push(q);
  applyOp(q);
  saveQueue(); saveCache();
  markDirty.apply(null, PAGES_OF[payload.tabel || payload.refTabel || 'bayar'] || []);
  renderSoon(); updateSyncUI();
  pump();
  return q;
}

function reconcile(q, data) {
  if (!data) return;
  if (q.aksi === 'simpan') { if (data.tabel && data.rec) localUpsert(data.tabel, data.rec); }
  else if (q.aksi === 'bayar' && data.txn && data.bayar) { localUpsert(data.refTabel, data.txn); if (!S.db.bayar.some(x => x.ID === data.bayar.ID)) S.db.bayar.unshift(data.bayar); else S.db.bayar = S.db.bayar.map(x => x.ID === data.bayar.ID ? data.bayar : x); }
  S.db.sawit.forEach(r => { if (r._q && !S.queue.some(z => z.local && z.local.ID === r.ID)) delete r._q; });
}

async function pump() {
  if (S.busy || !S.token) return;
  const q = S.queue.find(x => x.status === 'antri');
  if (!q) { updateSyncUI(); return; }
  S.busy = true; q.status = 'kirim'; updateSyncUI();
  const res = await call(q.aksi, q.payload);
  S.busy = false;
  if (res.success) {
    S.queue = S.queue.filter(x => x !== q);
    reconcile(q, res.data);
    S.online = true; retryDelay = 5000;
    saveQueue(); saveCache();
    markDirty.apply(null, PAGES_OF[q.payload.tabel || q.payload.refTabel || 'bayar'] || []);
    renderSoon(); updateSyncUI();
    return pump();
  }
  if (res.code === 'NET') {
    q.status = 'antri'; S.online = false; updateSyncUI();
    clearTimeout(retryTimer); retryTimer = setTimeout(pump, retryDelay); retryDelay = Math.min(retryDelay * 2, 60000);
    return;
  }
  if (res.code === 'AUTH') { q.status = 'antri'; saveQueue(); return forceLogout('Sesi berakhir. Masuk kembali — data antrean tetap aman.'); }
  q.status = 'gagal'; q.pesan = res.message || 'Gagal disimpan di server.';
  saveQueue(); updateSyncUI();
  toast('error', 'Gagal sinkron', q.pesan);
  return pump();
}

function applySync(d, full) {
  if (!d) return;
  Object.keys(d.tabel || {}).forEach(k => { S.db[k] = d.tabel[k]; });
  S.vers = d.vers || S.vers; S.users = d.pengguna || S.users; S.set = d.atur || S.set; S.lastSync = Date.now();
  if (full) { S.db = Object.assign(EMPTY_DB(), S.db); }
  applyQueueToDb();
  markDirty(); saveCache(); renderChrome();
}

let pulling = false;
async function pull(force, silent) {
  if (!S.token || pulling || S.busy) return;
  pulling = true;
  const res = await call('sync', { vers: force ? {} : S.vers });
  pulling = false;
  if (res.success) {
    S.online = true; applySync(res.data); renderSoon(); updateSyncUI();
    if (!silent && force) toast('success', 'Data diperbarui', 'Disinkronkan dari Google Sheets.');
  } else if (res.code === 'AUTH') forceLogout('Sesi berakhir. Silakan masuk kembali.');
  else if (res.code === 'NET') { S.online = false; updateSyncUI(); if (!silent) toast('warning', 'Tidak ada koneksi', 'Menampilkan data tersimpan di perangkat.'); }
  else if (!silent) toast('error', 'Gagal memuat', res.message);
}

function updateSyncUI() {
  const pend = S.queue.filter(q => q.status !== 'gagal').length, gagal = S.queue.filter(q => q.status === 'gagal').length;
  const btn = $('#syncBtn'), dot = $('#syncDot');
  if (!btn) return;
  const off = !S.online;
  btn.innerHTML = ic(off ? 'cloud-off' : (pend ? 'cloud-upload' : 'cloud')) + '<span class="badge-dot" id="syncDot"' + (pend || gagal || off ? '' : ' hidden') + (gagal ? ' style="background:#dc2626"' : '') + '></span>';
  btn.setAttribute('aria-label', off ? 'Offline' : pend ? pend + ' data menunggu sinkron' : 'Tersinkron');
  btn.title = off ? 'Offline — data disimpan di perangkat' : pend ? pend + ' data menunggu sinkron' : 'Semua data tersinkron';
  refreshIcons();
  const cnt = $('#navSyncCount'); if (cnt) { cnt.textContent = pend + gagal; cnt.hidden = !(pend + gagal); }
  const sh = $('#syncSheetBody'); if (sh) renderSyncBody();
}

/* ------------------------------ Login & sesi ------------------------------ */
const L = { uid: null, pin: '', show: false, busy: false };

function initLogin() {
  const b = window.BOOT || {};
  $('#loginTitle').textContent = b.app || 'AMJB';
  const users = (b.pengguna || []);
  if (!b.siap) { $('#loginSetupMsg').textContent = 'Jalankan setupAppEnvironment() dulu.'; }
  L.uid = lsGet('amjb_lastuser', null);
  if (!users.some(u => u.ID === L.uid)) L.uid = users[0] ? users[0].ID : null;
  $('#loginUsers').innerHTML = users.map(u =>
    '<button type="button" class="u-opt' + (u.ID === L.uid ? ' on' : '') + '" role="radio" aria-checked="' + (u.ID === L.uid) + '" data-uid="' + esc(u.ID) + '">' +
    '<span class="avatar">' + esc(initials(u.Nama)) + '</span><b class="ellipsis">' + esc(u.Nama) + '</b><small class="ellipsis">' + esc(u.Jabatan || u.Peran) + '</small></button>').join('');
  $('#loginHint').textContent = users.length ? 'Akses terotorisasi' : '';
  drawPin();
}
function drawPin(err) {
  const d = $('#pinDots'); let h = '';
  for (let i = 0; i < 6; i++) {
    const has = i < L.pin.length;
    h += '<div class="pin-dot' + (i === L.pin.length ? ' cur' : '') + '">' + (has ? (L.show ? esc(L.pin[i]) : '•') : '') + '</div>';
  }
  d.innerHTML = h;
  $('#loginBtn').disabled = L.pin.length !== 6 || L.busy || !L.uid;
  const e = $('#loginErr'); if (err) { e.textContent = err; e.hidden = false; d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); } else e.hidden = true;
}
function pinKey(k) {
  if (L.busy) return;
  if (k === 'C') L.pin = ''; else if (k === 'B') L.pin = L.pin.slice(0, -1); else if (/^\d$/.test(k) && L.pin.length < 6) L.pin += k;
  drawPin();
  if (L.pin.length === 6) setTimeout(doLogin, 140);
}
async function doLogin() {
  if (L.busy || L.pin.length !== 6 || !L.uid) return;
  L.busy = true; $('#loginBtn').innerHTML = 'Memeriksa…'; $('#loginBtn').disabled = true;
  const prev = S.token; S.token = null;
  const res = await call('login', { uid: L.uid, pin: L.pin });
  L.busy = false; $('#loginBtn').innerHTML = 'Masuk ke Dashboard ' + ic('arrow-right'); refreshIcons();
  if (!res.success) { S.token = prev; L.pin = ''; drawPin(res.code === 'NET' ? 'Tidak ada koneksi ke server. Periksa internet Anda.' : res.message); return; }
  lsSet('amjb_lastuser', L.uid);
  const sess = lsGet('amjb_sess', null), q0 = lsGet('amjb_queue', []);
  if (q0.length && q0.some(q => q.owner && q.owner !== res.data.me.id)) { S.queue = []; saveQueue(); }
  S.token = res.data.token; S.me = res.data.me; L.pin = '';
  S.db = EMPTY_DB(); S.vers = {};
  applySync(res.data.sync, true);
  saveSession(); saveCacheNow();
  showApp();
  toast('success', 'Selamat datang, ' + first(S.me.nama), 'Data siap digunakan.');
}
function showApp() {
  $('#login').hidden = true; $('#app').hidden = false; $('#splash').classList.add('out');
  setTimeout(() => { const s = $('#splash'); if (s) s.hidden = true; }, 300);
  buildNav(); renderChrome(); go(S.ui.page || 'dashboard', true);
  updateSyncUI(); pump();
  clearInterval(pullTimer); pullTimer = setInterval(() => { if (!document.hidden) { pull(false, true); } }, 60000);
}
function showLogin(msg) {
  $('#app').hidden = true; $('#login').hidden = false; $('#splash').classList.add('out'); setTimeout(() => { const s = $('#splash'); if (s) s.hidden = true; }, 300);
  L.pin = ''; initLogin(); if (msg) drawPin(msg);
}
function forceLogout(msg) {
  S.token = null; lsDel('amjb_sess'); clearInterval(pullTimer); closeAllLayers();
  showLogin(msg);
}
async function logout() {
  if (S.queue.length) {
    const ok = await confirmDlg({ title: 'Masih ada data belum tersinkron', text: S.queue.length + ' catatan masih menunggu dikirim ke server. Jika keluar sekarang, catatan ini akan hilang.', ok: 'Tetap keluar', danger: true, cancel: 'Kembali' });
    if (!ok) return;
  }
  call('keluar', {});
  const id = S.me && S.me.id;
  S.token = null; S.me = null; S.queue = []; S.db = EMPTY_DB(); saveQueue();
  lsDel('amjb_sess'); if (id) lsDel('amjb_cache_' + id);
  clearInterval(pullTimer); closeAllLayers(); S.rendered = {};
  showLogin();
}

/* ------------------------------ Agregasi (murni) ------------------------------ */
const inRange = (t, a, b) => t >= a && t <= b;
function periodRange() { return S.ui.all ? ['0000-01-01', '9999-12-31'] : ymRange(S.ui.ym); }
function periodLabel() { return S.ui.all ? 'Semua waktu' : fmtYM(S.ui.ym); }
const inPeriod = t => { const r = periodRange(); return inRange(t, r[0], r[1]); };

function aggregate(from, to, usaha) {
  const A = { pen: { Sawit: 0, Kayu: 0 }, bel: { Sawit: 0, Kayu: 0 }, bia: { Sawit: 0, Kayu: 0, Umum: 0 }, kg: { jual: 0, beli: 0 }, m3: { jual: 0, beli: 0 }, n: 0, nJual: 0, nBeli: 0, kat: {}, katU: {}, sawitLines: {}, kayuLines: {} };
  const useS = usaha === 'all' || usaha === 'Sawit', useK = usaha === 'all' || usaha === 'Kayu';
  if (useS) S.db.sawit.forEach(r => {
    if (!inRange(r.Tanggal, from, to)) return;
    A.n++; const key = (r.Tipe === 'Jual' ? 'J' : 'B') + r.Komoditas;
    const L2 = A.sawitLines[key] || (A.sawitLines[key] = { tipe: r.Tipe, kom: r.Komoditas, kg: 0, total: 0 });
    L2.kg += Number(r.Netto) || 0; L2.total += Number(r.Total) || 0;
    if (r.Tipe === 'Jual') { A.pen.Sawit += r.Total; A.kg.jual += r.Netto; A.nJual++; } else { A.bel.Sawit += r.Total; A.kg.beli += r.Netto; A.nBeli++; }
  });
  if (useK) S.db.kayu.forEach(r => {
    if (!inRange(r.Tanggal, from, to)) return;
    A.n++; const key = (r.Tipe === 'Jual' ? 'J' : 'B') + r.JenisKayu + '|' + r.Satuan;
    const L2 = A.kayuLines[key] || (A.kayuLines[key] = { tipe: r.Tipe, jenis: r.JenisKayu, satuan: r.Satuan, vol: 0, total: 0 });
    L2.vol += Number(r.Volume) || 0; L2.total += Number(r.Total) || 0;
    if (r.Tipe === 'Jual') { A.pen.Kayu += r.Total; if (r.Satuan === 'm3') A.m3.jual += r.Volume; A.nJual++; } else { A.bel.Kayu += r.Total; if (r.Satuan === 'm3') A.m3.beli += r.Volume; A.nBeli++; }
  });
  S.db.biaya.forEach(r => {
    if (!inRange(r.Tanggal, from, to)) return;
    if (usaha !== 'all' && r.Usaha !== usaha) return;
    A.bia[r.Usaha] = (A.bia[r.Usaha] || 0) + r.Nominal;
    A.kat[r.Kategori] = (A.kat[r.Kategori] || 0) + r.Nominal;
    (A.katU[r.Kategori] || (A.katU[r.Kategori] = {}))[r.Usaha] = 1;
  });
  A.penT = A.pen.Sawit + A.pen.Kayu; A.belT = A.bel.Sawit + A.bel.Kayu; A.biaT = A.bia.Sawit + A.bia.Kayu + A.bia.Umum;
  A.kotor = A.penT - A.belT; A.laba = A.kotor - A.biaT;
  A.labaS = A.pen.Sawit - A.bel.Sawit - A.bia.Sawit; A.labaK = A.pen.Kayu - A.bel.Kayu - A.bia.Kayu;
  return A;
}
function monthlyLaba(n) {
  const base = S.ui.all ? thisYM() : S.ui.ym, out = [];
  for (let i = n - 1; i >= 0; i--) { const ym = addMonth(base, -i), r = ymRange(ym), a = aggregate(r[0], r[1], 'all'); out.push({ ym, laba: a.laba, pen: a.penT, bel: a.belT, bia: a.biaT }); }
  return out;
}
function allTxns() {
  const a = [];
  S.db.sawit.forEach(r => a.push(Object.assign({ _t: 'sawit' }, r)));
  S.db.kayu.forEach(r => a.push(Object.assign({ _t: 'kayu' }, r)));
  return a.sort(cmpTxn);
}
function utangPiutang() {
  let utang = 0, piutang = 0, nU = 0, nP = 0;
  ['sawit', 'kayu'].forEach(t => S.db[t].forEach(r => { if (r.Sisa > 0) { if (r.Tipe === 'Jual') { piutang += r.Sisa; nP++; } else { utang += r.Sisa; nU++; } } }));
  return { utang, piutang, nU, nP };
}
function mitraSaldo(id) {
  let utang = 0, piutang = 0, n = 0;
  ['sawit', 'kayu'].forEach(t => S.db[t].forEach(r => { if (r.MitraID === id) { n++; if (r.Sisa > 0) { if (r.Tipe === 'Jual') piutang += r.Sisa; else utang += r.Sisa; } } }));
  return { utang, piutang, n };
}
function lastPrice(kom, tipe) {
  const r = S.db.sawit.filter(x => x.Komoditas === kom && (!tipe || x.Tipe === tipe)).sort(cmpTxn)[0];
  return r ? r.HargaKg : 0;
}
const hargaOn = (kom, tgl) => (S.db.harga || []).find(x => x.Komoditas === kom && x.Tanggal === tgl);
const hargaBefore = (kom, tgl) => (S.db.harga || []).filter(x => x.Komoditas === kom && x.Tanggal <= tgl).sort((a, b) => b.Tanggal.localeCompare(a.Tanggal))[0];
/** Harga acuan per Kg: harga PKS (tipe Jual) atau harga beli, ambil yang terbaru pada/sebelum tanggal; cadangan: harga transaksi terakhir. */
function hargaAcuan(kom, tipe, tgl) {
  const r = hargaBefore(kom, tgl || todayStr());
  const v = r ? Number(tipe === 'Jual' ? r.HargaPKS : r.HargaBeli) : 0;
  return v > 0 ? v : lastPrice(kom, tipe);
}
function nextNo(tabel, kol, awalan, tgl) {
  const pre = awalan + '-' + tgl.slice(2, 4) + tgl.slice(5, 7) + '-'; let max = 0;
  S.db[tabel].forEach(r => { const n = String(r[kol] || ''); if (n.indexOf(pre) === 0) { const k = parseInt(n.slice(pre.length), 10); if (k > max) max = k; } });
  S.queue.forEach(q => { if (q.local && q.payload.tabel === tabel) { const n = String(q.local[kol] || ''); if (n.indexOf(pre) === 0) { const k = parseInt(n.slice(pre.length), 10); if (k > max) max = k; } } });
  return pre + ('000' + (max + 1)).slice(-3);
}

/** Modal usaha: total yang ditambahkan dikurangi yang ditarik (semua waktu, per usaha). */
const modalList = (usaha) => (S.db.modal || []).filter(x => x.Usaha === usaha).sort((a, b) => (b.Tanggal + (b.DibuatPada || '')).localeCompare(a.Tanggal + (a.DibuatPada || '')));
const modalTotal = (usaha) => (S.db.modal || []).filter(x => x.Usaha === usaha).reduce((t, x) => t + (x.Jenis === 'Tarik' ? -1 : 1) * (Number(x.Nominal) || 0), 0);

/* ------------------------------ Komponen UI kecil ------------------------------ */
const pillTipe = t => t === 'Jual' ? '<span class="pill pill-jual">Jual</span>' : '<span class="pill pill-beli">Beli</span>';
const pillKom = k => '<span class="pill pill-sawit"><span class="dot"></span>' + esc(k === 'Brondol' ? 'Brondol' : 'TBS') + '</span>';
const pillKayu = '<span class="pill pill-kayu"><span class="dot"></span>Kayu</span>';
const pillStatus = r => r.StatusBayar === 'Lunas' ? '<span class="pill pill-lunas">Lunas</span>' : r.StatusBayar === 'Sebagian' ? '<span class="pill pill-warn">Sebagian</span>' : '<span class="pill pill-bad">Belum Lunas</span>';
const pend = r => r && r._q ? ' <span class="mute" title="Menunggu sinkron" style="display:inline-flex">' + ic('cloud-upload') + '</span>' : '';
const trendChip = (cur, prev) => {
  if (!prev) return '';
  const d = ((cur - prev) / Math.abs(prev)) * 100, up = d >= 0;
  return '<span class="trend ' + (Math.abs(d) < 0.05 ? 'flat' : up ? 'up' : 'down') + '">' + ic(up ? 'arrow-up-right' : 'arrow-down-right') + (up ? '+' : '') + nf1.format(d) + '%</span>';
};
const kpi = o => '<div class="card kpi hover ' + (o.cls || '') + '"><div class="kpi-top"><span class="kpi-l">' + esc(o.l) + '</span><span class="kpi-ic ' + (o.tone || '') + '">' + ic(o.i) + '</span></div><div class="kpi-v">' + o.v + '</div><div class="kpi-s">' + (o.s || '') + '</div>' + (o.x || '') + '</div>';
const empty = (icon, title, text, cta) => '<div class="empty"><div class="ill">' + ic(icon) + '</div><b>' + esc(title) + '</b><span>' + esc(text || '') + '</span>' + (cta || '') + '</div>';
const pageHead = (eyebrow, title, desc, actions) => '<div class="page-head"><div>' + (eyebrow ? '<div class="eyebrow">' + eyebrow + '</div>' : '') + '<h2>' + esc(title) + '</h2>' + (desc ? '<p>' + esc(desc) + '</p>' : '') + '</div><div class="row wrap">' + (actions || '') + '</div></div>';
const seg = (items, cur, attrs, cls) => '<div class="seg ' + (cls || '') + '" role="tablist">' + items.map(i => '<button type="button" role="tab" class="' + (String(i.v) === String(cur) ? 'on' : '') + '" ' + attrs + ' data-v="' + esc(i.v) + '">' + (i.i ? ic(i.i) : '') + esc(i.l) + (i.c !== undefined ? ' <span class="cnt">' + i.c + '</span>' : '') + '</button>').join('') + '</div>';
const actsCell = (t, r) => '<div class="acts">' +
  '<button class="icon-btn sm" data-act="detail" data-t="' + t + '" data-id="' + esc(r.ID) + '" aria-label="Lihat detail">' + ic('eye') + '</button>' +
  (canEdit(t, r) ? '<button class="icon-btn sm" data-act="edit" data-t="' + t + '" data-id="' + esc(r.ID) + '" aria-label="Ubah">' + ic('pencil') + '</button>' : '') +
  (canDelete(t, r) ? '<button class="icon-btn sm danger" data-act="del" data-t="' + t + '" data-id="' + esc(r.ID) + '" aria-label="Hapus">' + ic('trash-2') + '</button>' : '') + '</div>';
function tbl(cols, rows, o) {
  o = o || {};
  const head = cols.map(c => '<th class="' + (c.cls || '') + '">' + esc(c.h) + '</th>').join('');
  const body = rows.map(r => '<tr' + (o.row ? ' ' + o.row(r) : '') + '>' + cols.map(c =>
    '<td class="' + (c.cls || '') + (c.m === 'main' ? ' cell-main' : '') + (c.m === 'acts' ? ' acts-c' : '') + (c.m === 'hide' ? ' hide-m' : '') + '" data-label="' + esc(c.h) + '">' + c.f(r) + '</td>').join('') + '</tr>').join('');
  return '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody>' + (o.foot || '') + '</table></div>';
}
function pager(total, p, per, key) {
  const pages = Math.max(1, Math.ceil(total / per)); p = Math.min(Math.max(1, p), pages);
  const from = total ? (p - 1) * per + 1 : 0, to = Math.min(total, p * per);
  const nums = []; for (let i = 1; i <= pages; i++) { if (i === 1 || i === pages || Math.abs(i - p) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…'); }
  const b = (n, l, dis, on) => '<button type="button" data-act="page" data-k="' + key + '" data-p="' + n + '"' + (dis ? ' disabled' : '') + (on ? ' class="on" aria-current="page"' : '') + '>' + l + '</button>';
  return '<div class="pager"><span>Menampilkan <b class="num">' + from + '–' + to + '</b> dari <b class="num">' + total + '</b></span><div class="pg">' +
    b(p - 1, 'Sebelumnya', p <= 1) + nums.map(n => n === '…' ? '<button disabled>…</button>' : b(n, n, false, n === p)).join('') + b(p + 1, 'Selanjutnya', p >= pages) + '</div></div>';
}

/* ------------------------------ Grafik ------------------------------ */
function destroyCharts(prefix) { Object.keys(S.charts).forEach(k => { if (k.indexOf(prefix + ':') === 0) { try { S.charts[k].destroy(); } catch (e) { /* */ } delete S.charts[k]; } }); }
function mkChart(page, name, cfg) {
  const cv = $('#c-' + name, $('#page-' + page) || document); if (!cv || !window.Chart) return null;
  const key = page + ':' + name;
  if (S.charts[key]) { try { S.charts[key].destroy(); } catch (e) { /* */ } }
  const grid = cssv('--grid'), mute = cssv('--mute');
  Chart.defaults.font.family = "'Inter', system-ui, sans-serif"; Chart.defaults.color = mute;
  cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: { duration: 350 } }, cfg.options || {});
  if (cfg.options.scales) Object.keys(cfg.options.scales).forEach(k => { const s = cfg.options.scales[k]; s.grid = Object.assign({ color: grid, drawTicks: false }, s.grid || {}); s.border = { display: false }; s.ticks = Object.assign({ color: mute, padding: 8 }, s.ticks || {}); });
  S.charts[key] = new Chart(cv, cfg);
  return S.charts[key];
}
const PALETTE = ['#f59e0b', '#22c55e', '#60a5fa', '#a78bfa', '#f472b6', '#94a3b8', '#2dd4bf', '#fb923c'];
const tipRp = { callbacks: { label: c => ' ' + (c.dataset.label ? c.dataset.label + ': ' : '') + rp(c.parsed.y != null ? c.parsed.y : c.parsed) } };
function donut(page, name, items) {
  mkChart(page, name, { type: 'doughnut', data: { labels: items.map(i => i.l), datasets: [{ data: items.map(i => i.v), backgroundColor: items.map((_, i) => PALETTE[i % PALETTE.length]), borderWidth: 3, borderColor: cssv('--surface'), hoverOffset: 4 }] },
    options: { cutout: '68%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + c.label + ': ' + rp(c.parsed) } } } } });
}
const topWithOther = (obj, n) => {
  const arr = Object.keys(obj).map(k => ({ l: k, v: obj[k] })).sort((a, b) => b.v - a.v);
  if (arr.length <= n) return arr;
  return arr.slice(0, n).concat([{ l: 'Lainnya', v: sum(arr.slice(n), x => x.v) }]);
};
const legendHtml = (items, total) => '<div class="legend">' + items.map((i, k) => '<div class="li"><i style="background:' + PALETTE[k % PALETTE.length] + '"></i><span class="ellipsis">' + esc(i.l) + '</span><b class="num">' + rp(i.v) + ' <span class="mute" style="font-weight:500">(' + Math.round(pct(i.v, total)) + '%)</span></b></div>').join('') + '</div>';

/* ------------------------------ Navigasi ------------------------------ */
const NAV = [
  { id: 'dashboard', l: 'Dashboard', i: 'layout-dashboard', bn: 'Beranda' },
  { id: 'sawit', l: 'Sawit (TBS & Brondol)', i: 'sprout', bn: 'Sawit' },
  { id: 'kayu', l: 'Kayu', i: 'trees', bn: 'Kayu' },
  { id: 'biaya', l: 'Biaya Operasional', i: 'receipt' },
  { id: 'mitra', l: 'Mitra & Utang', i: 'handshake' },
  { id: 'pribadi', l: 'Keuangan Pribadi', i: 'wallet' },
  { id: 'laporan', l: 'Laporan Laba Rugi', i: 'trending-up' },
  { sec: 'Konfigurasi' },
  { id: 'pengaturan', l: 'Pengaturan', i: 'settings' }
];
function buildNav() {
  $('#sbNav').innerHTML = NAV.map(n => n.sec ? '<div class="sb-sec">' + n.sec + '</div>' :
    '<button type="button" class="nav-item" data-act="go" data-p="' + n.id + '">' + ic(n.i) + '<span>' + esc(n.l) + '</span></button>').join('');
  $('#bottomNav').innerHTML =
    bnItem('dashboard', 'layout-dashboard', 'Beranda') + bnItem('sawit', 'sprout', 'Sawit') +
    '<button type="button" class="bn plus" data-act="quick-menu" aria-label="Transaksi baru"><span class="fab">' + ic('plus') + '</span><em>Baru</em></button>' +
    bnItem('kayu', 'trees', 'Kayu') + '<button type="button" class="bn" data-act="more-menu" id="bnMore">' + ic('menu') + '<span>Lainnya</span></button>';
}
const bnItem = (id, i, l) => '<button type="button" class="bn" data-act="go" data-p="' + id + '">' + ic(i) + '<span>' + l + '</span></button>';

function go(id, force) {
  if (!RENDER[id]) id = 'dashboard';
  S.ui.page = id;
  $$('.page').forEach(e => e.classList.toggle('on', e.id === 'page-' + id));
  $$('[data-act="go"]').forEach(b => b.classList.toggle('on', b.dataset.p === id));
  const more = $('#bnMore'); if (more) more.classList.toggle('on', ['biaya', 'mitra', 'pribadi', 'laporan', 'pengaturan'].indexOf(id) >= 0);
  const n = NAV.find(x => x.id === id); $('#topTitle').textContent = n ? n.l.replace(/ \(.*\)/, '') : appName();
  if (force || S.dirty[id] || !S.rendered[id]) renderCurrent();
  const sb = $('#sidebar'); if (sb) sb.classList.remove('open');
  window.scrollTo(0, 0);
}
let renderQ = false;
function renderSoon() { if (renderQ) return; renderQ = true; requestAnimationFrame(() => { renderQ = false; renderChrome(); renderCurrent(); }); }
function renderCurrent() {
  if (!S.me) return;
  const p = S.ui.page, el = $('#page-' + p); if (!el || !RENDER[p]) return;
  destroyCharts(p);
  try { RENDER[p](el); } catch (e) { console.error(e); el.innerHTML = empty('triangle-alert', 'Gagal menampilkan halaman', e.message); }
  S.dirty[p] = false; S.rendered[p] = true; refreshIcons();
}
function renderChrome() {
  if (!S.me) return;
  $('#sbName').textContent = appName(); const sub = $('#sbSub'); if (sub) sub.textContent = S.set.APP_TAGLINE !== undefined ? S.set.APP_TAGLINE : 'AGRO FINTECH';
  const logo = S.set.APP_LOGO || ''; $$('#app .brand-mark').forEach(b => { if (b.dataset.logo === logo) return; b.dataset.logo = logo; if (logo) { b.classList.add('has-img'); b.innerHTML = '<img alt="Logo" src="' + logo + '">'; } else { b.classList.remove('has-img'); b.innerHTML = '<i data-lucide="sprout"></i>'; refreshIcons(); } }); $('#userName').textContent = S.me.nama; $('#userRole').textContent = S.me.peran === 'admin' ? 'Admin' : 'Staf';
  $('#avatar').textContent = initials(S.me.nama); $('#periodLabel').textContent = periodLabel(); document.title = appName();
  const row = (n, kom) => '<div class="row between" style="padding:3px 0"><span>' + n + '</span><span class="num" style="font-size:12px"><b class="ok">' + (hargaAcuan(kom, 'Jual') ? nf0.format(hargaAcuan(kom, 'Jual')) : '—') + '</b> <span class="mute">/</span> ' + (hargaAcuan(kom, 'Beli') ? nf0.format(hargaAcuan(kom, 'Beli')) : '—') + '</span></div>';
  const lastH = (S.db.harga || []).map(x => x.Tanggal).sort().pop();
  $('#sbTicker').innerHTML = '<button type="button" data-act="harga-open" style="all:unset;cursor:pointer;display:block;width:100%" aria-label="Atur harga TBS dan Brondol"><div class="l"><span>Harga / Kg' + (lastH ? ' · ' + fmtTgl(lastH).replace(/ \d{4}$/, '') : '') + '</span><span class="ok">PKS / Beli</span></div>' + row('TBS', 'TBS') + row('Brondol', 'Brondol') + '<div class="mute" style="font-size:11px;margin-top:4px">Ketuk untuk tambah / ubah harga</div></button>';
  const th = $('[data-act="theme"]'); if (th) { th.innerHTML = ic(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'); refreshIcons(); }
}
const RENDER = {};

/* ============================== DASHBOARD ============================== */
RENDER.dashboard = function (el) {
  const [from, to] = periodRange(), A = aggregate(from, to, 'all');
  const pa = S.ui.all ? null : (() => { const r = ymRange(addMonth(S.ui.ym, -1)); return aggregate(r[0], r[1], 'all'); })();
  const up = utangPiutang(), months = monthlyLaba(6), target = setNum('TARGET_LABA', 0), h = new Date().getHours();
  const sapa = h < 11 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam', today = todayStr();
  let kas = 0;
  ['sawit', 'kayu'].forEach(t => S.db[t].forEach(r => { const s = r.Tipe === 'Jual' ? 1 : -1; if (r.Tanggal === today) kas += s * r.Dibayar; }));
  S.db.bayar.forEach(b => { if (b.Tanggal !== today) return; const t = S.db[b.Ref].find(x => x.ID === b.RefID); if (t && t.Tanggal !== today) kas += (t.Tipe === 'Jual' ? 1 : -1) * b.Nominal; });
  S.db.biaya.forEach(b => { if (b.Tanggal === today) kas -= b.Nominal; });
  const tbs = S.db.sawit.filter(r => inRange(r.Tanggal, from, to) && r.Komoditas === 'TBS');
  const beliTbs = tbs.filter(r => r.Tipe === 'Beli'), jualTbs = tbs.filter(r => r.Tipe === 'Jual');
  const avgP = a => sum(a, r => r.Total) / (sum(a, r => r.Netto) || 1);
  const potAvg = jualTbs.length ? sum(jualTbs, r => r.PotonganKg) / (sum(jualTbs, r => r.Bruto) || 1) * 100 : 0;
  const sumBelumLunas = S.db.sawit.concat(S.db.kayu).filter(r => r.Sisa > 0).sort((a, b) => b.Sisa - a.Sisa).slice(0, 5);
  const katItems = topWithOther(A.kat, 5), biaTot = A.biaT, topKat = katItems[0];
  const rows = allTxns().filter(r => inRange(r.Tanggal, from, to) && (S.ui.f.dash.tab === 'all' || r._t === S.ui.f.dash.tab));

  el.innerHTML =
    '<div class="hero"><div><div class="eyebrow"><span class="chip chip-ok"><span class="dot"></span>' + esc(appName()) + ' · Ringkasan Eksekutif</span>' +
    '<span class="chip">' + ic('refresh-cw') + (S.lastSync ? 'Sinkron ' + new Date(S.lastSync).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Belum sinkron') + '</span></div>' +
    '<h2>Selamat ' + sapa + ', ' + esc(first(S.me.nama)) + '</h2>' +
    '<p>Ringkasan arus kas, laba operasional TBS &amp; Kayu periode <b>' + esc(periodLabel()) + '</b>. ' +
    (A.n ? 'Tercatat <b class="num">' + A.n + '</b> transaksi dengan laba bersih <b class="num ' + (A.laba >= 0 ? 'ok' : 'bad') + '">' + rp(A.laba) + '</b>.' : 'Belum ada transaksi pada periode ini.') + '</p></div>' +
    '<div class="hero-side"><div class="hero-cash"><span class="kpi-ic g">' + ic('banknote') + '</span><div><div class="label-sm">Arus kas hari ini</div><div class="kpi-v" style="font-size:22px;line-height:28px;color:var(--' + (kas >= 0 ? 'profit' : 'loss') + ')">' + rp(kas) + '</div></div></div>' +
    '<button class="btn btn-amber btn-lg" data-act="new" data-k="sawit">' + ic('plus') + ' Catat Transaksi</button></div></div>' +
    '<div class="quick-tiles">' + [['sawit', 'Beli', 'arrow-down-right', 'Beli Sawit', 'Dari petani / pemasok', ''], ['sawit', 'Jual', 'arrow-up-right', 'Jual Sawit', 'Ke pabrik (PKS)', ''], ['kayu', 'Beli', 'arrow-down-right', 'Beli Kayu', 'Dari pemasok', ' kayu'], ['kayu', 'Jual', 'arrow-up-right', 'Jual Kayu', 'Ke pembeli', ' kayu']].map(q => '<button class="qt' + q[5] + '" data-act="new" data-k="' + q[0] + '" data-tp="' + q[1] + '"><span class="qi">' + ic(q[2]) + '</span><span><b>' + q[3] + '</b><small>' + q[4] + '</small></span></button>').join('') + '</div>' +

    '<div class="grid g-kpi g16" style="margin-bottom:24px">' +
    kpi({ cls: 'hero-kpi', l: 'Laba bersih ' + (S.ui.all ? '' : 'bulan ini'), i: 'wallet', tone: 'g', v: '<small>Rp</small>' + num(A.laba), s: trendChip(A.laba, pa ? pa.laba : 0) + '<span>Margin ' + nf1.format(pct(A.laba, A.penT)) + '% dari penjualan</span>',
      x: (target > 0 ? '<div class="kv"><span>Target: ' + rp(target) + '</span><b class="' + (A.laba >= target ? 'ok' : '') + '">' + Math.max(0, Math.round(pct(A.laba, target))) + '% tercapai</b></div><div class="bar-track"><i style="width:' + Math.min(100, Math.max(0, pct(A.laba, target))) + '%;background:var(--sawit)"></i></div>' : '<div class="chart-box sm" style="height:56px;margin-top:8px"><canvas id="c-spark" aria-label="Tren laba 6 bulan"></canvas></div>') }) +
    kpi({ l: 'Total penjualan', i: 'package', tone: 'g', v: '<small>Rp</small>' + num(A.penT), s: trendChip(A.penT, pa ? pa.penT : 0) + '<span class="num">' + A.nJual + ' transaksi jual</span>',
      x: '<div class="split2"><div><div class="t">Sawit</div><div class="v num">' + rpS(A.pen.Sawit) + '</div></div><div><div class="t">Kayu</div><div class="v num">' + rpS(A.pen.Kayu) + '</div></div></div>' }) +
    kpi({ l: 'Total pembelian', i: 'truck', tone: 'b', v: '<small>Rp</small>' + num(A.belT), s: trendChip(A.belT, pa ? pa.belT : 0) + '<span class="num">' + A.nBeli + ' transaksi beli</span>',
      x: '<div class="bar-track"><i style="width:' + pct(A.bel.Sawit, A.belT || 1) + '%;background:var(--sawit)"></i><i style="width:' + pct(A.bel.Kayu, A.belT || 1) + '%;background:#d97706"></i></div><div class="kv"><span><span class="dot" style="color:var(--sawit)"></span> Sawit <b class="num">' + rpS(A.bel.Sawit) + '</b></span><span><span class="dot" style="color:#d97706"></span> Kayu <b class="num">' + rpS(A.bel.Kayu) + '</b></span></div>' }) +
    kpi({ l: 'Buku mitra & utang', i: 'handshake', tone: 'a', v: '<small>Rp</small>' + num(up.piutang), s: '<span>Piutang dari pembeli (' + up.nP + ' tagihan)</span>',
      x: '<div class="split2"><div><div class="t">Utang ke pemasok</div><div class="v num bad">' + rpS(up.utang) + '</div></div><div><div class="t">Rasio lancar</div><div class="v num">' + (up.utang ? nf2.format(up.piutang / up.utang) + 'x' : '—') + '</div></div></div>' }) +
    '</div>' +

    '<div class="grid g-7-5" style="margin-bottom:24px">' +
    '<div class="card"><div class="card-h"><div><h3>' + ic('trending-up') + 'Tren laba rugi 6 bulan terakhir</h3><p>Laba bersih (penjualan − pembelian − biaya operasional)</p></div></div><div class="chart-box"><canvas id="c-trend" role="img" aria-label="Grafik tren laba 6 bulan"></canvas></div></div>' +
    '<div class="card"><div class="card-h"><div><h3>' + ic('scale') + 'Volume komoditas</h3><p>Sawit (Kg netto) vs kayu (m³) per minggu</p></div><span class="row" style="gap:10px;font-size:12px"><span><span class="dot" style="color:var(--sawit)"></span> Sawit</span><span><span class="dot" style="color:#d97706"></span> Kayu</span></span></div><div class="chart-box"><canvas id="c-vol" role="img" aria-label="Grafik volume mingguan"></canvas></div></div>' +
    '</div>' +

    '<div class="grid g-5-7" style="margin-bottom:24px">' +
    '<div class="card"><div class="card-h"><div><h3>' + ic('receipt') + 'Beban operasional</h3><p>Total ' + rp(biaTot) + '</p></div></div>' +
    (biaTot ? '<div class="chart-box sm" style="position:relative"><canvas id="c-donut" role="img" aria-label="Komposisi biaya"></canvas><div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center;pointer-events:none"><div style="font-size:24px;font-weight:700">' + Math.round(pct(topKat.v, biaTot)) + '%</div><div class="mute" style="font-size:12px;max-width:110px">' + esc(topKat.l) + '</div></div></div>' + legendHtml(katItems, biaTot) : empty('receipt', 'Belum ada biaya', 'Catat biaya operasional agar laba bersih akurat.')) +
    '<button class="btn btn-ghost btn-block" style="margin-top:16px" data-act="go" data-p="biaya">Kelola rincian biaya ' + ic('arrow-right') + '</button></div>' +
    '<div class="card"><div class="card-h"><div><h3>' + ic('clipboard-list') + 'Tagihan belum lunas</h3><p>Piutang pembeli &amp; utang pemasok terbesar</p></div></div>' +
    (sumBelumLunas.length ? '<div class="list">' + sumBelumLunas.map(r => '<button class="list-i" data-act="detail" data-t="' + (r.NoTiket ? 'sawit' : 'kayu') + '" data-id="' + esc(r.ID) + '"><span class="kpi-ic ' + (r.Tipe === 'Jual' ? 'g' : 'r') + '">' + ic(r.Tipe === 'Jual' ? 'arrow-down-right' : 'arrow-up-right') + '</span><span class="grow"><b class="ellipsis">' + esc(mitraName(r)) + '</b><small>' + esc(r.NoTiket || r.NoNota) + ' · ' + fmtTgl(r.Tanggal) + '</small></span><span style="text-align:right"><b class="num ' + (r.Tipe === 'Jual' ? 'ok' : 'bad') + '">' + rp(r.Sisa) + '</b><br>' + (r.Tipe === 'Jual' ? '<small class="mute">Piutang</small>' : '<small class="mute">Utang</small>') + '</span></button>').join('') + '</div>' : empty('circle-check', 'Semua tagihan lunas', 'Tidak ada piutang maupun utang yang tertunda.')) +
    '<div class="stat-strip"><div><div class="t">Susut rata-rata ke PKS</div><div class="v num">' + nf1.format(potAvg) + '%</div></div><div><div class="t">TBS beli /Kg</div><div class="v num">' + (beliTbs.length ? rp(avgP(beliTbs)) : '—') + '</div></div><div><div class="t">TBS jual /Kg</div><div class="v num ok">' + (jualTbs.length ? rp(avgP(jualTbs)) : '—') + '</div></div></div></div>' +
    '</div>' +

    '<div class="card"><div class="card-h"><div><h3>' + ic('file-text') + 'Transaksi terbaru</h3><p>Sawit dan kayu pada periode terpilih</p></div>' +
    seg([{ v: 'all', l: 'Semua' }, { v: 'sawit', l: 'Sawit' }, { v: 'kayu', l: 'Kayu' }], S.ui.f.dash.tab, 'data-act="fset" data-fk="dash" data-ff="tab"') + '</div>' +
    (rows.length ? tbl([
      { h: 'Waktu / Nota', m: 'main', f: r => '<b>' + fmtTgl(r.Tanggal) + '</b> <span class="mute">' + esc(r.Waktu || '') + '</span><span class="sub">' + esc(r.NoTiket || r.NoNota) + '</span>' },
      { h: 'Komoditas', f: r => (r._t === 'sawit' ? pillKom(r.Komoditas) : pillKayu + ' <span class="sub" style="display:inline">' + esc(r.JenisKayu) + '</span>') + ' ' + pillTipe(r.Tipe) },
      { h: 'Mitra', f: r => esc(mitraName(r)) },
      { h: 'Tonase / Volume', cls: 'n', f: r => r._t === 'sawit' ? '<span class="num">' + num(r.Netto) + ' Kg</span>' : '<span class="num">' + num(r.Volume, 2) + ' ' + (r.Satuan === 'm3' ? 'm³' : 'btg') + '</span>' },
      { h: 'Total nilai', cls: 'n', f: r => '<b class="num ' + (r.Tipe === 'Jual' ? 'ok' : '') + '">' + rp(r.Total) + '</b>' + pend(r) },
      { h: 'Status', cls: 'c', f: r => pillStatus(r) },
      { m: 'acts', h: 'Aksi', cls: 'n', f: r => actsCell(r._t, r) }
    ], rows.slice(0, 8), { row: r => 'class="click" data-act="detail" data-t="' + r._t + '" data-id="' + esc(r.ID) + '"' }) +
      '<div class="pager"><span>Menampilkan <b>' + Math.min(8, rows.length) + '</b> dari <b>' + rows.length + '</b> transaksi</span><button class="btn btn-ghost btn-sm" data-act="go" data-p="' + (S.ui.f.dash.tab === 'kayu' ? 'kayu' : 'sawit') + '">Lihat semua ' + ic('arrow-right') + '</button></div>'
      : empty('inbox', 'Belum ada transaksi', 'Mulai catat pembelian atau penjualan pertama Anda.', '<button class="btn btn-amber" data-act="quick-menu">' + ic('plus') + ' Transaksi baru</button>')) + '</div>';

  /* grafik */
  const lab = months.map(m => MON3[+m.ym.slice(5) - 1] + ' ' + m.ym.slice(2, 4)), gcol = cssv('--sawit');
  const gradient = (cv, a) => { const g = cv.getContext('2d').createLinearGradient(0, 0, 0, cv.height || 260); g.addColorStop(0, 'rgba(22,163,74,' + a + ')'); g.addColorStop(1, 'rgba(22,163,74,0)'); return g; };
  const ct = $('#c-trend');
  if (ct) mkChart('dashboard', 'trend', { type: 'line', data: { labels: lab, datasets: [{ label: 'Laba bersih', data: months.map(m => m.laba), borderColor: gcol, backgroundColor: gradient(ct, .28), fill: true, tension: .38, pointRadius: 4, pointBackgroundColor: cssv('--surface'), pointBorderColor: gcol, pointBorderWidth: 2, borderWidth: 2.5 }] },
    options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: tipRp }, scales: { x: { grid: { display: false } }, y: { ticks: { callback: v => rpS(v) } } } } });
  const cs = $('#c-spark');
  if (cs) mkChart('dashboard', 'spark', { type: 'line', data: { labels: lab, datasets: [{ data: months.map(m => m.laba), borderColor: gcol, backgroundColor: gradient(cs, .3), fill: true, tension: .4, pointRadius: 0, borderWidth: 2 }] }, options: { plugins: { legend: { display: false }, tooltip: tipRp }, scales: { x: { display: false }, y: { display: false } } } });
  const wk = [0, 0, 0, 0], wkK = [0, 0, 0, 0], wi = d => Math.min(3, Math.floor((+d.slice(8, 10) - 1) / 7));
  S.db.sawit.forEach(r => { if (inRange(r.Tanggal, from, to)) wk[wi(r.Tanggal)] += r.Netto; });
  S.db.kayu.forEach(r => { if (inRange(r.Tanggal, from, to) && r.Satuan === 'm3') wkK[wi(r.Tanggal)] += r.Volume; });
  mkChart('dashboard', 'vol', { type: 'bar', data: { labels: ['Mg 1', 'Mg 2', 'Mg 3', 'Mg 4+'], datasets: [{ label: 'Sawit (Kg)', data: wk, backgroundColor: cssv('--sawit'), borderRadius: 6, yAxisID: 'y', maxBarThickness: 28 }, { label: 'Kayu (m³)', data: wkK, backgroundColor: '#d97706', borderRadius: 6, yAxisID: 'y1', maxBarThickness: 28 }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + nf1.format(c.parsed.y) } } }, scales: { x: { grid: { display: false } }, y: { position: 'left', ticks: { callback: v => nf0.format(v) } }, y1: { position: 'right', grid: { display: false }, ticks: { callback: v => nf0.format(v) } } } } });
  if (biaTot) donut('dashboard', 'donut', katItems);
};

/* ============================== SAWIT & KAYU ============================== */
const KIND = {
  sawit: { title: 'Transaksi Sawit', eyebrow: 'Modul Perdagangan Sawit', desc: 'Pencatatan timbangan TBS (Tandan Buah Segar) dan Brondol. Potongan, netto, dan total dihitung otomatis.', add: 'Tambah Transaksi Sawit', seg: 'sawit', no: 'NoTiket', icon: 'sprout' },
  kayu: { title: 'Transaksi Kayu', eyebrow: 'Modul Perdagangan Kayu', desc: 'Pencatatan pembelian dan penjualan kayu log, balok, dan papan berdasarkan volume (m³) atau jumlah batang.', add: 'Tambah Transaksi Kayu', seg: 'kayu', no: 'NoNota', icon: 'trees' }
};
function filterTxn(kind) {
  const f = S.ui.f[kind], q = f.q.trim().toLowerCase();
  let rows = S.db[kind].filter(r => inPeriod(r.Tanggal));
  const base = rows;
  if (kind === 'sawit' && f.tab !== 'all') rows = rows.filter(r => r.Komoditas === f.tab);
  if (kind === 'kayu' && f.tab !== 'all') rows = rows.filter(r => r.Satuan === f.tab);
  if (f.tipe) rows = rows.filter(r => r.Tipe === f.tipe);
  if (f.mitra) rows = rows.filter(r => r.MitraID === f.mitra);
  if (f.status === 'Lunas') rows = rows.filter(r => r.Sisa <= 0); else if (f.status === 'Belum') rows = rows.filter(r => r.Sisa > 0);
  if (q) rows = rows.filter(r => [r.NoTiket, r.NoDO, r.NoNota, mitraName(r), r.Catatan, r.JenisKayu, r.Komoditas].join(' ').toLowerCase().indexOf(q) >= 0);
  return { rows: rows.sort(cmpTxn), base };
}
function renderTxnPage(el, kind) {
  const f = S.ui.f[kind], K = KIND[kind], { base } = filterTxn(kind);
  const tabs = kind === 'sawit'
    ? [{ v: 'all', l: 'Semua Transaksi', c: base.length }, { v: 'TBS', l: 'TBS Sawit', c: base.filter(r => r.Komoditas === 'TBS').length }, { v: 'Brondol', l: 'Brondol', c: base.filter(r => r.Komoditas === 'Brondol').length }]
    : [{ v: 'all', l: 'Semua Transaksi', c: base.length }, { v: 'm3', l: 'Kubik (m³)', c: base.filter(r => r.Satuan === 'm3').length }, { v: 'batang', l: 'Batang', c: base.filter(r => r.Satuan === 'batang').length }];
  const mitras = S.db.mitra.filter(m => S.db[kind].some(r => r.MitraID === m.ID));
  el.innerHTML = pageHead('<span class="chip chip-ok"><span class="dot"></span>' + K.eyebrow + '</span><span class="chip">' + esc(periodLabel()) + '</span>', K.title, K.desc,
    (kind === 'kayu' ? '<button class="btn btn-soft" data-act="hk-open">' + ic('tags') + ' Daftar Harga Kayu</button>' : '') + (kind === 'sawit' ? '<button class="btn btn-soft" data-act="harga-open">' + ic('tags') + ' Harga TBS &amp; Brondol</button>' : '') + '<button class="btn btn-ghost" data-act="export-list" data-k="' + kind + '">' + ic('download') + ' Unduh Rekap</button><button class="btn btn-amber" data-act="new" data-k="' + kind + '">' + ic('circle-plus') + ' ' + K.add + '</button>') +
    '<div style="margin-bottom:16px">' + seg(tabs, f.tab, 'data-act="fset" data-fk="' + kind + '" data-ff="tab"', K.seg) + '</div>' +
    '<div id="' + kind + '-kpi" class="grid g-kpi g16" style="margin-bottom:16px"></div>' +
    '<div class="filters"><div class="search">' + ic('search') + '<input class="input" type="search" id="' + kind + '-q" placeholder="Cari nomor, mitra, catatan…" value="' + esc(f.q) + '" data-fk="' + kind + '" data-ff="q" data-live="1" aria-label="Cari transaksi"></div>' +
    seg([{ v: '', l: 'Semua' }, { v: 'Beli', l: 'Beli' }, { v: 'Jual', l: 'Jual' }], f.tipe, 'data-act="fset" data-fk="' + kind + '" data-ff="tipe"') +
    '<select class="input" data-fk="' + kind + '" data-ff="mitra" aria-label="Filter mitra"><option value="">Semua mitra</option>' + mitras.map(m => '<option value="' + esc(m.ID) + '"' + (f.mitra === m.ID ? ' selected' : '') + '>' + esc(m.Nama) + '</option>').join('') + '</select>' +
    '<select class="input" data-fk="' + kind + '" data-ff="status" aria-label="Filter status"><option value="">Status: semua</option><option value="Lunas"' + (f.status === 'Lunas' ? ' selected' : '') + '>Lunas</option><option value="Belum"' + (f.status === 'Belum' ? ' selected' : '') + '>Belum lunas</option></select></div>' +
    '<div class="card" id="' + kind + '-tbl"></div>';
  renderTxnDyn(kind);
}
function renderTxnDyn(kind) {
  const f = S.ui.f[kind], { rows } = filterTxn(kind), per = 10;
  const pages = Math.max(1, Math.ceil(rows.length / per)); f.p = Math.min(Math.max(1, f.p), pages);
  const slice = rows.slice((f.p - 1) * per, f.p * per);
  const total = sum(rows, r => r.Total), sisa = sum(rows, r => r.Sisa), nSisa = rows.filter(r => r.Sisa > 0).length;
  let cards;
  if (kind === 'sawit') {
    const kg = sum(rows, r => r.Netto), avg = total / (kg || 1);
    cards = kpi({ l: 'Total tonase (netto)', i: 'scale', tone: 'g', v: '<span class="num">' + num(kg) + '</span><small style="margin:0 0 0 6px">Kg</small>', s: '<span class="num">≈ ' + nf1.format(kg / 1000) + ' ton · ' + rows.length + ' tiket</span>' }) +
      kpi({ l: 'Total nilai transaksi', i: 'banknote', tone: 'g', v: '<small>Rp</small>' + num(total), s: '<span>Omzet bruto periode ini</span>' }) +
      kpi({ l: 'Rata-rata harga / Kg', i: 'percent', tone: 'a', v: '<small>Rp</small>' + num(avg), s: '<span>Tertimbang berat netto</span>' }) +
      kpi({ l: 'Sisa belum terbayar', i: 'clipboard-list', tone: 'r', v: '<small>Rp</small>' + num(sisa), s: nSisa ? '<span class="pill pill-warn">' + nSisa + ' tiket menunggu pelunasan</span>' : '<span class="pill pill-lunas">Semua lunas</span>' });
  } else {
    const m3 = sum(rows.filter(r => r.Satuan === 'm3'), r => r.Volume), bt = sum(rows.filter(r => r.Satuan === 'batang'), r => r.Volume), avg = total / (sum(rows, r => r.Volume) || 1);
    cards = kpi({ l: 'Total volume', i: 'trees', tone: 'b', v: '<span class="num">' + num(m3, 2) + '</span><small style="margin:0 0 0 6px">m³</small>', s: '<span class="num">' + (bt ? num(bt) + ' batang · ' : '') + rows.length + ' nota</span>' }) +
      kpi({ l: 'Total nilai transaksi', i: 'banknote', tone: 'b', v: '<small>Rp</small>' + num(total), s: '<span>Omzet bruto periode ini</span>' }) +
      kpi({ l: 'Rata-rata harga satuan', i: 'percent', tone: 'a', v: '<small>Rp</small>' + num(avg), s: '<span>Per m³ / batang (tertimbang)</span>' }) +
      kpi({ l: 'Sisa belum terbayar', i: 'clipboard-list', tone: 'r', v: '<small>Rp</small>' + num(sisa), s: nSisa ? '<span class="pill pill-warn">' + nSisa + ' nota menunggu pelunasan</span>' : '<span class="pill pill-lunas">Semua lunas</span>' });
  }
  $('#' + kind + '-kpi').innerHTML = cards;
  const cols = [
    { h: 'Tanggal', m: 'main', f: r => '<b>' + fmtTgl(r.Tanggal) + '</b> <span class="mute">' + esc(r.Waktu || '') + '</span>' + pend(r) },
    { h: kind === 'sawit' ? 'No. Tiket / DO' : 'No. Nota', f: r => '<b class="num">' + esc(r[KIND[kind].no]) + '</b> ' + pillTipe(r.Tipe) + (kind === 'sawit' ? ' ' + pillKom(r.Komoditas) + (r.NoDO ? '<span class="sub">DO: ' + esc(r.NoDO) + '</span>' : '') : '<span class="sub">' + esc(r.JenisKayu) + '</span>') },
    { h: 'Mitra', f: r => esc(mitraName(r)) }
  ];
  if (kind === 'sawit') cols.push({ h: 'Netto (Kg)', cls: 'n', f: r => '<span class="num">' + num(r.Netto) + '</span>' + (r.Tipe === 'Jual' && r.PotonganKg ? '<span class="sub num">' + (r.PotonganKg < 0 ? 'tambah ' : 'susut ') + nf1.format(Math.abs(r.PotonganPersen)) + '%</span>' : '') }, { h: 'Harga/Kg', cls: 'n', m: 'hide', f: r => '<span class="num">' + num(r.HargaKg) + '</span>' });
  else cols.push({ h: 'Volume', cls: 'n', f: r => '<span class="num">' + num(r.Volume, 2) + ' ' + (r.Satuan === 'm3' ? 'm³' : 'btg') + '</span>' }, { h: 'Harga satuan', cls: 'n', m: 'hide', f: r => '<span class="num">' + num(r.HargaSatuan) + '</span>' });
  cols.push({ h: 'Total', cls: 'n', f: r => '<b class="num ' + (r.Tipe === 'Jual' ? 'ok' : '') + '">' + rp(r.Total) + '</b>' },
    { h: 'Status', cls: 'c', f: r => pillStatus(r) + (r.Sisa > 0 ? '<span class="sub num">sisa ' + rp(r.Sisa) + '</span>' : '') },
    { h: 'Aksi', m: 'acts', cls: 'n', f: r => actsCell(kind, r) });
  $('#' + kind + '-tbl').innerHTML = (slice.length ? tbl(cols, slice, { row: r => 'class="click" data-act="detail" data-t="' + kind + '" data-id="' + esc(r.ID) + '"' }) + pager(rows.length, f.p, per, kind)
    : empty(KIND[kind].icon, 'Belum ada transaksi', S.db[kind].length ? 'Tidak ada data yang cocok dengan filter atau periode ini.' : 'Catat transaksi pertama Anda untuk mulai melihat ringkasan.', '<button class="btn btn-amber" data-act="new" data-k="' + kind + '">' + ic('plus') + ' ' + KIND[kind].add + '</button>'));
  refreshIcons();
}
RENDER.sawit = el => renderTxnPage(el, 'sawit');
RENDER.kayu = el => renderTxnPage(el, 'kayu');

/* ============================== BIAYA ============================== */
function filterBiaya() {
  const f = S.ui.f.biaya, q = f.q.trim().toLowerCase();
  let rows = S.db.biaya.filter(r => inPeriod(r.Tanggal));
  if (f.tab !== 'all') rows = rows.filter(r => r.Usaha === f.tab);
  if (q) rows = rows.filter(r => [r.Kategori, r.Keterangan, r.Usaha, userName(r.DicatatOleh)].join(' ').toLowerCase().indexOf(q) >= 0);
  return rows.sort((a, b) => b.Tanggal.localeCompare(a.Tanggal) || String(b.DibuatPada).localeCompare(String(a.DibuatPada)));
}
RENDER.biaya = function (el) {
  const f = S.ui.f.biaya, all = S.db.biaya.filter(r => inPeriod(r.Tanggal));
  const by = u => sum(all.filter(r => r.Usaha === u), r => r.Nominal);
  const kat = {}; (f.tab === 'all' ? all : all.filter(r => r.Usaha === f.tab)).forEach(r => { kat[r.Kategori] = (kat[r.Kategori] || 0) + r.Nominal; });
  const items = topWithOther(kat, 5), tot = sum(items, i => i.v);
  el.innerHTML = pageHead('<span class="chip chip-ok"><span class="dot"></span>Biaya Operasional</span><span class="chip">' + esc(periodLabel()) + '</span>', 'Biaya Operasional', 'Catat BBM, upah, angkutan, servis, dan biaya lain agar laba bersih tiap usaha akurat.',
    '<button class="btn btn-ghost" data-act="export-list" data-k="biaya">' + ic('download') + ' Unduh Rekap</button><button class="btn btn-amber" data-act="new" data-k="biaya">' + ic('circle-plus') + ' Tambah Biaya</button>') +
    '<div class="grid g-kpi g16" style="margin-bottom:24px">' +
    kpi({ l: 'Total biaya', i: 'receipt', tone: 'r', v: '<small>Rp</small>' + num(sum(all, r => r.Nominal)), s: '<span class="num">' + all.length + ' catatan</span>' }) +
    kpi({ l: 'Biaya sawit', i: 'sprout', tone: 'g', v: '<small>Rp</small>' + num(by('Sawit')), s: '<span>Khusus usaha sawit</span>' }) +
    kpi({ l: 'Biaya kayu', i: 'trees', tone: 'b', v: '<small>Rp</small>' + num(by('Kayu')), s: '<span>Khusus usaha kayu</span>' }) +
    kpi({ l: 'Biaya umum', i: 'layers', tone: 'a', v: '<small>Rp</small>' + num(by('Umum')), s: '<span>Dibagi ke seluruh usaha</span>' }) + '</div>' +
    '<div class="grid g-5-7"><div class="card"><div class="card-h"><div><h3>' + ic('receipt') + 'Komposisi biaya</h3><p>Berdasarkan kategori</p></div></div>' +
    (tot ? '<div class="chart-box sm"><canvas id="c-donut" role="img" aria-label="Komposisi biaya"></canvas></div>' + legendHtml(items, tot) : empty('receipt', 'Belum ada biaya', 'Tidak ada data pada filter ini.')) + '</div>' +
    '<div class="card"><div class="card-h"><div><h3>' + ic('file-text') + 'Daftar biaya</h3></div>' + seg([{ v: 'all', l: 'Semua' }, { v: 'Sawit', l: 'Sawit' }, { v: 'Kayu', l: 'Kayu' }, { v: 'Umum', l: 'Umum' }], f.tab, 'data-act="fset" data-fk="biaya" data-ff="tab"') + '</div>' +
    '<div class="filters"><div class="search">' + ic('search') + '<input class="input" type="search" id="biaya-q" placeholder="Cari kategori atau keterangan…" value="' + esc(f.q) + '" data-fk="biaya" data-ff="q" data-live="1" aria-label="Cari biaya"></div></div><div id="biaya-tbl"></div></div></div>';
  renderBiayaDyn(); if (tot) donut('biaya', 'donut', items);
};
function renderBiayaDyn() {
  const f = S.ui.f.biaya, rows = filterBiaya(), per = 10, pages = Math.max(1, Math.ceil(rows.length / per)); f.p = Math.min(Math.max(1, f.p), pages);
  $('#biaya-tbl').innerHTML = rows.length ? tbl([
    { h: 'Tanggal', m: 'main', f: r => '<b>' + fmtTgl(r.Tanggal) + '</b>' + pend(r) },
    { h: 'Usaha', f: r => r.Usaha === 'Sawit' ? pillKom('TBS').replace('TBS', 'Sawit') : r.Usaha === 'Kayu' ? pillKayu : '<span class="pill pill-neutral">Umum</span>' },
    { h: 'Kategori', f: r => esc(r.Kategori) + (r.Keterangan ? '<span class="sub">' + esc(r.Keterangan) + '</span>' : '') },
    { h: 'Dicatat oleh', m: 'hide', f: r => esc(first(userName(r.DicatatOleh))) },
    { h: 'Nominal', cls: 'n', f: r => '<b class="num">' + rp(r.Nominal) + '</b>' },
    { h: 'Aksi', m: 'acts', cls: 'n', f: r => actsCell('biaya', r) }
  ], rows.slice((f.p - 1) * per, f.p * per), { row: r => 'class="click" data-act="detail" data-t="biaya" data-id="' + esc(r.ID) + '"' }) + pager(rows.length, f.p, per, 'biaya')
    : empty('receipt', 'Belum ada biaya', 'Catat biaya operasional pertama Anda.', '<button class="btn btn-amber" data-act="new" data-k="biaya">' + ic('plus') + ' Tambah Biaya</button>');
  refreshIcons();
}

/* ============================== MITRA ============================== */
RENDER.mitra = function (el) {
  const f = S.ui.f.mitra, q = f.q.trim().toLowerCase(), up = utangPiutang();
  let rows = S.db.mitra.slice();
  if (f.tab === 'Supplier') rows = rows.filter(m => m.Tipe !== 'Pembeli'); else if (f.tab === 'Pembeli') rows = rows.filter(m => m.Tipe !== 'Supplier');
  if (q) rows = rows.filter(m => (m.Nama + ' ' + m.Kontak + ' ' + m.Catatan).toLowerCase().indexOf(q) >= 0);
  rows = rows.map(m => Object.assign({}, m, { s: mitraSaldo(m.ID) })).sort((a, b) => (b.s.utang + b.s.piutang) - (a.s.utang + a.s.piutang) || a.Nama.localeCompare(b.Nama));
  el.innerHTML = pageHead('<span class="chip chip-ok"><span class="dot"></span>Buku Mitra</span>', 'Mitra & Utang Piutang', 'Daftar pemasok dan pembeli beserta saldo utang/piutang berjalan (seluruh waktu).',
    '<button class="btn btn-amber" data-act="new" data-k="mitra">' + ic('circle-plus') + ' Tambah Mitra</button>') +
    '<div class="grid g-3 g16" style="margin-bottom:24px">' +
    kpi({ l: 'Total piutang (dari pembeli)', i: 'arrow-down-right', tone: 'g', v: '<small>Rp</small>' + num(up.piutang), s: '<span class="num">' + up.nP + ' tagihan belum lunas</span>' }) +
    kpi({ l: 'Total utang (ke pemasok)', i: 'arrow-up-right', tone: 'r', v: '<small>Rp</small>' + num(up.utang), s: '<span class="num">' + up.nU + ' tagihan belum lunas</span>' }) +
    kpi({ l: 'Mitra aktif', i: 'users', tone: 'a', v: '<span class="num">' + S.db.mitra.filter(m => m.Aktif !== false).length + '</span>', s: '<span>' + S.db.mitra.filter(m => m.Tipe !== 'Pembeli').length + ' pemasok · ' + S.db.mitra.filter(m => m.Tipe !== 'Supplier').length + ' pembeli</span>' }) + '</div>' +
    '<div class="card"><div class="card-h"><div><h3>' + ic('handshake') + 'Daftar mitra</h3></div>' + seg([{ v: 'all', l: 'Semua' }, { v: 'Supplier', l: 'Supplier' }, { v: 'Pembeli', l: 'Pembeli' }], f.tab, 'data-act="fset" data-fk="mitra" data-ff="tab"') + '</div>' +
    '<div class="filters"><div class="search">' + ic('search') + '<input class="input" type="search" id="mitra-q" placeholder="Cari nama atau kontak…" value="' + esc(f.q) + '" data-fk="mitra" data-ff="q" data-live="1" aria-label="Cari mitra"></div></div><div id="mitra-tbl">' +
    (rows.length ? tbl([
      { h: 'Nama', m: 'main', f: m => '<span class="row" style="gap:10px"><span class="avatar" style="width:32px;height:32px;font-size:12px">' + esc(initials(m.Nama)) + '</span><span><b>' + esc(m.Nama) + '</b>' + (m.Aktif === false ? ' <span class="pill pill-neutral">Nonaktif</span>' : '') + '<span class="sub">' + esc(m.Kontak || '—') + '</span></span></span>' + pend(m) },
      { h: 'Tipe', f: m => '<span class="pill ' + (m.Tipe === 'Pembeli' ? 'pill-jual' : m.Tipe === 'Supplier' ? 'pill-beli' : 'pill-neutral') + '">' + esc(m.Tipe) + '</span>' },
      { h: 'Transaksi', cls: 'n', f: m => '<span class="num">' + m.s.n + '</span>' },
      { h: 'Piutang', cls: 'n', f: m => m.s.piutang ? '<b class="num ok">' + rp(m.s.piutang) + '</b>' : '<span class="mute">—</span>' },
      { h: 'Utang', cls: 'n', f: m => m.s.utang ? '<b class="num bad">' + rp(m.s.utang) + '</b>' : '<span class="mute">—</span>' },
      { h: 'Aksi', m: 'acts', cls: 'n', f: m => actsCell('mitra', m) }
    ], rows, { row: m => 'class="click" data-act="detail" data-t="mitra" data-id="' + esc(m.ID) + '"' }) : empty('handshake', 'Belum ada mitra', 'Tambahkan pemasok (petani, poktan) dan pembeli (PKS, pengepul kayu).', '<button class="btn btn-amber" data-act="new" data-k="mitra">' + ic('plus') + ' Tambah Mitra</button>')) + '</div></div>';
};

/* ============================== KEUANGAN PRIBADI ============================== */
/** Catatan pribadi + baris otomatis: transfer modal usaha dan uang pembelian sawit/kayu diambil dari saldo pribadi. */
function pribadiAll() {
  const out = S.db.pribadi.slice();
  (S.db.modal || []).forEach(m => out.push({ ID: 'v-' + m.ID, _v: 'modal', _src: m.ID, Tanggal: m.Tanggal, Pemilik: m.DicatatOleh, Jenis: m.Jenis === 'Tarik' ? 'Pemasukan' : 'Pengeluaran', Kategori: (m.Jenis === 'Tarik' ? 'Tarik modal ' : 'Modal usaha ') + String(m.Usaha).toLowerCase(), Keterangan: m.Sumber || m.Keterangan || '', Nominal: m.Nominal, DibuatPada: m.DibuatPada || '' }));
  ['sawit', 'kayu'].forEach(k => S.db[k].forEach(t => { if (Number(t.Dibayar) > 0) out.push({ ID: 'v-' + t.ID, _v: k, _src: t.ID, Tanggal: t.Tanggal, Pemilik: t.DicatatOleh, Jenis: t.Tipe === 'Jual' ? 'Pemasukan' : 'Pengeluaran', Kategori: (t.Tipe === 'Jual' ? 'Penjualan ' : 'Pembelian ') + (k === 'sawit' ? (t.Komoditas || 'sawit') : k), Keterangan: (t.NoTiket || t.NoNota || '') + (t.MitraID ? ' · ' + mitraName(t) : ''), Nominal: Number(t.Dibayar), DibuatPada: t.DibuatPada || '' }); }));
  S.db.biaya.forEach(b => out.push({ ID: 'v-' + b.ID, _v: 'biaya', _src: b.ID, Tanggal: b.Tanggal, Pemilik: b.DicatatOleh, Jenis: 'Pengeluaran', Kategori: 'Biaya ' + String(b.Usaha || '').toLowerCase() + ' · ' + b.Kategori, Keterangan: b.Keterangan || '', Nominal: Number(b.Nominal) || 0, DibuatPada: b.DibuatPada || '' }));
  return out;
}
function filterPribadi() {
  const f = S.ui.f.pribadi, q = f.q.trim().toLowerCase();
  let rows = pribadiAll();
  if (f.pemilik) rows = rows.filter(r => r.Pemilik === f.pemilik);
  const saldoRows = rows;
  rows = rows.filter(r => inPeriod(r.Tanggal));
  if (f.jenis) rows = rows.filter(r => r.Jenis === f.jenis);
  if (q) rows = rows.filter(r => [r.Kategori, r.Keterangan, userName(r.Pemilik)].join(' ').toLowerCase().indexOf(q) >= 0);
  return { rows: rows.sort((a, b) => b.Tanggal.localeCompare(a.Tanggal) || String(b.DibuatPada).localeCompare(String(a.DibuatPada))), saldoRows };
}
RENDER.pribadi = function (el) {
  const f = S.ui.f.pribadi, { rows, saldoRows } = filterPribadi();
  const inP = saldoRows.filter(r => inPeriod(r.Tanggal));
  const masuk = sum(inP.filter(r => r.Jenis === 'Pemasukan'), r => r.Nominal), keluar = sum(inP.filter(r => r.Jenis === 'Pengeluaran'), r => r.Nominal);
  const saldo = sum(saldoRows.filter(r => r.Jenis === 'Pemasukan'), r => r.Nominal) - sum(saldoRows.filter(r => r.Jenis === 'Pengeluaran'), r => r.Nominal);
  const kat = {}; inP.filter(r => r.Jenis === 'Pengeluaran').forEach(r => { kat[r.Kategori] = (kat[r.Kategori] || 0) + r.Nominal; });
  const items = topWithOther(kat, 5), tot = sum(items, i => i.v);
  el.innerHTML = pageHead('<span class="chip chip-ok"><span class="dot"></span>Keuangan Pribadi</span><span class="chip">' + esc(periodLabel()) + '</span>', 'Keuangan Pribadi', 'Saldo pribadi. Penjualan menambah saldo; pembelian, biaya operasional, dan modal usaha mengurangi saldo secara otomatis.',
    '<button class="btn btn-soft" data-act="new" data-k="modal">' + ic('piggy-bank') + ' Modal Usaha</button><button class="btn btn-ghost" data-act="new" data-k="pribadi" data-j="Pemasukan" style="color:var(--profit)">' + ic('plus') + ' Pemasukan</button><button class="btn btn-ghost" data-act="new" data-k="pribadi" data-j="Pengeluaran" style="color:var(--loss)">' + ic('minus') + ' Pengeluaran</button>') +
    '<div class="grid g-3 g16" style="margin-bottom:24px">' +
    '<div class="card kpi hero-kpi" style="background:linear-gradient(135deg,rgba(20,83,45,.5),var(--surface))"><div class="kpi-top"><span class="kpi-l">Saldo ' + (f.pemilik ? esc(first(userName(f.pemilik))) : 'gabungan') + '</span><span class="kpi-ic g">' + ic('wallet') + '</span></div><div class="kpi-v"><small>Rp</small>' + num(saldo) + '</div><div class="kpi-s"><span>Akumulasi seluruh waktu</span></div></div>' +
    kpi({ l: 'Pemasukan periode ini', i: 'arrow-down-right', tone: 'g', v: '<small>Rp</small><span class="ok">' + num(masuk) + '</span>', s: '<span class="num">' + inP.filter(r => r.Jenis === 'Pemasukan').length + ' catatan</span>' }) +
    kpi({ l: 'Pengeluaran periode ini', i: 'arrow-up-right', tone: 'r', v: '<small>Rp</small><span class="bad">' + num(keluar) + '</span>', s: '<span class="num">' + inP.filter(r => r.Jenis === 'Pengeluaran').length + ' catatan</span>' }) + '</div>' +
    '<div class="grid g-5-7"><div class="card"><div class="card-h"><div><h3>' + ic('piggy-bank') + 'Pengeluaran per kategori</h3></div></div>' +
    (tot ? '<div class="chart-box sm"><canvas id="c-donut" role="img" aria-label="Pengeluaran pribadi per kategori"></canvas></div>' + legendHtml(items, tot) : empty('piggy-bank', 'Belum ada pengeluaran', 'Pengeluaran periode ini akan tampil di sini.')) + '</div>' +
    '<div class="card"><div class="card-h"><div><h3>' + ic('file-text') + 'Riwayat</h3></div></div><div class="filters">' +
    '<div class="search">' + ic('search') + '<input class="input" type="search" id="pribadi-q" placeholder="Cari kategori atau keterangan…" value="' + esc(f.q) + '" data-fk="pribadi" data-ff="q" data-live="1" aria-label="Cari catatan pribadi"></div>' +
    seg([{ v: '', l: 'Semua' }, { v: 'Pemasukan', l: 'Masuk' }, { v: 'Pengeluaran', l: 'Keluar' }], f.jenis, 'data-act="fset" data-fk="pribadi" data-ff="jenis"') +
    '<select class="input" data-fk="pribadi" data-ff="pemilik" aria-label="Filter pemilik"><option value="">Semua pemilik</option>' + S.users.map(u => '<option value="' + esc(u.ID) + '"' + (f.pemilik === u.ID ? ' selected' : '') + '>' + esc(u.Nama) + '</option>').join('') + '</select></div><div id="pribadi-tbl"></div></div></div>';
  renderPribadiDyn(); if (tot) donut('pribadi', 'donut', items);
};
function renderPribadiDyn() {
  const f = S.ui.f.pribadi, { rows } = filterPribadi(), per = 10, pages = Math.max(1, Math.ceil(rows.length / per)); f.p = Math.min(Math.max(1, f.p), pages);
  $('#pribadi-tbl').innerHTML = rows.length ? tbl([
    { h: 'Tanggal', m: 'main', f: r => '<b>' + fmtTgl(r.Tanggal) + '</b>' + pend(r) },
    { h: 'Kategori', f: r => esc(r.Kategori) + (r.Keterangan ? '<span class="sub">' + esc(r.Keterangan) + '</span>' : '') },
    { h: 'Pemilik', m: 'hide', f: r => esc(first(userName(r.Pemilik))) },
    { h: 'Nominal', cls: 'n', f: r => '<b class="num ' + (r.Jenis === 'Pemasukan' ? 'ok' : 'bad') + '">' + (r.Jenis === 'Pemasukan' ? '+' : '−') + ' ' + rp(r.Nominal) + '</b>' },
    { h: 'Aksi', m: 'acts', cls: 'n', f: r => r._v === 'modal' ? (findRec('modal', r._src) ? actsCell('modal', findRec('modal', r._src)) : '') : r._v ? '' : actsCell('pribadi', r) }
  ], rows.slice((f.p - 1) * per, f.p * per), { row: r => r._v === 'modal' ? 'class="click" data-act="modal-edit" data-id="' + esc(r._src) + '"' : r._v ? 'class="click" data-act="detail" data-t="' + r._v + '" data-id="' + esc(r._src) + '"' : 'class="click" data-act="detail" data-t="pribadi" data-id="' + esc(r.ID) + '"' }) + pager(rows.length, f.p, per, 'pribadi')
    : empty('wallet', 'Belum ada catatan', 'Catat pemasukan atau pengeluaran pribadi Anda.');
  refreshIcons();
}

/* ============================== FORM ENGINE ============================== */
function liveFmt(el, dec) {
  const raw = el.value, pos = el.selectionStart == null ? raw.length : el.selectionStart;
  let sig = 0; for (let i = 0; i < pos; i++) if (/[0-9,]/.test(raw[i])) sig++;
  let s = raw.replace(/[^0-9,]/g, '');
  if (!dec) s = s.replace(/,/g, ''); else { const p = s.split(','); s = p[0] + (p.length > 1 ? ',' + p.slice(1).join('').slice(0, dec) : ''); }
  const parts = s.split(','); let ip = parts[0].replace(/^0+(?=\d)/, ''); ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const out = ip + (parts.length > 1 ? ',' + parts[1] : '');
  el.value = out;
  let c = 0, i = 0; while (i < out.length && c < sig) { if (/[0-9,]/.test(out[i])) c++; i++; }
  try { el.setSelectionRange(i, i); } catch (e) { /* tipe input tertentu */ }
}
function compressImage(file, maxDim, q) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = rej;
    fr.onload = () => {
      const img = new Image(); img.onerror = rej;
      img.onload = () => {
        const sc = Math.min(1, (maxDim || 1280) / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/jpeg', q || 0.72);
        res({ data: url.split(',')[1], mime: 'image/jpeg', preview: url });
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

const FRM = { cfg: null, V: {}, item: null };
const fieldCtl = (f, V) => {
  const v = V[f.name], n = f.name;
  switch (f.type) {
    case 'seg': return seg(f.opts, v, 'data-fa="seg" data-fn="' + n + '"', (f.cls || '') + (f.block === false ? '' : ' block'));
    case 'cards': return '<div class="opt-cards" style="--n:' + f.opts.length + '">' + f.opts.map(o => '<button type="button" class="opt-card' + (v === o.v ? ' on' : '') + (f.kayu ? ' kayu' : '') + '" data-fa="seg" data-fn="' + n + '" data-v="' + esc(o.v) + '">' + ic(o.i) + '<b>' + esc(o.l) + '</b><small>' + esc(o.s || '') + '</small></button>').join('') + '</div>';
    case 'bigopts': return '<div class="big-opts' + (f.opts.length > 2 ? ' c3' : '') + '">' + f.opts.map(o => '<button type="button" class="big-opt' + (v === o.v ? ' on' : '') + (o.tone ? ' ' + o.tone : '') + '" data-fa="seg" data-fn="' + n + '" data-v="' + esc(o.v) + '">' + ic(o.i) + '<span><b>' + esc(o.l) + '</b><small>' + esc(o.s || '') + '</small></span></button>').join('') + '</div>';
    case 'pay': { const jl = V.Tipe === 'Jual', o = [['lunas', 'Lunas', jl ? 'PKS sudah bayar penuh' : 'Sudah dibayar penuh', 'circle-check', ''], ['sebagian', 'Bayar sebagian', jl ? 'PKS baru bayar sebagian' : 'Dibayar sebagian dulu', 'circle-dot', 'warn'], ['utang', jl ? 'Belum dibayar' : 'Bayar nanti', jl ? 'Jadi piutang (tagihan ke PKS)' : 'Jadi utang ke pemasok', 'clock', 'warn']];
      return '<div class="big-opts c3">' + o.map(x => '<button type="button" class="big-opt' + (v === x[0] ? ' on' : '') + (x[4] ? ' ' + x[4] : '') + '" data-fa="seg" data-fn="' + n + '" data-v="' + x[0] + '">' + ic(x[3]) + '<span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></button>').join('') + '</div>'; }
    case 'when': { const d = V.Tanggal === todayStr() ? 'Hari ini' : fmtTgl(V.Tanggal); return '<button type="button" class="when-chip" data-fa="toggle" data-fn="_ubahTgl">' + ic('calendar') + '<span><b>' + esc(d) + '</b>' + (V.Waktu ? ' · ' + esc(V.Waktu) : '') + '</span><u>Ubah tanggal</u></button>'; }
    case 'more': return '<button type="button" class="more-btn" data-fa="toggle" data-fn="_extra">' + ic('plus') + ' Tambah foto nota / catatan (opsional)</button>';
    case 'chips': return '<div class="chips">' + f.opts.map(o => '<button type="button" class="chip-btn' + (v === o.v ? ' on' : '') + '" data-fa="seg" data-fn="' + n + '" data-v="' + esc(o.v) + '">' + esc(o.l) + '</button>').join('') + '</div>';
    case 'mitra': {
      const list = f.list(V);
      if (list.length > 8) return '<select class="input" data-fi="' + n + '" data-kind="text"><option value="">— Pilih mitra —</option>' + list.map(m => '<option value="' + esc(m.ID) + '"' + (v === m.ID ? ' selected' : '') + '>' + esc(m.Nama) + '</option>').join('') + '</select><div class="chips"><button type="button" class="chip-btn add" data-fa="mitra-new">' + ic('plus') + ' ' + esc(f.addLabel ? f.addLabel(V) : 'Mitra baru') + '</button></div>';
      return '<div class="chips">' + list.map(m => '<button type="button" class="chip-btn' + (v === m.ID ? ' on' : '') + '" data-fa="seg" data-fn="' + n + '" data-v="' + esc(m.ID) + '">' + (v === m.ID ? ic('check') : '') + esc(m.Nama) + '</button>').join('') + '<button type="button" class="chip-btn add" data-fa="mitra-new">' + ic('plus') + ' ' + esc(f.addLabel ? f.addLabel(V) : 'Mitra baru') + '</button></div>';
    }
    case 'select': return '<select class="input" data-fi="' + n + '" data-kind="text">' + (f.ph ? '<option value="">' + esc(f.ph) + '</option>' : '') + f.opts(V).map(o => '<option value="' + esc(o.v) + '"' + (String(v) === String(o.v) ? ' selected' : '') + '>' + esc(o.l) + '</option>').join('') + '</select>';
    case 'money': return '<div class="input-group' + (f.big ? ' big' : '') + '"><span class="pre">Rp</span><input class="input money" inputmode="numeric" autocomplete="off" data-fi="' + n + '" data-kind="money" value="' + esc(fmtInput(v, 0)) + '" placeholder="0"></div>';
    case 'num': return '<div class="input-group"><input class="input money" inputmode="decimal" autocomplete="off" data-fi="' + n + '" data-kind="num" data-dec="' + (f.dec || 0) + '" value="' + esc(fmtInput(v, f.dec)) + '" placeholder="0"><span class="suf">' + esc(f.unit || '') + '</span></div>' +
      (f.steps ? '<div class="step-row">' + f.steps.map(s => '<button type="button" data-fa="step" data-fn="' + n + '" data-n="' + s + '">+' + s + '</button>').join('') + '<button type="button" data-fa="step" data-fn="' + n + '" data-n="0" aria-label="Kosongkan">C</button></div>' : '');
    case 'date': return '<input class="input" type="date" data-fi="' + n + '" data-kind="text" value="' + esc(v || '') + '">';
    case 'time': return '<input class="input" type="time" data-fi="' + n + '" data-kind="text" value="' + esc(v || '') + '">';
    case 'pin': return '<input class="input money" type="password" inputmode="numeric" maxlength="6" autocomplete="off" data-fi="' + n + '" data-kind="text" value="' + esc(v || '') + '" placeholder="••••••">';
    case 'textarea': return '<textarea class="input" rows="2" maxlength="300" data-fi="' + n + '" data-kind="text" placeholder="' + esc(f.ph || '') + '">' + esc(v || '') + '</textarea>';
    case 'photo': return '<button type="button" class="dz" data-fa="photo">' + photoInner(V) + '</button><input type="file" accept="image/*" hidden id="frm-file">';
    default: return '<input class="input" type="text" maxlength="' + (f.max || 60) + '" data-fi="' + n + '" data-kind="text" value="' + esc(v || '') + '" placeholder="' + esc(f.ph || '') + '" autocomplete="off">';
  }
};
function photoInner(V) {
  if (V._foto) return '<img src="' + V._foto.preview + '" alt="Pratinjau foto"><span><b>Foto siap diunggah</b><small>Ketuk untuk mengganti</small></span>';
  if (V._fotoAda && !V._hapusFoto) return '<span class="ph">' + ic('image') + '</span><span><b>Foto tersimpan di Drive</b><small>Ketuk untuk mengganti foto</small></span>';
  return '<span class="ph">' + ic('camera') + '</span><span><b>Ambil / pilih foto nota</b><small>Dikompres otomatis · opsional</small></span>';
}
const fieldHtml = (f, V) => (f.show && !f.show(V)) ? '' : '<div class="field' + (f.full ? ' full' : '') + '" data-field="' + f.name + '">' + (f.label ? '<label class="lbl">' + esc(typeof f.label === 'function' ? f.label(V) : f.label) + (f.req ? ' <span class="req">*</span>' : '') + '</label>' : '') +
  '<div data-ctl>' + fieldCtl(f, V) + '</div>' + (f.hint ? '<span class="hint" data-hint>' + f.hint(V) + '</span>' : '') + '<span class="err" role="alert"></span></div>';

function secsHtml(cfg, V) {
  return cfg.sections.map(s => {
    if (s.show && !s.show(V)) return '';
    const ttl = typeof s.title === 'function' ? s.title(V) : s.title;
    return '<div>' + (ttl ? '<div class="sec-t' + (s.n ? ' step' : '') + '">' + (s.n ? '<i class="stepn">' + s.n + '</i>' : '') + '<span>' + esc(ttl) + '</span></div>' : '') + '<div class="form-grid">' + s.fields.map(f => fieldHtml(f, V)).join('') + '</div></div>';
  }).join('');
}
function rerenderBody() {
  const b = $('.sheet-b', FRM.item.el), top = b.scrollTop;
  b.innerHTML = secsHtml(FRM.cfg, FRM.V); b.scrollTop = top; refreshIcons();
}
function openForm(cfg) {
  const V = Object.assign({}, cfg.values);
  FRM.cfg = cfg; FRM.V = V;
  if (cfg.derive) cfg.derive(V, null);
  const secs = secsHtml(cfg, V);
  const html = '<div class="sheet-h"><div class="grow"><h3 data-ftitle>' + esc(typeof cfg.title === 'function' ? cfg.title(V) : cfg.title) + '</h3>' + (cfg.sub ? '<p>' + esc(cfg.sub) + '</p>' : '') + '</div><button class="icon-btn" data-fa="close" aria-label="Tutup">' + ic('x') + '</button></div>' +
    '<div class="sheet-b">' + secs + '</div><div id="form-calc"></div><div class="sheet-f"><button class="btn btn-ghost" data-fa="close">Batal</button>' +
    (cfg.again ? '<button class="btn btn-soft" data-fa="submit" data-again="1">Simpan &amp; baru</button>' : '') +
    '<button class="btn btn-amber" data-fa="submit" id="frm-ok">' + esc(cfg.okText || 'Simpan') + '</button></div>';
  const item = openSheet(html, { lock: true, onClose: () => { if (FRM.item === item) { FRM.item = null; FRM.cfg = null; } } });
  FRM.item = item;
  const el = item.el;
  el.addEventListener('click', e => frmClick(e));
  el.addEventListener('input', e => frmInput(e));
  el.addEventListener('change', e => frmInput(e));
  el.addEventListener('change', async e => {
    if (e.target.id !== 'frm-file') return;
    const file = e.target, f = file.files && file.files[0]; if (!f) return;
    try { V._foto = await compressImage(f); V._hapusFoto = false; const dz = $('.dz', el); dz.innerHTML = photoInner(V); refreshIcons(); } catch (err) { toast('error', 'Foto gagal dibaca', 'Coba foto lain.'); }
    file.value = '';
  });
  frmRecalc(null);
  refreshIcons();
  setTimeout(() => { const f1 = $('[data-fi]:not([type="date"]):not([type="time"])', el); if (f1 && window.innerWidth > 767 && !cfg.noFocus) f1.focus(); }, 280);
}
function frmClick(e) {
  const t = e.target.closest('[data-fa]'); if (!t || !FRM.cfg) return;
  const a = t.dataset.fa, V = FRM.V, cfg = FRM.cfg, el = FRM.item.el;
  if (a === 'close') return popLayer(FRM.item);
  if (a === 'submit') return frmSubmit(t.dataset.again === '1');
  if (a === 'seg') {
    const n = t.dataset.fn, f = findField(n);
    V[n] = (f && f.type === 'mitra' && V[n] === t.dataset.v) ? '' : t.dataset.v;
    if (cfg.rebuildOn && cfg.rebuildOn.indexOf(n) >= 0) { if (cfg.onChange) cfg.onChange(V, n); rerenderBody(); frmRecalc(n); return; }
    rerenderField(n);
    (cfg.dependents && cfg.dependents[n] || []).forEach(rerenderField);
    frmRecalc(n); return;
  }
  if (a === 'step') {
    const n = t.dataset.fn, k = Number(t.dataset.n);
    V[n] = k === 0 ? '' : (Number(V[n]) || 0) + k; syncInput(n); frmRecalc(n); return;
  }
  if (a === 'photo') { const fi = $('#frm-file', el); if (V._fotoAda && !V._foto && !V._hapusFoto && e.shiftKey) { V._hapusFoto = true; } fi.click(); return; }
  if (a === 'setv') { V[t.dataset.fn] = Number(t.dataset.v); syncInput(t.dataset.fn); frmRecalc(t.dataset.fn); return; }
  if (a === 'toggle') { V[t.dataset.fn] = !V[t.dataset.fn]; rerenderBody(); return; }
  if (a === 'mitra-new') return mitraQuickAdd();
  if (a === 'foto-hapus') { V._foto = null; V._hapusFoto = true; $('.dz', el).innerHTML = photoInner(V); refreshIcons(); }
}
function findField(n) { for (const s of FRM.cfg.sections) for (const f of s.fields) if (f.name === n) return f; return null; }
function rerenderField(n) {
  const f = findField(n); if (!f || !FRM.item) return;
  const box = $('[data-field="' + n + '"]', FRM.item.el); if (!box) return;
  const ctl = $('[data-ctl]', box); ctl.innerHTML = fieldCtl(f, FRM.V);
  const h = $('[data-hint]', box); if (h && f.hint) h.innerHTML = f.hint(FRM.V);
  refreshIcons();
}
function syncInput(n) {
  const f = findField(n), inp = $('[data-fi="' + n + '"]', FRM.item.el); if (!inp || !f) return;
  inp.value = fmtInput(FRM.V[n], f.dec || 0);
}
function frmInput(e) {
  const t = e.target.closest('[data-fi]'); if (!t || !FRM.cfg) return;
  const n = t.dataset.fi, k = t.dataset.kind, V = FRM.V;
  if (k === 'money') { liveFmt(t, 0); V[n] = parseNum(t.value); }
  else if (k === 'num') { liveFmt(t, Number(t.dataset.dec) || 0); V[n] = parseNum(t.value); }
  else V[n] = t.value;
  if (FRM.cfg.touched && FRM.cfg.touched[n]) V[FRM.cfg.touched[n]] = false;
  const box = t.closest('.field'); if (box) box.classList.remove('invalid');
  if (e.type === 'change' && t.tagName === 'SELECT' && FRM.cfg.rebuildOn && FRM.cfg.rebuildOn.indexOf(n) >= 0) { if (FRM.cfg.onChange) FRM.cfg.onChange(V, n); rerenderBody(); }
  if (e.type === 'change' && t.tagName === 'SELECT' && FRM.cfg.dependents && FRM.cfg.dependents[n]) FRM.cfg.dependents[n].forEach(rerenderField);
  frmRecalc(n);
}
function frmRecalc(changed) {
  const cfg = FRM.cfg, V = FRM.V; if (!cfg) return;
  if (typeof cfg.title === 'function') { const h = $('[data-ftitle]', FRM.item.el); if (h) h.textContent = cfg.title(V); }
  if (cfg.derive) { const upd = cfg.derive(V, changed) || []; upd.forEach(syncInput); }
  const c = $('#form-calc', FRM.item.el); if (c && cfg.calc) { c.innerHTML = cfg.calc(V); refreshIcons(); }
  (cfg.hints || []).forEach(n => { const f = findField(n); const box = $('[data-field="' + n + '"] [data-hint]', FRM.item.el); if (f && box && f.hint) box.innerHTML = f.hint(V); });
}
function frmErrors(errs) {
  const el = FRM.item.el; $$('.field.invalid', el).forEach(x => x.classList.remove('invalid'));
  let firstBox = null;
  Object.keys(errs).forEach(n => { const box = $('[data-field="' + n + '"]', el); if (box) { box.classList.add('invalid'); $('.err', box).textContent = errs[n]; if (!firstBox) firstBox = box; } });
  if (firstBox) { firstBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); const i = $('[data-fi]', firstBox); if (i) setTimeout(() => i.focus({ preventScroll: true }), 250); }
}
async function frmSubmit(again) {
  const cfg = FRM.cfg, V = FRM.V; if (!cfg) return;
  const errs = cfg.validate ? cfg.validate(V) : {};
  if (Object.keys(errs).length) { frmErrors(errs); toast('warning', 'Periksa isian', 'Ada kolom yang belum valid.'); return; }
  const ok = $('#frm-ok', FRM.item.el); ok.disabled = true;
  const item = FRM.item;
  let res;
  try { res = await cfg.submit(V, again); } catch (e) { res = { error: e.message }; }
  ok.disabled = false;
  if (res && res.error) { toast('error', 'Gagal menyimpan', res.error); return; }
  popLayer(item);
  if (again && cfg.reopen) setTimeout(cfg.reopen, 260);
}
function mitraQuickAdd() {
  const V = FRM.V, tipeMitra = V.Tipe === 'Jual' ? 'Pembeli' : 'Supplier';
  const item = openModal('<h3>Mitra baru</h3><div class="m-body"><div class="field"><label class="lbl">Nama mitra <span class="req">*</span></label><input class="input" id="mq-nama" maxlength="60" placeholder="mis. Pak Syamsul (Petani)" autocomplete="off"><span class="err"></span></div>' +
    '<div class="field"><label class="lbl">Kontak (opsional)</label><input class="input" id="mq-kontak" maxlength="40" inputmode="tel" placeholder="08xx…"></div></div>' +
    '<div class="m-actions"><button class="btn btn-ghost" data-r="0">Batal</button><button class="btn btn-primary" data-r="1">Tambah</button></div>', { lock: true });
  setTimeout(() => $('#mq-nama', item.el).focus(), 120);
  item.el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    if (b.dataset.r === '0') return popLayer(item);
    const nama = $('#mq-nama', item.el).value.trim();
    if (!nama) { const f = $('#mq-nama', item.el).closest('.field'); f.classList.add('invalid'); $('.err', f).textContent = 'Nama wajib diisi.'; return; }
    if (S.db.mitra.some(m => m.Nama.toLowerCase() === nama.toLowerCase())) { toast('warning', 'Sudah ada', 'Mitra dengan nama itu sudah terdaftar.'); return; }
    const rec = { ID: newId('M'), Nama: nama, Tipe: tipeMitra, Kontak: $('#mq-kontak', item.el).value.trim(), Catatan: '', Aktif: true };
    enqueue('simpan', { tabel: 'mitra', rec, owner: S.me.id }, Object.assign({ DibuatPada: new Date().toISOString(), DiubahPada: '' }, rec));
    popLayer(item);
    if (FRM.item) { FRM.V.MitraID = rec.ID; rerenderField('MitraID'); frmRecalc('MitraID'); }
  });
}

/* ------------------------------ Definisi form ------------------------------ */
const metodeOpts = () => setList('METODE_BAYAR').map(m => ({ v: m, l: m }));
const mitraList = tipe => V => S.db.mitra.filter(m => m.Aktif !== false && (m.Tipe === 'Keduanya' || (V[tipe || 'Tipe'] === 'Jual' ? m.Tipe === 'Pembeli' : m.Tipe === 'Supplier')));
function calcSawit(v) {
  const h = Number(v.HargaKg) || 0, amjb = Number(v.Bruto) || 0;
  if (v.Tipe === 'Jual') {
    const pks = Number(v.BeratPKS) || 0, sel = r2(amjb - pks);   // + = penyusutan, − = penambahan
    return { kasar: amjb, potKg: sel, persen: amjb ? r2(sel / amjb * 100) : 0, netto: pks, total: Math.round(pks * h) };
  }
  return { kasar: amjb, potKg: 0, persen: 0, netto: amjb, total: Math.round(amjb * h) };
}
function ownerFields(old) { return { DicatatOleh: old ? old.DicatatOleh : S.me.id, DibuatPada: old ? old.DibuatPada : new Date().toISOString(), DiubahPada: new Date().toISOString() }; }
function fotoPayload(V) { return { foto: V._foto ? { data: V._foto.data, mime: V._foto.mime } : undefined, hapusFoto: !!V._hapusFoto }; }
function calcPanel(total, dibayar, rows, kayu) {
  const sisa = total - (Number(dibayar) || 0);
  return '<div class="totbar' + (kayu ? ' kayu' : '') + '"><div class="tb-l"><small>Total transaksi</small><b class="num"><i>Rp</i>' + nf0.format(total) + '</b></div><div class="tb-r">' +
    rows.map(r => '<span>' + r[0] + ' <b class="num">' + r[1] + '</b></span>').join('') +
    (total ? (sisa > 0 ? '<span class="bad">' + ic('clock') + 'Sisa ' + rp(sisa) + '</span>' : '<span class="ok">' + ic('circle-check') + 'Lunas</span>') : '<span>Isi berat &amp; harga untuk melihat total</span>') + '</div></div>';
}
const WHEN = { name: '_when', type: 'when', full: true, show: V => !V._ubahTgl };
const TGLF = [{ name: 'Tanggal', label: 'Tanggal', req: true, type: 'date', show: V => !!V._ubahTgl }, { name: 'Waktu', label: 'Waktu', type: 'time', show: V => !!V._ubahTgl }];
const EXTRA = (ph) => [{ name: '_more', type: 'more', full: true, show: V => !V._extra }, { name: 'Foto', type: 'photo', full: true, show: V => !!V._extra }, { name: 'Catatan', label: 'Catatan', type: 'textarea', full: true, ph: ph, show: V => !!V._extra }];
function payFields(metodeFilter) {
  return [{ name: '_pay', type: 'pay', full: true },
    { name: 'Dibayar', label: V => V.Tipe === 'Jual' ? 'Berapa yang sudah diterima?' : 'Berapa yang sudah dibayar?', type: 'money', big: true, full: true, show: V => V._pay === 'sebagian' },
    { name: 'Metode', label: 'Dibayar lewat', type: 'chips', full: true, opts: metodeOpts().filter(m => m.v !== 'Tempo'), show: V => V._pay !== 'utang' }];
}
function payInit(old) { return old ? (old.Sisa <= 0 ? 'lunas' : old.Dibayar > 0 ? 'sebagian' : 'utang') : 'lunas'; }
function derivePay(calcTotal) {
  return V => {
    const t = calcTotal(V); let nv = Number(V.Dibayar) || 0;
    if (V._pay === 'lunas') nv = t; else if (V._pay === 'utang') nv = 0; else if (nv > t) nv = t;
    if (nv !== V.Dibayar) { V.Dibayar = nv; return ['Dibayar']; }
    return [];
  };
}
function payErrors(V, total, e) {
  if (V._pay === 'sebagian' && !(Number(V.Dibayar) > 0 && Number(V.Dibayar) < total)) e.Dibayar = 'Isi jumlah yang sudah dibayar (kurang dari total).';
}
const payMetode = V => V._pay === 'utang' ? (setList('METODE_BAYAR').indexOf('Tempo') >= 0 ? 'Tempo' : '') : (V.Metode && V.Metode !== 'Tempo' ? V.Metode : (setList('METODE_BAYAR').filter(m => m !== 'Tempo')[0] || ''));
function sawitForm(old, preset) {
  const edit = !!old;
  const values = old ? { Tanggal: old.Tanggal, Waktu: old.Waktu, Komoditas: old.Komoditas, Tipe: old.Tipe, MitraID: old.MitraID, NamaManual: old.MitraID ? '' : (old.MitraNama || ''), NoDO: old.NoDO || '',
      Bruto: old.Tipe === 'Jual' ? old.Bruto : old.Netto, BeratPKS: old.Tipe === 'Jual' ? old.Netto : '', HargaKg: old.HargaKg, Metode: old.Metode || '', Dibayar: old.Dibayar, Catatan: old.Catatan || '', _pay: payInit(old), _extra: !!(old.Catatan || old.FotoID), _fotoAda: !!old.FotoID }
    : Object.assign({ Tanggal: todayStr(), Waktu: nowHM(), Komoditas: 'TBS', Tipe: 'Beli', MitraID: '', NamaManual: '', NoDO: '', Bruto: '', BeratPKS: '', HargaKg: hargaAcuan('TBS', 'Beli', todayStr()) || '', Metode: '', Dibayar: 0, Catatan: '', _pay: 'lunas' }, preset || {});
  if (!edit && preset && preset.Tipe && !preset.HargaKg) values.HargaKg = hargaAcuan(values.Komoditas, values.Tipe, values.Tanggal) || '';
  if (!values.Metode || values.Metode === 'Tempo') values.Metode = setList('METODE_BAYAR').filter(m => m !== 'Tempo')[0] || '';
  const jual = V => V.Tipe === 'Jual';
  const hargaHint = V => { const lp = hargaAcuan(V.Komoditas, V.Tipe, V.Tanggal); return lp ? 'Harga ' + esc(V.Komoditas) + (V.Tipe === 'Jual' ? ' PKS' : '') + ': <button type="button" class="link-btn" data-fa="setv" data-fn="HargaKg" data-v="' + lp + '">' + rp(lp) + '/Kg · pakai harga ini</button>' : ''; };
  openForm({
    title: V => edit ? 'Ubah Transaksi ' + V.Komoditas : (V.Tipe === 'Jual' ? 'Jual ' + V.Komoditas + ' ke PKS' : 'Beli ' + V.Komoditas), sub: edit ? old.NoTiket : 'Isi 4 langkah singkat di bawah', values, again: !edit, okText: edit ? 'Simpan Perubahan' : 'Simpan',
    rebuildOn: ['Tipe', 'Komoditas', '_pay'], hints: ['HargaKg', 'Dibayar'],
    onChange: (V, n) => { if (n === 'Tipe') { V.MitraID = ''; V.NamaManual = ''; } },
    sections: [
      { n: 1, title: 'Mau catat apa?', fields: [
        { name: 'Tipe', type: 'bigopts', full: true, opts: [{ v: 'Beli', l: 'Beli sawit', s: 'Dari petani / pemasok', i: 'arrow-down-right' }, { v: 'Jual', l: 'Jual sawit', s: 'Ke pabrik (PKS)', i: 'arrow-up-right' }] },
        { name: 'Komoditas', type: 'bigopts', full: true, opts: [{ v: 'TBS', l: 'TBS', s: 'Buah segar', i: 'sprout' }, { v: 'Brondol', l: 'Brondol', s: 'Buah lepas', i: 'leaf' }] }] },
      { n: 2, title: V => jual(V) ? 'Dijual ke PKS mana?' : 'Beli dari siapa? (ketik nama, boleh kosong)', fields: [
        { name: 'MitraID', label: '', req: true, type: 'mitra', full: true, list: mitraList('Tipe'), addLabel: V => jual(V) ? 'PKS baru' : 'Pemasok baru', show: V => jual(V) || !!V.MitraID },
        { name: 'NamaManual', label: 'Nama penjual (boleh dikosongkan)', type: 'text', full: true, max: 60, ph: 'mis. Pak Samsul', show: V => !jual(V) && !V.MitraID },
        WHEN, TGLF[0], TGLF[1],
        { name: 'NoDO', label: 'No. DO / slip PKS (boleh kosong)', type: 'text', full: true, max: 40, ph: 'mis. DO-PKS-7712', show: jual }] },
      { n: 3, title: 'Berat & harga', fields: [
        { name: 'Bruto', label: V => jual(V) ? 'Timbangan ' + V.Komoditas + ' kita (AMJB)' : 'Berat ' + V.Komoditas, req: true, type: 'num', unit: 'Kg', dec: 2, steps: [100, 500], hint: V => jual(V) ? 'Hasil timbangan ' + V.Komoditas + ' di tempat kita' : 'Berat bersih ' + V.Komoditas + ' yang dibeli (hasil timbangan)' },
        { name: 'BeratPKS', label: V => 'Timbangan ' + V.Komoditas + ' PKS', req: true, type: 'num', unit: 'Kg', dec: 2, steps: [100, 500], show: jual, hint: () => 'Hasil timbangan di PKS — ini yang dibayar' },
        { name: 'HargaKg', label: V => jual(V) ? 'Harga ' + V.Komoditas + ' PKS per Kg' : 'Harga beli ' + V.Komoditas + ' per Kg', req: true, type: 'money', big: true, hint: hargaHint, full: true }] },
      { n: 4, title: 'Pembayaran', fields: payFields() },
      { fields: EXTRA('Nama sopir, nomor polisi, kualitas, dll.') }
    ],
    derive: (V, changed) => {
      const upd = [];
      if (!edit && (changed === 'Komoditas' || changed === 'Tipe' || changed === 'Tanggal')) { const h = hargaAcuan(V.Komoditas, V.Tipe, V.Tanggal); V.HargaKg = h || ''; upd.push('HargaKg'); }
      return upd.concat(derivePay(v => calcSawit(v).total)(V));
    },
    calc: V => {
      const c = calcSawit(V);
      if (!jual(V)) return calcPanel(c.total, V.Dibayar, [['Berat', num(c.netto, 2) + ' Kg']]);
      const sel = c.potKg;
      return calcPanel(c.total, V.Dibayar, [['Dibayar PKS', num(c.netto, 2) + ' Kg'], [sel < 0 ? 'Penambahan' : 'Penyusutan', (sel < 0 ? '+' : sel > 0 ? '−' : '') + num(Math.abs(sel), 2) + ' Kg (' + nf2.format(Math.abs(c.persen)) + '%)']]);
    },
    validate: V => {
      const e = {}, c = calcSawit(V);
      if (jual(V) && !V.MitraID) e.MitraID = 'Pilih PKS, atau tambah PKS baru.';
      else if (!jual(V) && !V.MitraID && V._pay !== 'lunas') e.NamaManual = 'Tanpa nama pemasok terdaftar, pembayaran harus lunas.';
      if (!(Number(V.Bruto) > 0)) e.Bruto = jual(V) ? 'Isi hasil timbangan kita.' : 'Isi berat ' + V.Komoditas + '.';
      if (jual(V) && !(Number(V.BeratPKS) > 0)) e.BeratPKS = 'Isi hasil timbangan PKS.';
      if (!(Number(V.HargaKg) > 0)) e.HargaKg = 'Isi harga per Kg.';
      payErrors(V, c.total, e);
      return e;
    },
    submit: V => {
      const rec = { ID: edit ? old.ID : newId('S'), Tanggal: V.Tanggal, Waktu: V.Waktu || nowHM(), NoDO: jual(V) ? String(V.NoDO || '').trim() : '', Komoditas: V.Komoditas, Tipe: V.Tipe, MitraID: V.MitraID, NamaManual: (!jual(V) && !V.MitraID) ? String(V.NamaManual || '').trim() : '', Bruto: Number(V.Bruto), BeratPKS: jual(V) ? Number(V.BeratPKS) : 0, HargaKg: Number(V.HargaKg), Dibayar: Math.round(Number(V.Dibayar) || 0), Metode: payMetode(V), Catatan: String(V.Catatan || '').trim() };
      const c = calcSawit(rec), m = mitraById(rec.MitraID), dibayar = Math.min(c.total, rec.Dibayar);
      const local = Object.assign({}, old || {}, rec, { Tarra: 0, NoTiket: edit ? old.NoTiket : nextNo('sawit', 'NoTiket', 'TK', rec.Tanggal), MitraNama: m ? m.Nama : (rec.NamaManual || ''), NettoKasar: c.kasar, PotonganPersen: c.persen, PotonganKg: c.potKg, Netto: c.netto, Total: c.total, Dibayar: dibayar, Sisa: c.total - dibayar, StatusBayar: statusOf(c.total, dibayar), FotoID: old ? old.FotoID : '', _q: 1 }, ownerFields(old));
      delete local.BeratPKS; delete local.NamaManual;
      FRM.lastTipe = V.Tipe;
      enqueue('simpan', Object.assign({ tabel: 'sawit', rec, owner: S.me.id }, fotoPayload(V)), local);
      toast('success', edit ? 'Perubahan disimpan' : 'Transaksi tersimpan', local.NoTiket + ' · ' + rp(c.total));
    },
    reopen: () => sawitForm(null, { Komoditas: values.Komoditas, Tipe: FRM.lastTipe || values.Tipe })
  });
}
function kayuForm(old, preset) {
  const edit = !!old;
  const values = old ? { Tanggal: old.Tanggal, Waktu: old.Waktu, Tipe: old.Tipe, MitraID: old.MitraID, NamaManual: old.MitraID ? '' : (old.MitraNama || ''), JenisKayu: old.JenisKayu, Satuan: old.Satuan, Volume: old.Volume, HargaSatuan: old.HargaSatuan, Metode: old.Metode || '', Dibayar: old.Dibayar, Catatan: old.Catatan || '', _pay: payInit(old), _extra: !!(old.Catatan || old.FotoID), _fotoAda: !!old.FotoID }
    : Object.assign({ Tanggal: todayStr(), Waktu: nowHM(), Tipe: 'Beli', MitraID: '', NamaManual: '', JenisKayu: '', Satuan: 'm3', Volume: '', HargaSatuan: '', Metode: '', Dibayar: 0, Catatan: '', _pay: 'lunas' }, preset || {});
  if (!values.Metode || values.Metode === 'Tempo') values.Metode = setList('METODE_BAYAR').filter(m => m !== 'Tempo')[0] || '';
  const tot = v => Math.round((Number(v.Volume) || 0) * (Number(v.HargaSatuan) || 0));
  const jual = V => V.Tipe === 'Jual', sat = V => V.Satuan === 'm3' ? 'm³' : 'batang';
  openForm({
    title: V => edit ? 'Ubah Transaksi Kayu' : (V.Tipe === 'Jual' ? 'Jual Kayu' : 'Beli Kayu'), sub: edit ? old.NoNota : 'Isi 4 langkah singkat di bawah', values, again: !edit, okText: edit ? 'Simpan Perubahan' : 'Simpan',
    rebuildOn: ['Tipe', 'Satuan', '_pay', 'HK'], hints: ['Dibayar'],
    onChange: (V, n) => {
      if (n === 'Tipe') { V.MitraID = ''; V.NamaManual = ''; }
      if (n === 'HK' || (n === 'Tipe' && V.HK)) { const h = (S.db.hargakayu || []).find(x => x.ID === V.HK); if (h) { if (n === 'HK') { V.Satuan = h.Satuan; V.JenisKayu = h.Nama; } const p = V.Tipe === 'Jual' ? h.HargaJual : h.HargaBeli; if (p > 0) V.HargaSatuan = p; } }
    },
    sections: [
      { n: 1, title: 'Mau catat apa?', fields: [{ name: 'Tipe', type: 'bigopts', full: true, opts: [{ v: 'Beli', l: 'Beli kayu', s: 'Dari pemasok', i: 'arrow-down-right', tone: 'kayu' }, { v: 'Jual', l: 'Jual kayu', s: 'Ke pembeli', i: 'arrow-up-right', tone: 'kayu' }] }] },
      { n: 2, title: V => jual(V) ? 'Dijual ke siapa? (ketik nama)' : 'Beli dari siapa? (ketik nama)', fields: [
        { name: 'MitraID', label: '', type: 'mitra', full: true, list: mitraList('Tipe'), addLabel: V => jual(V) ? 'Pembeli baru' : 'Pemasok baru', show: V => !!V.MitraID },
        { name: 'NamaManual', label: V => jual(V) ? 'Nama pembeli (boleh dikosongkan)' : 'Nama pemasok (boleh dikosongkan)', type: 'text', full: true, max: 60, ph: 'mis. Pak Budi / CV Maju', show: V => !V.MitraID }, WHEN, TGLF[0], TGLF[1]] },
      { n: 3, title: 'Jenis, jumlah & harga', fields: [
        { name: 'HK', label: 'Pilih dari daftar harga kayu', type: 'select', full: true, show: () => (S.db.hargakayu || []).length > 0, opts: () => [{ v: '', l: '— isi manual / pilih kayu —' }].concat((S.db.hargakayu || []).slice().sort((a, b) => a.Nama.localeCompare(b.Nama)).map(h => ({ v: h.ID, l: h.Nama + (h.Jenis ? ' · ' + h.Jenis : '') + (h.Ukuran ? ' · ' + h.Ukuran : '') }))) },
        { name: 'Satuan', label: 'Dihitung dalam', type: 'seg', full: true, opts: [{ v: 'm3', l: 'Kubik (m³)' }, { v: 'batang', l: 'Batang' }] },
        { name: 'Volume', label: V => V.Satuan === 'm3' ? 'Jumlah kubik' : 'Jumlah batang', req: true, type: 'num', unit: '', dec: 2 },
        { name: 'HargaSatuan', label: V => 'Harga per ' + (V.Satuan === 'm3' ? 'm³' : 'batang'), req: true, type: 'money', big: true }] },
      { n: 4, title: 'Pembayaran', fields: payFields() },
      { fields: EXTRA('Diameter, panjang, grade, truk…') }
    ],
    derive: derivePay(tot),
    calc: V => calcPanel(tot(V), V.Dibayar, [['Jumlah', num(V.Volume, 2) + ' ' + sat(V)]], true),
    validate: V => {
      const e = {};
      if (!V.MitraID && V._pay !== 'lunas') e.NamaManual = 'Tanpa nama terdaftar, pembayaran harus lunas.';
      if (!(Number(V.Volume) > 0)) e.Volume = 'Isi jumlah kayu.';
      if (!(Number(V.HargaSatuan) > 0)) e.HargaSatuan = 'Isi harga.';
      payErrors(V, tot(V), e);
      return e;
    },
    submit: V => {
      const rec = { ID: edit ? old.ID : newId('K'), Tanggal: V.Tanggal, Waktu: V.Waktu || nowHM(), Tipe: V.Tipe, MitraID: V.MitraID, NamaManual: !V.MitraID ? String(V.NamaManual || '').trim() : '', JenisKayu: V.JenisKayu || '', Satuan: V.Satuan, Volume: Number(V.Volume), HargaSatuan: Number(V.HargaSatuan), Dibayar: Math.round(Number(V.Dibayar) || 0), Metode: payMetode(V), Catatan: String(V.Catatan || '').trim() };
      const total = tot(rec), dibayar = Math.min(total, rec.Dibayar), m = mitraById(rec.MitraID);
      const local = Object.assign({}, old || {}, rec, { NoNota: edit ? old.NoNota : nextNo('kayu', 'NoNota', 'KY', rec.Tanggal), MitraNama: m ? m.Nama : (rec.NamaManual || ''), Total: total, Dibayar: dibayar, Sisa: total - dibayar, StatusBayar: statusOf(total, dibayar), FotoID: old ? old.FotoID : '', _q: 1 }, ownerFields(old));
      delete local.NamaManual; FRM.lastTipe = V.Tipe;
      enqueue('simpan', Object.assign({ tabel: 'kayu', rec, owner: S.me.id }, fotoPayload(V)), local);
      toast('success', edit ? 'Perubahan disimpan' : 'Transaksi tersimpan', local.NoNota + ' · ' + rp(total));
    },
    reopen: () => kayuForm(null, { Tipe: FRM.lastTipe || values.Tipe })
  });
}
function biayaForm(old) {
  const edit = !!old;
  const values = old ? { Tanggal: old.Tanggal, Usaha: old.Usaha, Kategori: old.Kategori, Nominal: old.Nominal, Keterangan: old.Keterangan || '', _fotoAda: !!old.FotoID } : { Tanggal: todayStr(), Usaha: 'Sawit', Kategori: setList('KAT_BIAYA')[0] || '', Nominal: '', Keterangan: '' };
  openForm({
    title: edit ? 'Ubah Biaya' : 'Catat Biaya Operasional', sub: 'BBM, upah, angkutan, servis, dll.', values, again: !edit, okText: edit ? 'Simpan Perubahan' : 'Simpan Biaya',
    sections: [{ fields: [
      { name: 'Usaha', label: 'Dibebankan ke usaha', type: 'seg', full: true, opts: [{ v: 'Sawit', l: 'Sawit' }, { v: 'Kayu', l: 'Kayu' }, { v: 'Umum', l: 'Umum' }] },
      WHEN, TGLF[0],
      { name: 'Kategori', label: 'Kategori', req: true, type: 'select', opts: () => setList('KAT_BIAYA').concat(old && setList('KAT_BIAYA').indexOf(old.Kategori) < 0 ? [old.Kategori] : []).map(x => ({ v: x, l: x })) },
      { name: 'Nominal', label: 'Nominal', req: true, type: 'money', big: true, full: true },
      { name: 'Keterangan', label: 'Keterangan', type: 'text', full: true, max: 300, ph: 'mis. Solar truk BM 9482 QX' }, { name: 'Foto', type: 'photo', full: true }] }],
    validate: V => { const e = {}; if (!/^\d{4}-\d{2}-\d{2}$/.test(V.Tanggal || '')) e.Tanggal = 'Tanggal wajib diisi.'; if (!V.Kategori) e.Kategori = 'Pilih kategori.'; if (!(Number(V.Nominal) > 0)) e.Nominal = 'Isi nominal biaya.'; return e; },
    submit: V => {
      const rec = { ID: edit ? old.ID : newId('B'), Tanggal: V.Tanggal, Usaha: V.Usaha, Kategori: V.Kategori, Nominal: Math.round(Number(V.Nominal)), Keterangan: String(V.Keterangan || '').trim() };
      enqueue('simpan', Object.assign({ tabel: 'biaya', rec, owner: S.me.id }, fotoPayload(V)), Object.assign({}, old || {}, rec, { FotoID: old ? old.FotoID : '', _q: 1 }, ownerFields(old)));
      toast('success', edit ? 'Perubahan disimpan' : 'Biaya tercatat', rec.Kategori + ' · ' + rp(rec.Nominal));
    },
    reopen: () => biayaForm(null)
  });
}
function modalForm(old) {
  const edit = !!old;
  const values = old ? { Usaha: old.Usaha, Tanggal: old.Tanggal, Jenis: old.Jenis, Nominal: old.Nominal, Sumber: old.Sumber || '', Keterangan: old.Keterangan || '' } : { Usaha: 'Sawit', Tanggal: todayStr(), Jenis: 'Tambah', Nominal: '', Sumber: 'Saldo tabungan', Keterangan: '' };
  openForm({
    title: edit ? 'Ubah Modal Usaha' : 'Modal Usaha', sub: 'Transfer dari saldo pribadi ke usaha, atau tarik kembali.', values, again: !edit, okText: edit ? 'Simpan Perubahan' : 'Simpan',
    sections: [{ fields: [
      { name: 'Usaha', label: 'Untuk usaha', type: 'seg', full: true, opts: [{ v: 'Sawit', l: 'Sawit' }, { v: 'Kayu', l: 'Kayu' }] },
      { name: 'Jenis', label: 'Jenis', type: 'seg', full: true, opts: [{ v: 'Tambah', l: 'Tambah modal' }, { v: 'Tarik', l: 'Tarik modal' }] },
      WHEN, TGLF[0],
      { name: 'Nominal', label: 'Jumlah', req: true, type: 'money', big: true, full: true },
      { name: 'Sumber', label: 'Sumber / tujuan dana', type: 'text', full: true, max: 60, ph: 'mis. Saldo tabungan' },
      { name: 'Keterangan', label: 'Catatan', type: 'text', full: true, max: 300, ph: 'Opsional' }] }],
    validate: V => { const e = {}; if (!/^\d{4}-\d{2}-\d{2}$/.test(V.Tanggal || '')) e.Tanggal = 'Tanggal wajib diisi.'; if (!(Number(V.Nominal) > 0)) e.Nominal = 'Isi jumlah.'; return e; },
    submit: V => {
      const rec = { ID: edit ? old.ID : newId('D'), Tanggal: V.Tanggal, Usaha: V.Usaha === 'Kayu' ? 'Kayu' : 'Sawit', Jenis: V.Jenis === 'Tarik' ? 'Tarik' : 'Tambah', Nominal: Math.round(Number(V.Nominal)), Sumber: String(V.Sumber || '').trim(), Keterangan: String(V.Keterangan || '').trim() };
      enqueue('simpan', { tabel: 'modal', rec, owner: S.me.id }, Object.assign({}, old || {}, rec, { _q: 1 }, ownerFields(old)));
      toast('success', edit ? 'Perubahan disimpan' : (rec.Jenis === 'Tarik' ? 'Modal ditarik ke saldo' : 'Modal usaha ' + rec.Usaha.toLowerCase() + ' ditambah'), rp(rec.Nominal));
    },
    reopen: () => modalForm(null)
  });
}
function pribadiForm(old, jenis) {
  const edit = !!old;
  const values = old ? { Tanggal: old.Tanggal, Jenis: old.Jenis, Kategori: old.Kategori, Nominal: old.Nominal, Keterangan: old.Keterangan || '' } : { Tanggal: todayStr(), Jenis: jenis || 'Pengeluaran', Kategori: '', Nominal: '', Keterangan: '' };
  const kats = V => (V.Jenis === 'Pemasukan' ? setList('KAT_PRIBADI_MASUK') : setList('KAT_PRIBADI_KELUAR'));
  if (!values.Kategori) values.Kategori = kats(values)[0] || '';
  openForm({
    title: edit ? 'Ubah Catatan Pribadi' : 'Catat Keuangan Pribadi', sub: 'Dapat dilihat oleh kedua pengguna', values, again: !edit, okText: edit ? 'Simpan Perubahan' : 'Simpan',
    dependents: { Jenis: ['Kategori'] },
    sections: [{ fields: [
      { name: 'Jenis', type: 'seg', full: true, cls: '', opts: [{ v: 'Pemasukan', l: 'Pemasukan', i: 'arrow-down-right' }, { v: 'Pengeluaran', l: 'Pengeluaran', i: 'arrow-up-right' }] },
      WHEN, TGLF[0],
      { name: 'Kategori', label: 'Kategori', req: true, type: 'select', opts: V => { const l = kats(V); if (V.Kategori && l.indexOf(V.Kategori) < 0) { if (old && V.Kategori === old.Kategori) l.push(V.Kategori); else V.Kategori = l[0] || ''; } return l.map(x => ({ v: x, l: x })); } },
      { name: 'Nominal', label: 'Nominal', req: true, type: 'money', big: true, full: true }, { name: 'Keterangan', label: 'Keterangan', type: 'text', full: true, max: 300 }] }],
    validate: V => { const e = {}; if (!/^\d{4}-\d{2}-\d{2}$/.test(V.Tanggal || '')) e.Tanggal = 'Tanggal wajib diisi.'; if (!(Number(V.Nominal) > 0)) e.Nominal = 'Isi nominal.'; return e; },
    submit: V => {
      const rec = { ID: edit ? old.ID : newId('P'), Tanggal: V.Tanggal, Jenis: V.Jenis, Kategori: V.Kategori, Nominal: Math.round(Number(V.Nominal)), Keterangan: String(V.Keterangan || '').trim() };
      enqueue('simpan', { tabel: 'pribadi', rec, owner: S.me.id }, Object.assign({}, old || {}, rec, { Pemilik: old ? old.Pemilik : S.me.id, DibuatPada: old ? old.DibuatPada : new Date().toISOString(), DiubahPada: new Date().toISOString(), _q: 1 }));
      toast('success', edit ? 'Perubahan disimpan' : 'Tercatat', rec.Kategori + ' · ' + rp(rec.Nominal));
    },
    reopen: () => pribadiForm(null, FRM.lastJenis)
  });
}
function mitraForm(old) {
  const edit = !!old;
  const values = old ? { Nama: old.Nama, Tipe: old.Tipe, Kontak: old.Kontak || '', Catatan: old.Catatan || '', Aktif: old.Aktif === false ? 'n' : 'y' } : { Nama: '', Tipe: 'Supplier', Kontak: '', Catatan: '', Aktif: 'y' };
  openForm({
    title: edit ? 'Ubah Mitra' : 'Tambah Mitra', sub: 'Pemasok (petani, poktan) atau pembeli (PKS, pengepul kayu)', values, okText: edit ? 'Simpan Perubahan' : 'Simpan Mitra',
    sections: [{ fields: [
      { name: 'Nama', label: 'Nama mitra', req: true, type: 'text', full: true, max: 60 },
      { name: 'Tipe', label: 'Tipe', type: 'seg', full: true, opts: [{ v: 'Supplier', l: 'Supplier' }, { v: 'Pembeli', l: 'Pembeli' }, { v: 'Keduanya', l: 'Keduanya' }] },
      { name: 'Kontak', label: 'Kontak', type: 'text', max: 40, ph: '08xx…' }].concat(edit ? [{ name: 'Aktif', label: 'Status', type: 'seg', opts: [{ v: 'y', l: 'Aktif' }, { v: 'n', l: 'Nonaktif' }] }] : []).concat([{ name: 'Catatan', label: 'Catatan', type: 'textarea', full: true }]) }],
    validate: V => { const e = {}; const n = String(V.Nama || '').trim(); if (!n) e.Nama = 'Nama wajib diisi.'; else if (S.db.mitra.some(m => m.ID !== (old && old.ID) && m.Nama.toLowerCase() === n.toLowerCase())) e.Nama = 'Nama sudah dipakai mitra lain.'; return e; },
    submit: V => {
      const rec = { ID: edit ? old.ID : newId('M'), Nama: String(V.Nama).trim(), Tipe: V.Tipe, Kontak: String(V.Kontak || '').trim(), Catatan: String(V.Catatan || '').trim(), Aktif: V.Aktif !== 'n' };
      enqueue('simpan', { tabel: 'mitra', rec, owner: S.me.id }, Object.assign({}, old || {}, rec, { DibuatPada: old ? old.DibuatPada : new Date().toISOString(), DiubahPada: new Date().toISOString(), _q: 1 }));
      toast('success', edit ? 'Mitra diperbarui' : 'Mitra ditambahkan', rec.Nama);
    }
  });
}
function bayarForm(tabel, txn) {
  const values = { nominal: txn.Sisa, tanggal: todayStr(), metode: setList('METODE_BAYAR').filter(m => m !== 'Tempo')[0] || 'Kas Tunai', catatan: '' };
  openForm({
    title: 'Catat Pembayaran', sub: (txn.NoTiket || txn.NoNota) + ' · ' + mitraName(txn), values, okText: 'Simpan Pembayaran', noFocus: false,
    sections: [{ fields: [
      { name: 'nominal', label: 'Nominal pembayaran', req: true, type: 'money', big: true, full: true, hint: () => 'Sisa tagihan: <b>' + rp(txn.Sisa) + '</b> · <button type="button" class="link-btn" data-fa="setv" data-fn="nominal" data-v="' + txn.Sisa + '">Lunasi</button>' },
      { name: 'tanggal', label: 'Tanggal', req: true, type: 'date' },
      { name: 'metode', label: 'Metode', type: 'select', opts: () => metodeOpts().filter(m => m.v !== 'Tempo') },
      { name: 'catatan', label: 'Catatan', type: 'text', full: true, max: 300 }] }],
    validate: V => { const e = {}; if (!(Number(V.nominal) > 0)) e.nominal = 'Isi nominal.'; else if (Number(V.nominal) > txn.Sisa) e.nominal = 'Melebihi sisa tagihan.'; if (!/^\d{4}-\d{2}-\d{2}$/.test(V.tanggal || '')) e.tanggal = 'Tanggal wajib diisi.'; return e; },
    submit: V => {
      enqueue('bayar', { id: newId('Y'), refTabel: tabel, refId: txn.ID, nominal: Math.round(Number(V.nominal)), tanggal: V.tanggal, metode: V.metode, catatan: String(V.catatan || '').trim(), owner: S.me.id }, null);
      toast('success', 'Pembayaran dicatat', rp(Number(V.nominal)));
    }
  });
}

/* ============================== DETAIL ============================== */
const DETAIL = { t: null, id: null, item: null };
const TLABEL = { sawit: 'Transaksi Sawit', kayu: 'Transaksi Kayu', biaya: 'Biaya Operasional', pribadi: 'Catatan Pribadi', mitra: 'Mitra', modal: 'Modal Usaha' };
const kv = (k, v, full) => '<div' + (full ? ' class="full"' : '') + '><div class="k">' + esc(k) + '</div><div class="v">' + v + '</div></div>';
function findRec(t, id) { return S.db[t].find(r => r.ID === id); }
function openDetail(t, id) {
  const rec = findRec(t, id); if (!rec) return toast('warning', 'Data tidak ditemukan', 'Mungkin sudah dihapus.');
  if (DETAIL.item && LAYER.indexOf(DETAIL.item) >= 0) popLayer(DETAIL.item);
  DETAIL.t = t; DETAIL.id = id;
  DETAIL.item = openSheet('<div id="detail-root" style="display:contents"></div>', { onClose: () => { DETAIL.item = null; } });
  fillDetail();
}
function fillDetail() {
  if (!DETAIL.item) return;
  const t = DETAIL.t, rec = findRec(t, DETAIL.id), root = $('#detail-root', DETAIL.item.el);
  if (!rec) { popLayer(DETAIL.item); return; }
  let title = '', sub = '', body = '', acts = '';
  const pay = (t === 'sawit' || t === 'kayu') ? S.db.bayar.filter(b => b.RefID === rec.ID).sort((a, b) => b.Tanggal.localeCompare(a.Tanggal)) : [];
  if (t === 'sawit') {
    title = rec.NoTiket; sub = fmtTgl(rec.Tanggal) + ' · ' + (rec.Waktu || '');
    body = '<div class="row wrap">' + pillTipe(rec.Tipe) + pillKom(rec.Komoditas) + pillStatus(rec) + (rec._q ? '<span class="chip">' + ic('cloud-upload') + 'Menunggu sinkron</span>' : '') + '</div>' +
      '<div class="calc"><div class="t"><span>Total nilai</span></div><div class="big num"><small>Rp</small>' + nf0.format(rec.Total) + '</div><div class="r"><span>Dibayar</span><b class="num ok">' + rp(rec.Dibayar) + '</b></div><div class="r"><span>Sisa</span><b class="num ' + (rec.Sisa > 0 ? 'bad' : '') + '">' + rp(rec.Sisa) + '</b></div></div>' +
      '<div class="detail-grid">' + kv('Mitra', esc(mitraName(rec)), true) + (rec.Tipe === 'Jual' ? kv('No. DO', esc(rec.NoDO || '—')) : '') + kv('Metode', esc(rec.Metode || '—')) + (rec.Tipe === 'Jual' ? kv('Timbangan AMJB', num(rec.Bruto, 2) + ' Kg') + kv('Timbangan PKS', '<b>' + num(rec.Netto, 2) + ' Kg</b>') + kv(rec.PotonganKg < 0 ? 'Penambahan' : 'Penyusutan', num(Math.abs(rec.PotonganKg), 2) + ' Kg (' + nf2.format(Math.abs(rec.PotonganPersen)) + '%)') : kv('Tonase', '<b>' + num(rec.Netto, 2) + ' Kg</b>')) + kv('Harga / Kg', rp(rec.HargaKg)) + kv('Dicatat oleh', esc(userName(rec.DicatatOleh))) + kv('Catatan', esc(rec.Catatan || '—'), true) + '</div>';
  } else if (t === 'kayu') {
    title = rec.NoNota; sub = fmtTgl(rec.Tanggal) + ' · ' + (rec.Waktu || '');
    body = '<div class="row wrap">' + pillTipe(rec.Tipe) + pillKayu + pillStatus(rec) + (rec._q ? '<span class="chip">' + ic('cloud-upload') + 'Menunggu sinkron</span>' : '') + '</div>' +
      '<div class="calc kayu"><div class="t"><span>Total nilai</span></div><div class="big num"><small>Rp</small>' + nf0.format(rec.Total) + '</div><div class="r"><span>Dibayar</span><b class="num ok">' + rp(rec.Dibayar) + '</b></div><div class="r"><span>Sisa</span><b class="num ' + (rec.Sisa > 0 ? 'bad' : '') + '">' + rp(rec.Sisa) + '</b></div></div>' +
      '<div class="detail-grid">' + kv('Mitra', esc(mitraName(rec)), true) + kv('Jenis kayu', esc(rec.JenisKayu)) + kv('Metode', esc(rec.Metode || '—')) + kv('Volume', num(rec.Volume, 2) + ' ' + (rec.Satuan === 'm3' ? 'm³' : 'batang')) + kv('Harga satuan', rp(rec.HargaSatuan)) + kv('Dicatat oleh', esc(userName(rec.DicatatOleh))) + kv('Catatan', esc(rec.Catatan || '—'), true) + '</div>';
  } else if (t === 'biaya') {
    title = rec.Kategori; sub = fmtTgl(rec.Tanggal);
    body = '<div class="row wrap"><span class="pill ' + (rec.Usaha === 'Kayu' ? 'pill-kayu' : rec.Usaha === 'Sawit' ? 'pill-sawit' : 'pill-neutral') + '">' + esc(rec.Usaha) + '</span>' + (rec._q ? '<span class="chip">' + ic('cloud-upload') + 'Menunggu sinkron</span>' : '') + '</div>' +
      '<div class="calc" style="background:var(--loss-bg);border-color:rgba(220,38,38,.3)"><div class="t"><span style="color:var(--loss)">Nominal biaya</span></div><div class="big num"><small>Rp</small>' + nf0.format(rec.Nominal) + '</div></div>' +
      '<div class="detail-grid">' + kv('Keterangan', esc(rec.Keterangan || '—'), true) + kv('Dicatat oleh', esc(userName(rec.DicatatOleh))) + '</div>';
  } else if (t === 'pribadi') {
    title = rec.Kategori; sub = fmtTgl(rec.Tanggal);
    body = '<div class="row wrap"><span class="pill ' + (rec.Jenis === 'Pemasukan' ? 'pill-lunas' : 'pill-bad') + '">' + esc(rec.Jenis) + '</span></div>' +
      '<div class="calc"><div class="t"><span>Nominal</span></div><div class="big num ' + (rec.Jenis === 'Pemasukan' ? 'ok' : 'bad') + '"><small>Rp</small>' + nf0.format(rec.Nominal) + '</div></div>' +
      '<div class="detail-grid">' + kv('Pemilik', esc(userName(rec.Pemilik))) + kv('Keterangan', esc(rec.Keterangan || '—'), true) + '</div>';
  } else if (t === 'mitra') {
    const s = mitraSaldo(rec.ID), hist = allTxns().filter(r => r.MitraID === rec.ID).slice(0, 30);
    title = rec.Nama; sub = rec.Tipe + (rec.Kontak ? ' · ' + rec.Kontak : '');
    body = '<div class="row wrap"><span class="pill ' + (rec.Aktif === false ? 'pill-neutral' : 'pill-lunas') + '">' + (rec.Aktif === false ? 'Nonaktif' : 'Aktif') + '</span></div>' +
      '<div class="grid g-2 g16"><div class="card" style="padding:14px"><div class="label-sm">Piutang</div><div class="kpi-v num ok" style="font-size:20px">' + rp(s.piutang) + '</div></div><div class="card" style="padding:14px"><div class="label-sm">Utang</div><div class="kpi-v num bad" style="font-size:20px">' + rp(s.utang) + '</div></div></div>' +
      (rec.Catatan ? '<div class="detail-grid">' + kv('Catatan', esc(rec.Catatan), true) + '</div>' : '') +
      '<div><div class="sec-t"><span>Riwayat transaksi (' + s.n + ')</span></div>' + (hist.length ? '<div class="list">' + hist.map(r => '<button class="list-i" data-act="detail" data-t="' + r._t + '" data-id="' + esc(r.ID) + '"><span class="grow"><b>' + esc(r.NoTiket || r.NoNota) + ' ' + pillTipe(r.Tipe) + '</b><small>' + fmtTgl(r.Tanggal) + '</small></span><span style="text-align:right"><b class="num">' + rp(r.Total) + '</b><br>' + pillStatus(r) + '</span></button>').join('') + '</div>' : '<div class="mute">Belum ada transaksi.</div>') + '</div>';
  }
  if (pay.length) body += '<div><div class="sec-t"><span>Riwayat pembayaran</span></div><div class="list">' + pay.map(b => '<div class="list-i"><span class="kpi-ic g">' + ic('banknote') + '</span><span class="grow"><b class="num">' + rp(b.Nominal) + '</b><small>' + fmtTgl(b.Tanggal) + ' · ' + esc(b.Metode || '—') + (b.Catatan ? ' · ' + esc(b.Catatan) : '') + '</small></span></div>').join('') + '</div></div>';
  if (rec.FotoID) body += '<div><div class="sec-t"><span>Foto nota</span></div><div id="detail-foto"><button class="btn btn-soft btn-block" data-act="show-foto" data-id="' + esc(rec.FotoID) + '">' + ic('image') + ' Tampilkan foto</button></div></div>';
  if ((t === 'sawit' || t === 'kayu') && rec.Sisa > 0) acts += '<button class="btn btn-primary" data-act="bayar" data-t="' + t + '" data-id="' + esc(rec.ID) + '">' + ic('banknote') + ' Catat bayar</button>';
  if (canEdit(t, rec)) acts += '<button class="btn btn-ghost" data-act="edit" data-t="' + t + '" data-id="' + esc(rec.ID) + '">' + ic('pencil') + ' Ubah</button>';
  if (canDelete(t, rec)) acts += '<button class="btn btn-ghost" style="color:var(--loss)" data-act="del" data-t="' + t + '" data-id="' + esc(rec.ID) + '">' + ic('trash-2') + ' Hapus</button>';
  root.innerHTML = '<div class="sheet-h"><div class="grow"><p>' + esc(TLABEL[t]) + '</p><h3>' + esc(title) + '</h3><p>' + sub + '</p></div><button class="icon-btn" data-act="close-layer" aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b">' + body + '</div>' + (acts ? '<div class="sheet-f" style="flex-wrap:wrap">' + acts + '</div>' : '');
  refreshIcons();
}
async function showFoto(id) {
  const box = $('#detail-foto'); if (!box) return;
  if (S.fotoCache[id]) { box.innerHTML = '<div class="photo-view"><img alt="Foto nota" src="' + S.fotoCache[id] + '"></div>'; return; }
  box.innerHTML = '<div class="photo-view"><div class="sk" style="width:100%;height:200px"></div></div>';
  const res = await call('foto', { id });
  if (res.success) { S.fotoCache[id] = 'data:' + res.data.mime + ';base64,' + res.data.data; box.innerHTML = '<div class="photo-view"><img alt="Foto nota" src="' + S.fotoCache[id] + '"></div>'; }
  else box.innerHTML = '<div class="mute">' + esc(res.code === 'NET' ? 'Tidak ada koneksi — foto belum bisa dimuat.' : res.message) + '</div>';
}

/* ============================== PENCARIAN CEPAT ============================== */
let SEARCH = null;
function openSearch() {
  if (SEARCH && LAYER.indexOf(SEARCH) >= 0) return;
  SEARCH = openModal('<div class="input-group"><span class="pre" style="background:transparent">' + ic('search') + '</span><input class="input" id="gs-q" placeholder="Cari nomor tiket, mitra, kategori, catatan…" autocomplete="off" aria-label="Pencarian"></div><div class="search-res" id="gs-res"></div>', { cls: 'search', onClose: () => { SEARCH = null; } });
  const q = $('#gs-q', SEARCH.el), res = $('#gs-res', SEARCH.el);
  const run = () => {
    const s = q.value.trim().toLowerCase();
    if (s.length < 2) { res.innerHTML = '<div class="empty" style="padding:24px"><span>Ketik minimal 2 huruf untuk mencari.</span></div>'; return; }
    const out = [];
    allTxns().forEach(r => { if (out.length < 40 && [r.NoTiket, r.NoNota, r.NoDO, mitraName(r), r.Catatan, r.JenisKayu, r.Komoditas].join(' ').toLowerCase().indexOf(s) >= 0) out.push({ t: r._t, id: r.ID, ic: r._t === 'sawit' ? 'sprout' : 'trees', a: (r.NoTiket || r.NoNota) + ' · ' + mitraName(r), b: fmtTgl(r.Tanggal) + ' · ' + r.Tipe + ' · ' + rp(r.Total) }); });
    S.db.biaya.forEach(r => { if (out.length < 40 && [r.Kategori, r.Keterangan].join(' ').toLowerCase().indexOf(s) >= 0) out.push({ t: 'biaya', id: r.ID, ic: 'receipt', a: 'Biaya · ' + r.Kategori, b: fmtTgl(r.Tanggal) + ' · ' + rp(r.Nominal) + (r.Keterangan ? ' · ' + r.Keterangan : '') }); });
    S.db.mitra.forEach(r => { if (out.length < 40 && (r.Nama + ' ' + r.Kontak).toLowerCase().indexOf(s) >= 0) out.push({ t: 'mitra', id: r.ID, ic: 'handshake', a: r.Nama, b: 'Mitra · ' + r.Tipe }); });
    res.innerHTML = out.length ? out.map(o => '<button data-act="detail" data-t="' + o.t + '" data-id="' + esc(o.id) + '"><span class="kpi-ic">' + ic(o.ic) + '</span><span class="grow"><b class="ellipsis" style="display:block">' + esc(o.a) + '</b><small class="mute ellipsis" style="display:block">' + esc(o.b) + '</small></span></button>').join('') : '<div class="empty" style="padding:24px"><b>Tidak ditemukan</b><span>Coba kata kunci lain.</span></div>';
    refreshIcons();
  };
  q.addEventListener('input', debounce(run, 90)); run();
  setTimeout(() => q.focus(), 120);
}

/* ============================== SINKRONISASI ============================== */
let SYNC = null;
function openSync() {
  if (SYNC && LAYER.indexOf(SYNC) >= 0) return;
  SYNC = openSheet('<div class="sheet-h"><div class="grow"><h3>Sinkronisasi data</h3><p>Data tersimpan di perangkat dan dikirim otomatis ke Google Sheets.</p></div><button class="icon-btn" data-act="close-layer" aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b" id="syncSheetBody"></div><div class="sheet-f"><button class="btn btn-primary" data-act="sync-now">' + ic('refresh-cw') + ' Sinkronkan sekarang</button></div>', { onClose: () => { SYNC = null; } });
  renderSyncBody();
}
function qLabel(q) {
  if (q.aksi === 'bayar') return 'Pembayaran ' + rp(q.payload.nominal);
  const t = q.payload.tabel, r = q.local || findRec(t, q.payload.id) || {};
  const nm = r.NoTiket || r.NoNota || r.Kategori || r.Nama || q.payload.id;
  return (q.aksi === 'hapus' ? 'Hapus ' : 'Simpan ') + (TLABEL[t] || t) + ' — ' + nm;
}
function renderSyncBody() {
  const b = $('#syncSheetBody'); if (!b) return;
  const pend = S.queue.length;
  b.innerHTML = '<div class="calc" style="background:' + (S.online ? 'var(--sawit-bg)' : 'var(--warn-bg)') + '"><div class="t"><span>' + (S.online ? 'Terhubung' : 'Offline') + '</span><span>' + (S.lastSync ? 'Terakhir ' + new Date(S.lastSync).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '') + '</span></div><div class="big">' + (pend ? pend + ' <small>menunggu</small>' : 'Semua tersinkron') + '</div></div>' +
    (pend ? '<div class="stack" style="gap:10px">' + S.queue.map(q => '<div class="queue-i' + (q.status === 'gagal' ? ' err' : '') + '"><div class="row between"><b class="ellipsis">' + esc(qLabel(q)) + '</b><span class="pill ' + (q.status === 'gagal' ? 'pill-bad' : q.status === 'kirim' ? 'pill-info' : 'pill-warn') + '">' + (q.status === 'gagal' ? 'Gagal' : q.status === 'kirim' ? 'Mengirim' : 'Antri') + '</span></div>' +
      (q.pesan ? '<span class="bad" style="font-size:12px">' + esc(q.pesan) + '</span>' : '') + '<div class="row" style="gap:8px;margin-top:4px">' +
      (q.status === 'gagal' ? '<button class="btn btn-sm btn-soft" data-act="q-retry" data-q="' + q.qid + '">' + ic('refresh-cw') + ' Coba lagi</button>' + (q.aksi === 'simpan' && q.payload.tabel !== 'mitra' ? '<button class="btn btn-sm btn-soft" data-act="q-fix" data-q="' + q.qid + '">' + ic('pencil') + ' Ubah</button>' : '') : '') +
      '<button class="btn btn-sm btn-ghost" data-act="q-drop" data-q="' + q.qid + '">' + ic('trash-2') + ' Buang</button></div></div>').join('') + '</div>' : '<div class="empty"><div class="ill">' + ic('circle-check') + '</div><b>Tidak ada antrean</b><span>Setiap catatan baru langsung dikirim di latar belakang.</span></div>');
  refreshIcons();
}

/* ============================== EKSPOR ============================== */
function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = () => res(window.XLSX); s.onerror = () => rej(new Error('xlsx')); document.head.appendChild(s); });
}
async function exportSheets(fileName, sheets) {
  try {
    const X = await loadXLSX(), wb = X.utils.book_new();
    sheets.forEach(s => {
      const ws = X.utils.aoa_to_sheet(s.rows);
      ws['!cols'] = s.rows[0].map((_, i) => ({ wch: Math.min(48, Math.max(8, ...s.rows.slice(0, 80).map(r => String(r[i] == null ? '' : r[i]).length)) + 2) }));
      X.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
    });
    downloadBlob(new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName + '.xlsx');
    toast('success', 'Excel diunduh', fileName + '.xlsx');
  } catch (e) {
    const csv = '﻿' + sheets[0].rows.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), fileName + '.csv');
    toast('warning', 'Pustaka Excel tidak termuat', 'Diunduh sebagai CSV (bisa dibuka di Excel).');
  }
}
async function exportPdf(html, nama) {
  toast('info', 'Menyiapkan PDF…', 'Mohon tunggu sebentar.');
  const res = await call('pdf', { html, nama });
  if (!res.success) return toast('error', 'PDF gagal dibuat', res.code === 'NET' ? 'Butuh koneksi internet.' : res.message);
  const bin = atob(res.data.data), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  downloadBlob(new Blob([arr], { type: 'application/pdf' }), res.data.nama);
  toast('success', 'PDF diunduh', res.data.nama);
}
function exportList(kind) {
  const stamp = todayStr();
  if (kind === 'sawit') {
    const rows = filterTxn('sawit').rows;
    return exportSheets('AMJB_Sawit_' + stamp, [{ name: 'Transaksi Sawit', rows: [['Tanggal', 'Waktu', 'No Tiket', 'No DO', 'Komoditas', 'Tipe', 'Mitra', 'Timbangan AMJB / Tonase (Kg)', 'Susut(+)/Tambah(−) (Kg)', 'Susut (%)', 'Netto / Timbangan PKS (Kg)', 'Harga/Kg', 'Total', 'Dibayar', 'Sisa', 'Status', 'Metode', 'Catatan']].concat(rows.map(r => [r.Tanggal, r.Waktu, r.NoTiket, r.NoDO, r.Komoditas, r.Tipe, mitraName(r), r.Bruto, r.PotonganKg, r.PotonganPersen, r.Netto, r.HargaKg, r.Total, r.Dibayar, r.Sisa, r.StatusBayar, r.Metode, r.Catatan])) }]);
  }
  if (kind === 'kayu') {
    const rows = filterTxn('kayu').rows;
    return exportSheets('AMJB_Kayu_' + stamp, [{ name: 'Transaksi Kayu', rows: [['Tanggal', 'Waktu', 'No Nota', 'Tipe', 'Mitra', 'Jenis Kayu', 'Satuan', 'Volume', 'Harga Satuan', 'Total', 'Dibayar', 'Sisa', 'Status', 'Metode', 'Catatan']].concat(rows.map(r => [r.Tanggal, r.Waktu, r.NoNota, r.Tipe, mitraName(r), r.JenisKayu, r.Satuan, r.Volume, r.HargaSatuan, r.Total, r.Dibayar, r.Sisa, r.StatusBayar, r.Metode, r.Catatan])) }]);
  }
  if (kind === 'biaya') {
    const rows = filterBiaya();
    return exportSheets('AMJB_Biaya_' + stamp, [{ name: 'Biaya Operasional', rows: [['Tanggal', 'Usaha', 'Kategori', 'Nominal', 'Keterangan', 'Dicatat oleh']].concat(rows.map(r => [r.Tanggal, r.Usaha, r.Kategori, r.Nominal, r.Keterangan, userName(r.DicatatOleh)])) }]);
  }
  if (kind === 'pribadi') {
    const rows = filterPribadi().rows;
    return exportSheets('AMJB_Pribadi_' + stamp, [{ name: 'Keuangan Pribadi', rows: [['Tanggal', 'Pemilik', 'Jenis', 'Kategori', 'Nominal', 'Keterangan']].concat(rows.map(r => [r.Tanggal, userName(r.Pemilik), r.Jenis, r.Kategori, r.Nominal, r.Keterangan])) }]);
  }
}

/* ============================== HARGA TBS & BRONDOL (per tanggal) ============================== */
const HG = { tgl: '', v: { TBS: { beli: '', pks: '' }, Brondol: { beli: '', pks: '' } }, from: '', item: null };
function hargaLoad(tgl) {
  HG.tgl = tgl; HG.from = '';
  ['TBS', 'Brondol'].forEach(k => {
    const on = hargaOn(k, tgl), base = on || hargaBefore(k, tgl);
    if (on) HG.from = 'ada'; else if (base && !HG.from) HG.from = 'lama';
    HG.v[k] = { beli: base ? base.HargaBeli || '' : '', pks: base ? base.HargaPKS || '' : '' };
  });
}
function hargaBody() {
  const k2 = (k, nm, ico, tone) => '<div class="card" style="padding:14px;display:grid;gap:12px;border-color:' + (tone ? 'rgba(217,119,6,.4)' : 'rgba(22,163,74,.4)') + '"><div class="row" style="gap:8px"><span class="kpi-ic ' + (tone ? 'b' : 'g') + '">' + ic(ico) + '</span><b>' + nm + '</b></div><div class="form-grid">' +
    '<div class="field"><label class="lbl">Harga beli</label><div class="input-group"><span class="pre">Rp</span><input class="input money" inputmode="numeric" autocomplete="off" data-hf="' + k + '.beli" value="' + esc(fmtInput(HG.v[k].beli, 0)) + '" placeholder="0"></div><span class="hint">Beli dari petani / pemasok</span></div>' +
    '<div class="field"><label class="lbl">Harga PKS</label><div class="input-group"><span class="pre">Rp</span><input class="input money" inputmode="numeric" autocomplete="off" data-hf="' + k + '.pks" value="' + esc(fmtInput(HG.v[k].pks, 0)) + '" placeholder="0"></div><span class="hint">Jual ke pabrik</span></div></div></div>';
  const tgls = Array.from(new Set((S.db.harga || []).map(x => x.Tanggal))).sort().reverse().slice(0, 30);
  const cell = (k, d) => { const r = hargaOn(k, d); return r ? '<span class="num" style="white-space:nowrap"><span class="ok" style="font-weight:700">' + (r.HargaPKS ? nf0.format(r.HargaPKS) : '—') + '</span> / ' + (r.HargaBeli ? nf0.format(r.HargaBeli) : '—') + '</span>' : '<span class="mute">—</span>'; };
  return '<div class="field"><label class="lbl">Berlaku mulai tanggal</label><input class="input" type="date" data-hf="tgl" value="' + esc(HG.tgl) + '"></div>' +
    '<div class="chip' + (HG.from === 'ada' ? ' chip-ok' : '') + '" style="white-space:normal;height:auto;padding:8px 12px">' + ic('info') + (HG.from === 'ada' ? 'Harga tanggal ini sudah ada — simpan untuk memperbarui.' : HG.from === 'lama' ? 'Tanggal baru. Terisi dari harga terakhir; ubah yang berbeda saja.' : 'Isi harga untuk tanggal ini.') + '</div>' +
    k2('TBS', 'Sawit TBS', 'sprout', 0) + k2('Brondol', 'Brondol', 'leaf', 1) +
    '<div><div class="sec-t"><span>Riwayat harga</span></div>' + (tgls.length ? '<div class="list">' + tgls.map(d => '<div class="list-i" style="align-items:flex-start"><span class="grow"><b>' + fmtTgl(d) + '</b><small style="display:flex;flex-wrap:wrap;gap:2px 12px"><span>TBS ' + cell('TBS', d) + '</span><span>Brondol ' + cell('Brondol', d) + '</span></small></span><span class="row" style="gap:2px"><button class="icon-btn" data-act="harga-edit" data-d="' + d + '" aria-label="Ubah">' + ic('pencil') + '</button><button class="icon-btn" data-act="harga-del" data-d="' + d + '" aria-label="Hapus" style="color:var(--loss)">' + ic('trash-2') + '</button></span></div>').join('') + '</div><div class="mute" style="font-size:12px;margin-top:6px">Format: harga PKS / harga beli per Kg</div>' : '<div class="mute">Belum ada riwayat harga.</div>') + '</div>';
}
function hargaRender() { if (!HG.item) return; const b = $('#harga-body', HG.item.el), top = b.scrollTop; b.innerHTML = hargaBody(); b.scrollTop = top; refreshIcons(); }
function openHarga() {
  if (HG.item && LAYER.indexOf(HG.item) >= 0) return;
  hargaLoad(todayStr());
  HG.item = openSheet('<div class="sheet-h"><div class="grow"><h3>Harga TBS &amp; Brondol</h3><p>Catat harga per tanggal. Harga terbaru otomatis dipakai di form timbangan.</p></div><button class="icon-btn" data-act="close-layer" aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b" id="harga-body"></div><div class="sheet-f"><button class="btn btn-ghost" data-act="close-layer">Tutup</button><button class="btn btn-amber" data-act="harga-save">Simpan harga</button></div>', { onClose: () => { HG.item = null; } });
  const el = HG.item.el;
  el.addEventListener('input', e => {
    const t = e.target.closest('[data-hf]'); if (!t || t.dataset.hf === 'tgl') return;
    liveFmt(t, 0); const p = t.dataset.hf.split('.'); HG.v[p[0]][p[1]] = parseNum(t.value);
  });
  el.addEventListener('change', e => {
    const t = e.target.closest('[data-hf="tgl"]'); if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(t.value)) return;
    hargaLoad(t.value); hargaRender();
  });
  hargaRender();
}
function hargaSave() {
  const tgl = HG.tgl; if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return toast('warning', 'Pilih tanggal dulu');
  let n = 0;
  ['TBS', 'Brondol'].forEach(k => {
    const b = Math.round(Number(HG.v[k].beli) || 0), p = Math.round(Number(HG.v[k].pks) || 0); if (!(b > 0 || p > 0)) return;
    if (b > 1000000 || p > 1000000) return;
    const old = hargaOn(k, tgl), rec = { ID: old ? old.ID : newId('H'), Tanggal: tgl, Komoditas: k, HargaBeli: b, HargaPKS: p };
    enqueue('simpan', { tabel: 'harga', rec, owner: S.me.id }, Object.assign({}, old || {}, rec, { DicatatOleh: old ? old.DicatatOleh : S.me.id, DibuatPada: old ? old.DibuatPada : new Date().toISOString(), DiubahPada: new Date().toISOString(), _q: 1 }));
    n++;
  });
  if (!n) return toast('warning', 'Isi minimal satu harga', 'Harga beli atau harga PKS.');
  toast('success', 'Harga disimpan', fmtTgl(tgl)); hargaLoad(tgl); renderChrome(); hargaRender();
}
async function hargaDel(d) {
  if (!await confirmDlg({ title: 'Hapus harga tanggal ini?', text: 'Harga TBS & Brondol tanggal ' + fmtTgl(d) + ' akan dihapus.', ok: 'Hapus', danger: true })) return;
  ['TBS', 'Brondol'].forEach(k => { const r = hargaOn(k, d); if (r) enqueue('hapus', { tabel: 'harga', id: r.ID, owner: S.me.id }, null); });
  toast('success', 'Harga dihapus', fmtTgl(d)); hargaLoad(HG.tgl); renderChrome(); hargaRender();
}

/* ============================== DAFTAR HARGA KAYU ============================== */
const HK = { id: '', v: { Nama: '', Jenis: '', Ukuran: '', Satuan: 'm3', Beli: '', Jual: '' }, item: null };
function hkReset() { HK.id = ''; HK.v = { Nama: '', Jenis: '', Ukuran: '', Satuan: 'm3', Beli: '', Jual: '' }; }
function hkBody() {
  const jenis = setList('JENIS_KAYU'), cur = HK.v.Jenis;
  const list = (S.db.hargakayu || []).slice().sort((a, b) => a.Nama.localeCompare(b.Nama));
  const sat = x => x === 'm3' ? 'm³' : 'batang';
  return '<div class="card" style="padding:14px;display:grid;gap:12px"><b>' + (HK.id ? 'Ubah harga kayu' : 'Tambah harga kayu') + '</b><div class="form-grid">' +
    '<div class="field full"><label class="lbl">Nama kayu <span class="req">*</span></label><input class="input" data-kf="Nama" maxlength="60" value="' + esc(HK.v.Nama) + '" placeholder="mis. Meranti Balok"></div>' +
    '<div class="field"><label class="lbl">Jenis kayu</label><select class="input" data-kf="Jenis"><option value="">— pilih —</option>' + jenis.concat(cur && jenis.indexOf(cur) < 0 ? [cur] : []).map(x => '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></div>' +
    '<div class="field"><label class="lbl">Ukuran</label><input class="input" data-kf="Ukuran" maxlength="40" value="' + esc(HK.v.Ukuran) + '" placeholder="mis. 5x10x400 cm"></div>' +
    '<div class="field full"><label class="lbl">Harga dihitung per</label>' + seg([{ v: 'm3', l: 'Kubik (m³)' }, { v: 'batang', l: 'Batang' }], HK.v.Satuan, 'data-act="hk-sat"') + '</div>' +
    '<div class="field"><label class="lbl">Harga beli</label><div class="input-group"><span class="pre">Rp</span><input class="input money" inputmode="numeric" autocomplete="off" data-kf="Beli" value="' + esc(fmtInput(HK.v.Beli, 0)) + '" placeholder="0"></div></div>' +
    '<div class="field"><label class="lbl">Harga jual</label><div class="input-group"><span class="pre">Rp</span><input class="input money" inputmode="numeric" autocomplete="off" data-kf="Jual" value="' + esc(fmtInput(HK.v.Jual, 0)) + '" placeholder="0"></div></div></div>' +
    '<div class="row" style="gap:8px"><button class="btn btn-amber grow" data-act="hk-save">' + ic('check') + ' ' + (HK.id ? 'Simpan perubahan' : 'Tambah ke daftar') + '</button>' + (HK.id ? '<button class="btn btn-ghost" data-act="hk-new">Batal</button>' : '') + '</div></div>' +
    '<div><div class="sec-t"><span>Daftar harga kayu (' + list.length + ')</span></div>' + (list.length ? '<div class="list">' + list.map(h => '<div class="list-i" style="align-items:flex-start"><span class="grow"><b>' + esc(h.Nama) + '</b><small style="display:flex;flex-wrap:wrap;gap:2px 10px">' + (h.Jenis ? '<span>' + esc(h.Jenis) + '</span>' : '') + (h.Ukuran ? '<span>' + esc(h.Ukuran) + '</span>' : '') + '<span>per ' + sat(h.Satuan) + '</span></small><small style="display:flex;flex-wrap:wrap;gap:2px 12px"><span>Beli <b class="num">' + (h.HargaBeli ? nf0.format(h.HargaBeli) : '—') + '</b></span><span>Jual <b class="num ok">' + (h.HargaJual ? nf0.format(h.HargaJual) : '—') + '</b></span></small></span><span class="row" style="gap:2px"><button class="icon-btn" data-act="hk-edit" data-id="' + esc(h.ID) + '" aria-label="Ubah">' + ic('pencil') + '</button><button class="icon-btn" data-act="hk-del" data-id="' + esc(h.ID) + '" aria-label="Hapus" style="color:var(--loss)">' + ic('trash-2') + '</button></span></div>').join('') + '</div>' : '<div class="mute">Belum ada daftar harga kayu.</div>') + '</div>';
}
function hkRender() { if (!HK.item) return; const b = $('#hk-body', HK.item.el), top = b.scrollTop; b.innerHTML = hkBody(); b.scrollTop = top; refreshIcons(); }
function openHargaKayu() {
  if (HK.item && LAYER.indexOf(HK.item) >= 0) return;
  hkReset();
  HK.item = openSheet('<div class="sheet-h"><div class="grow"><h3>Daftar Harga Kayu</h3><p>Nama, jenis, ukuran, dan harga. Bisa dipilih langsung di form transaksi kayu.</p></div><button class="icon-btn" data-act="close-layer" aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b" id="hk-body"></div><div class="sheet-f"><button class="btn btn-ghost" data-act="close-layer">Tutup</button></div>', { onClose: () => { HK.item = null; } });
  const el = HK.item.el;
  const upd = e => { const t = e.target.closest('[data-kf]'); if (!t) return; const k = t.dataset.kf; if (k === 'Beli' || k === 'Jual') { liveFmt(t, 0); HK.v[k] = parseNum(t.value); } else HK.v[k] = t.value; };
  el.addEventListener('input', upd); el.addEventListener('change', upd);
  hkRender();
}
function hkSave() {
  const v = HK.v, nama = String(v.Nama || '').trim(), beli = Math.round(Number(v.Beli) || 0), jual = Math.round(Number(v.Jual) || 0);
  if (!nama) return toast('warning', 'Nama kayu wajib diisi');
  if (!(beli > 0 || jual > 0)) return toast('warning', 'Isi minimal satu harga', 'Harga beli atau harga jual.');
  const old = HK.id ? (S.db.hargakayu || []).find(x => x.ID === HK.id) : null;
  const rec = { ID: old ? old.ID : newId('G'), Nama: nama, Jenis: v.Jenis || '', Ukuran: String(v.Ukuran || '').trim(), Satuan: v.Satuan, HargaBeli: beli, HargaJual: jual };
  enqueue('simpan', { tabel: 'hargakayu', rec, owner: S.me.id }, Object.assign({}, old || {}, rec, ownerFields(old), { _q: 1 }));
  toast('success', old ? 'Harga kayu diperbarui' : 'Ditambahkan ke daftar', nama); hkReset(); hkRender();
}
async function hkDel(id) {
  const h = (S.db.hargakayu || []).find(x => x.ID === id); if (!h) return;
  if (!await confirmDlg({ title: 'Hapus dari daftar harga?', text: h.Nama + ' akan dihapus dari daftar harga kayu.', ok: 'Hapus', danger: true })) return;
  enqueue('hapus', { tabel: 'hargakayu', id, owner: S.me.id }, null); toast('success', 'Dihapus', h.Nama); if (HK.id === id) hkReset(); hkRender();
}

/* ============================== LAPORAN LABA RUGI ============================== */
function lapRange() {
  const l = S.ui.f.lap, d = new Date(), t = todayStr();
  if (l.preset === 'hari') return [t, t, 'Hari ini'];
  if (l.preset === 'minggu') { const wd = (d.getDay() + 6) % 7, s = new Date(d); s.setDate(d.getDate() - wd); const e = new Date(s); e.setDate(s.getDate() + 6); return [ymd(s), ymd(e), 'Minggu ini']; }
  if (l.preset === 'kuartal') { const q = Math.floor(d.getMonth() / 3), y = d.getFullYear(); return [y + '-' + pad2(q * 3 + 1) + '-01', y + '-' + pad2(q * 3 + 3) + '-31', 'Kuartal ' + (q + 1) + ' ' + y]; }
  if (l.preset === 'tahun') { const y = d.getFullYear(); return [y + '-01-01', y + '-12-31', 'Tahun ' + y]; }
  if (l.preset === 'custom') { const a = l.from || t, b = l.to || t; return a <= b ? [a, b, fmtTgl(a) + ' – ' + fmtTgl(b)] : [b, a, fmtTgl(b) + ' – ' + fmtTgl(a)]; }
  const r = periodRange(); return [r[0], r[1], periodLabel()];
}
const acc = n => n < 0 ? '(' + nf0.format(Math.abs(Math.round(n))) + ')' : nf0.format(Math.round(n));
function buildLaporan(from, to, usaha) {
  const A = aggregate(from, to, usaha), R = [], u = l => (l.satuan === 'm3' ? 'm³' : 'batang');
  const sawitKeys = pre => Object.keys(A.sawitLines).filter(k => k[0] === pre).sort(), kayuKeys = pre => Object.keys(A.kayuLines).filter(k => k[0] === pre).sort();
  R.push({ t: 'grp', kode: '1.000', uraian: 'PENDAPATAN USAHA' });
  sawitKeys('J').forEach((k, i) => { const L = A.sawitLines[k]; R.push({ t: 'row', kode: '1.1' + (i + 1) + '0', uraian: 'Penjualan ' + L.kom + ' (Sawit)', seg: 'Sawit', qty: num(L.kg) + ' Kg', nilai: L.total }); });
  kayuKeys('J').forEach((k, i) => { const L = A.kayuLines[k]; R.push({ t: 'row', kode: '1.2' + (i + 1) + '0', uraian: 'Penjualan Kayu ' + L.jenis, seg: 'Kayu', qty: num(L.vol, 2) + ' ' + u(L), nilai: L.total }); });
  R.push({ t: 'tot', uraian: 'TOTAL PENDAPATAN KOTOR', nilai: A.penT });
  R.push({ t: 'grp', kode: '2.000', uraian: 'HARGA POKOK PENJUALAN (PEMBELIAN)' });
  sawitKeys('B').forEach((k, i) => { const L = A.sawitLines[k]; R.push({ t: 'row', kode: '2.1' + (i + 1) + '0', uraian: 'Pembelian ' + L.kom + ' (Sawit)', seg: 'Sawit', qty: num(L.kg) + ' Kg', nilai: L.total }); });
  kayuKeys('B').forEach((k, i) => { const L = A.kayuLines[k]; R.push({ t: 'row', kode: '2.2' + (i + 1) + '0', uraian: 'Pembelian Kayu ' + L.jenis, seg: 'Kayu', qty: num(L.vol, 2) + ' ' + u(L), nilai: L.total }); });
  R.push({ t: 'tot', uraian: 'TOTAL HARGA POKOK PENJUALAN (HPP)', nilai: -A.belT });
  R.push({ t: 'big', uraian: 'LABA KOTOR', nilai: A.kotor, soft: 1 });
  R.push({ t: 'grp', kode: '3.000', uraian: 'BEBAN OPERASIONAL (OPEX)' });
  Object.keys(A.kat).sort((a, b) => A.kat[b] - A.kat[a]).forEach((k, i) => R.push({ t: 'row', kode: '3.' + (i + 1) + '00', uraian: k, seg: Object.keys(A.katU[k]).join(' + '), qty: '', nilai: A.kat[k] }));
  R.push({ t: 'tot', uraian: 'TOTAL BEBAN OPERASIONAL', nilai: -A.biaT });
  R.push({ t: 'big', uraian: 'LABA BERSIH', nilai: A.laba });
  return { A, R };
}
function lapDetailRows(from, to, usaha) {
  const out = [];
  if (usaha !== 'Kayu') S.db.sawit.forEach(r => { if (inRange(r.Tanggal, from, to)) out.push({ t: 'sawit', id: r.ID, tgl: r.Tanggal, jenis: 'Sawit ' + r.Komoditas, uraian: r.NoTiket + ' · ' + mitraName(r), tipe: r.Tipe, total: r.Total, status: r.StatusBayar, mitra: r.MitraID, kg: r.Netto }); });
  if (usaha !== 'Sawit') S.db.kayu.forEach(r => { if (inRange(r.Tanggal, from, to)) out.push({ t: 'kayu', id: r.ID, tgl: r.Tanggal, jenis: 'Kayu ' + r.JenisKayu, uraian: r.NoNota + ' · ' + mitraName(r), tipe: r.Tipe, total: r.Total, status: r.StatusBayar, mitra: r.MitraID }); });
  S.db.biaya.forEach(r => { if (inRange(r.Tanggal, from, to) && (usaha === 'all' || r.Usaha === usaha)) out.push({ t: 'biaya', id: r.ID, tgl: r.Tanggal, jenis: 'Biaya ' + r.Usaha, uraian: r.Kategori + (r.Keterangan ? ' · ' + r.Keterangan : ''), tipe: 'Biaya', total: r.Nominal, status: '', mitra: '' }); });
  return out.sort((a, b) => b.tgl.localeCompare(a.tgl));
}
function lapDetailFiltered() {
  const l = S.ui.f.lap, [from, to] = lapRange(), q = l.q.trim().toLowerCase();
  let rows = lapDetailRows(from, to, l.usaha);
  if (l.tipe) rows = rows.filter(r => r.tipe === l.tipe);
  if (l.status === 'Lunas') rows = rows.filter(r => r.status === 'Lunas'); else if (l.status === 'Belum') rows = rows.filter(r => r.t !== 'biaya' && r.status !== 'Lunas');
  if (l.mitra) rows = rows.filter(r => r.mitra === l.mitra);
  if (q) rows = rows.filter(r => (r.jenis + ' ' + r.uraian).toLowerCase().indexOf(q) >= 0);
  return rows;
}
const segPill = s => !s ? '<span class="mute">—</span>' : s.split(' + ').map(x => x === 'Sawit' ? '<span class="pill pill-sawit">Sawit</span>' : x === 'Kayu' ? '<span class="pill pill-kayu">Kayu</span>' : '<span class="pill pill-neutral">' + esc(x) + '</span>').join(' ');
function marginBar(name, icon, omzet, hpp, opx, laba, kayu) {
  const hp = Math.min(100, pct(hpp, omzet)), op = Math.min(100 - hp, pct(opx, omzet)), mg = pct(laba, omzet);
  return '<div style="display:grid;gap:8px"><div class="row between"><span class="row" style="gap:8px"><span class="kpi-ic ' + (kayu ? 'b' : 'g') + '">' + ic(icon) + '</span><b>' + name + '</b></span><b class="num ' + (laba >= 0 ? 'ok' : 'bad') + '" style="font-size:18px">' + (omzet ? nf1.format(mg) + '%' : '—') + '</b></div>' +
    '<div class="bar-track" style="margin:0;height:8px"><i style="width:' + hp + '%;background:#d97706"></i><i style="width:' + op + '%;background:#dc2626"></i><i style="width:' + Math.max(0, 100 - hp - op) + '%;background:var(--sawit)"></i></div>' +
    '<div class="kv"><span>Omzet <b class="num">' + rp(omzet) + '</b></span><span>Laba <b class="num ' + (laba >= 0 ? 'ok' : 'bad') + '">' + rp(laba) + '</b></span></div>' +
    '<div class="kv" style="margin-top:0"><span>HPP ' + nf1.format(hp) + '%</span><span>Opex ' + nf1.format(pct(opx, omzet)) + '%</span></div></div>';
}
RENDER.laporan = function (el) {
  const l = S.ui.f.lap, [from, to, label] = lapRange(), { A, R } = buildLaporan(from, to, l.usaha);
  const usahaL = l.usaha === 'all' ? 'Semua usaha' : l.usaha;
  const presets = [['hari', 'Hari ini'], ['minggu', 'Minggu ini'], ['bulan', 'Bulan ini'], ['kuartal', 'Kuartal'], ['tahun', 'Tahun ini'], ['custom', 'Kustom']].map(p => ({ v: p[0], l: p[1] }));
  const sehat = A.laba >= 0;
  let body;
  if (l.tab === 'ringkasan') {
    body = '<div class="grid g-kpi g16" style="margin-bottom:24px">' +
      kpi({ l: 'Total penjualan kotor', i: 'banknote', tone: 'g', v: '<small>Rp</small>' + num(A.penT), s: '<span class="num">' + A.nJual + ' transaksi jual</span>' }) +
      kpi({ l: 'HPP (pembelian)', i: 'truck', tone: 'b', v: '<small>Rp</small>' + num(A.belT), s: '<span>Sawit ' + rpS(A.bel.Sawit) + ' · Kayu ' + rpS(A.bel.Kayu) + '</span>', x: '<div class="bar-track"><i style="width:' + pct(A.bel.Sawit, A.belT || 1) + '%;background:var(--sawit)"></i><i style="width:' + pct(A.bel.Kayu, A.belT || 1) + '%;background:#d97706"></i></div>' }) +
      kpi({ l: 'Beban operasional', i: 'receipt', tone: 'r', v: '<small>Rp</small>' + num(A.biaT), s: '<span>' + nf1.format(pct(A.biaT, A.penT)) + '% dari penjualan</span>' }) +
      '<div class="card kpi hover hero-kpi" style="background:linear-gradient(135deg,' + (sehat ? 'rgba(22,163,74,.22)' : 'rgba(220,38,38,.18)') + ',var(--surface))"><div class="kpi-top"><span class="kpi-l">Laba bersih konsolidasi</span><span class="pill ' + (sehat ? 'pill-lunas' : 'pill-bad') + '">' + (sehat ? 'SEHAT' : 'RUGI') + '</span></div><div class="kpi-v ' + (sehat ? 'ok' : 'bad') + '"><small>Rp</small>' + num(A.laba) + '</div><div class="kpi-s"><span>Net margin <b class="num">' + nf1.format(pct(A.laba, A.penT)) + '%</b></span></div></div></div>' +
      '<div class="grid g-7-5" style="margin-bottom:24px"><div class="card"><div class="card-h"><div><h3>' + ic('layers') + 'Struktur pendapatan &amp; biaya</h3><p>Dari penjualan kotor menjadi laba bersih · ' + esc(label) + '</p></div></div><div class="chart-box"><canvas id="c-water" role="img" aria-label="Grafik air terjun laba rugi"></canvas></div></div>' +
      '<div class="card"><div class="card-h"><div><h3>' + ic('percent') + 'Margin laba per komoditas</h3><p>Efisiensi keuntungan bersih tiap usaha</p></div></div><div class="stack" style="gap:20px">' +
      (l.usaha !== 'Kayu' ? marginBar('Sawit (TBS &amp; Brondol)', 'sprout', A.pen.Sawit, A.bel.Sawit, A.bia.Sawit, A.labaS, false) : '') + (l.usaha !== 'Sawit' ? marginBar('Kayu', 'trees', A.pen.Kayu, A.bel.Kayu, A.bia.Kayu, A.labaK, true) : '') +
      (l.usaha === 'all' && A.bia.Umum ? '<div class="chip" style="white-space:normal">' + ic('info') + 'Biaya umum ' + rp(A.bia.Umum) + ' belum dialokasikan ke usaha tertentu.</div>' : '') + '</div></div></div>' +
      '<div class="card"><div class="card-h"><div><h3>' + ic('file-text') + 'Rincian buku kas laba rugi</h3><p>' + esc(usahaL) + ' · ' + esc(label) + ' · Mata uang IDR</p></div></div>' +
      (A.n || A.biaT ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kode &amp; uraian akun</th><th>Segmen</th><th class="n">Kuantitas</th><th class="n">Jumlah (IDR)</th></tr></thead><tbody>' + R.map(r => {
        if (r.t === 'grp') return '<tr class="grp"><td colspan="4" class="cell-main">' + esc(r.kode) + ' · ' + esc(r.uraian) + '</td></tr>';
        if (r.t === 'row') return '<tr class="ind"><td class="cell-main" data-label="Uraian"><span class="mute num">' + esc(r.kode) + '</span> ' + esc(r.uraian) + '</td><td data-label="Segmen">' + segPill(r.seg) + '</td><td class="n num" data-label="Kuantitas">' + esc(r.qty || '—') + '</td><td class="n num" data-label="Jumlah (IDR)">' + acc(r.nilai) + '</td></tr>';
        if (r.t === 'tot') return '<tr class="tot"><td class="cell-main" colspan="3">' + esc(r.uraian) + '</td><td class="n num" data-label="Jumlah">' + acc(r.nilai) + '</td></tr>';
        return '<tr class="tot' + (r.soft ? '' : ' big') + '"><td class="cell-main" colspan="3">' + esc(r.uraian) + '</td><td class="n num" data-label="Jumlah (IDR)">' + (r.soft ? '' : 'Rp ') + acc(r.nilai) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : empty('file-text', 'Belum ada data', 'Tidak ada transaksi pada periode dan usaha yang dipilih.')) + '</div>';
  } else {
    const mitras = S.db.mitra;
    body = '<div class="card"><div class="card-h"><div><h3>' + ic('clipboard-list') + 'Detail transaksi</h3><p>Seluruh catatan pada periode laporan</p></div></div><div class="filters">' +
      '<div class="search">' + ic('search') + '<input class="input" type="search" id="lap-q" placeholder="Cari uraian atau mitra…" value="' + esc(l.q) + '" data-fk="lap" data-ff="q" data-live="1" aria-label="Cari detail"></div>' +
      '<select class="input" data-fk="lap" data-ff="tipe" aria-label="Filter tipe"><option value="">Semua tipe</option>' + ['Beli', 'Jual', 'Biaya'].map(x => '<option' + (l.tipe === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' +
      '<select class="input" data-fk="lap" data-ff="mitra" aria-label="Filter mitra"><option value="">Semua mitra</option>' + mitras.map(m => '<option value="' + esc(m.ID) + '"' + (l.mitra === m.ID ? ' selected' : '') + '>' + esc(m.Nama) + '</option>').join('') + '</select>' +
      '<select class="input" data-fk="lap" data-ff="status" aria-label="Filter status"><option value="">Status: semua</option><option value="Lunas"' + (l.status === 'Lunas' ? ' selected' : '') + '>Lunas</option><option value="Belum"' + (l.status === 'Belum' ? ' selected' : '') + '>Belum lunas</option></select></div><div id="lap-dyn"></div></div>';
  }
  el.innerHTML = pageHead('<span class="chip chip-ok"><span class="dot"></span>Buku besar · finansial</span>', 'Laporan Laba Rugi', 'Konsolidasi otomatis neraca perdagangan sawit & kayu. Unduh sebagai Excel atau PDF.',
    '<button class="btn btn-ghost" data-act="lap-export">' + ic('file-spreadsheet') + ' Unduh Excel (.xlsx)</button><button class="btn btn-primary" data-act="lap-pdf">' + ic('file-text') + ' Unduh PDF</button>') +
    '<div class="card" style="margin-bottom:24px;padding:14px 16px"><div class="row wrap between"><div class="row wrap">' + seg(presets, l.preset, 'data-act="fset" data-fk="lap" data-ff="preset"') +
    (l.preset === 'custom' ? '<input class="input" type="date" style="width:auto" data-fk="lap" data-ff="from" value="' + esc(l.from || from) + '" aria-label="Dari tanggal"><span class="mute">s/d</span><input class="input" type="date" style="width:auto" data-fk="lap" data-ff="to" value="' + esc(l.to || to) + '" aria-label="Sampai tanggal">' : '<span class="chip">' + ic('calendar') + esc(label) + '</span>') + '</div>' +
    '<div class="row wrap">' + seg([{ v: 'all', l: 'Semua usaha' }, { v: 'Sawit', l: 'Sawit' }, { v: 'Kayu', l: 'Kayu' }], l.usaha, 'data-act="fset" data-fk="lap" data-ff="usaha"') +
    seg([{ v: 'ringkasan', l: 'Ringkasan' }, { v: 'detail', l: 'Detail' }], l.tab, 'data-act="fset" data-fk="lap" data-ff="tab"') + '</div></div></div>' + body;
  if (l.tab === 'ringkasan') {
    const vals = [A.penT, -A.belT, -A.biaT, A.laba], pen = A.penT;
    mkChart('laporan', 'water', { type: 'bar', data: { labels: ['Pendapatan', 'HPP', 'Beban Opex', 'Laba Bersih'], datasets: [{ data: [[0, pen], [pen - A.belT, pen], [pen - A.belT - A.biaT, pen - A.belT], [Math.min(0, A.laba), Math.max(0, A.laba)]], backgroundColor: [cssv('--sawit'), '#92400e', '#dc2626', A.laba >= 0 ? '#22c55e' : '#dc2626'], borderRadius: 8, borderSkipped: false, maxBarThickness: 64 }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + rp(vals[c.dataIndex]) } } }, scales: { x: { grid: { display: false } }, y: { ticks: { callback: v => rpS(v) } } } } });
  } else renderLapDetailDyn();
};
function renderLapDetailDyn() {
  const box = $('#lap-dyn'); if (!box) return;
  const l = S.ui.f.lap, rows = lapDetailFiltered(), per = 12, pages = Math.max(1, Math.ceil(rows.length / per)); l.p = Math.min(Math.max(1, l.p), pages);
  const tot = sum(rows.filter(r => r.tipe === 'Jual'), r => r.total) - sum(rows.filter(r => r.tipe === 'Beli' || r.tipe === 'Biaya'), r => r.total);
  box.innerHTML = rows.length ? tbl([
    { h: 'Tanggal', m: 'main', f: r => '<b>' + fmtTgl(r.tgl) + '</b>' },
    { h: 'Jenis', f: r => (r.t === 'sawit' ? '<span class="pill pill-sawit">' : r.t === 'kayu' ? '<span class="pill pill-kayu">' : '<span class="pill pill-neutral">') + esc(r.jenis) + '</span>' },
    { h: 'Uraian', f: r => esc(r.uraian) },
    { h: 'Tipe', f: r => r.tipe === 'Biaya' ? '<span class="pill pill-bad">Biaya</span>' : pillTipe(r.tipe) },
    { h: 'Total', cls: 'n', f: r => '<b class="num ' + (r.tipe === 'Jual' ? 'ok' : '') + '">' + (r.tipe === 'Jual' ? '' : '−') + rp(r.total) + '</b>' },
    { h: 'Status', cls: 'c', f: r => r.t === 'biaya' ? '<span class="mute">—</span>' : pillStatus({ StatusBayar: r.status }) }
  ], rows.slice((l.p - 1) * per, l.p * per), { row: r => 'class="click" data-act="detail" data-t="' + r.t + '" data-id="' + esc(r.id) + '"', foot: '' }) + '<div class="row between" style="margin-top:12px"><span class="mute">Selisih (jual − beli − biaya)</span><b class="num ' + (tot >= 0 ? 'ok' : 'bad') + '">' + rp(tot) + '</b></div>' + pager(rows.length, l.p, per, 'lap')
    : empty('clipboard-list', 'Tidak ada transaksi', 'Ubah periode atau filter untuk melihat data.');
  refreshIcons();
}
function lapExport() {
  const l = S.ui.f.lap, [from, to, label] = lapRange(), { A, R } = buildLaporan(from, to, l.usaha), usahaL = l.usaha === 'all' ? 'Semua usaha' : l.usaha;
  const det = lapDetailRows(from, to, l.usaha);
  exportSheets('AMJB_Laporan_' + from + '_' + to, [
    { name: 'Ringkasan', rows: [[appName() + ' — Laporan Laba Rugi'], ['Periode', label], ['Usaha', usahaL], ['Dibuat', new Date().toLocaleString('id-ID')], [], ['Total penjualan', A.penT], ['HPP (pembelian)', A.belT], ['Laba kotor', A.kotor], ['Beban operasional', A.biaT], ['Laba bersih', A.laba], ['Net margin (%)', Math.round(pct(A.laba, A.penT) * 100) / 100]] },
    { name: 'Laba Rugi', rows: [['Kode', 'Uraian', 'Segmen', 'Kuantitas', 'Jumlah (IDR)']].concat(R.map(r => [r.kode || '', r.uraian, r.seg || '', r.qty || '', r.nilai === undefined ? '' : r.nilai])) },
    { name: 'Detail Transaksi', rows: [['Tanggal', 'Jenis', 'Uraian', 'Tipe', 'Total', 'Status']].concat(det.map(r => [r.tgl, r.jenis, r.uraian, r.tipe, r.total, r.status])) }
  ]);
}
function lapPdf() {
  const l = S.ui.f.lap, [from, to, label] = lapRange(), { A, R } = buildLaporan(from, to, l.usaha), usahaL = l.usaha === 'all' ? 'Semua usaha' : l.usaha;
  const det = lapDetailRows(from, to, l.usaha).slice(0, 600);
  const h = '<h1>' + esc(appName()) + ' — Laporan Laba Rugi</h1><div class="m">Periode: ' + esc(label) + ' · ' + esc(usahaL) + ' · Dibuat ' + esc(new Date().toLocaleString('id-ID')) + '</div>' +
    '<h2>Ringkasan</h2><table><tr><th>Penjualan</th><th class="n">HPP</th><th class="n">Laba kotor</th><th class="n">Beban opex</th><th class="n">Laba bersih</th></tr><tr><td class="n">' + rp(A.penT) + '</td><td class="n">' + rp(A.belT) + '</td><td class="n">' + rp(A.kotor) + '</td><td class="n">' + rp(A.biaT) + '</td><td class="n"><b>' + rp(A.laba) + '</b></td></tr></table>' +
    '<h2>Rincian laba rugi</h2><table><tr><th>Kode</th><th>Uraian</th><th>Segmen</th><th class="n">Kuantitas</th><th class="n">Jumlah (IDR)</th></tr>' + R.map(r => r.t === 'grp' ? '<tr class="t"><td colspan="5">' + esc(r.kode) + ' ' + esc(r.uraian) + '</td></tr>' : '<tr class="' + (r.t === 'row' ? '' : 't') + '"><td>' + esc(r.kode || '') + '</td><td>' + esc(r.uraian) + '</td><td>' + esc(r.seg || '') + '</td><td class="n">' + esc(r.qty || '') + '</td><td class="n">' + acc(r.nilai) + '</td></tr>').join('') + '</table>' +
    '<h2>Detail transaksi' + (det.length >= 600 ? ' (600 terbaru)' : '') + '</h2><table><tr><th>Tanggal</th><th>Jenis</th><th>Uraian</th><th>Tipe</th><th class="n">Total</th><th>Status</th></tr>' + det.map(r => '<tr><td>' + esc(r.tgl) + '</td><td>' + esc(r.jenis) + '</td><td>' + esc(r.uraian) + '</td><td>' + esc(r.tipe) + '</td><td class="n">' + acc(r.total) + '</td><td>' + esc(r.status) + '</td></tr>').join('') + '</table>';
  exportPdf(h, 'AMJB_Laporan_' + from + '_' + to);
}

/* ============================== PENGATURAN ============================== */
const LISTS = [['KAT_BIAYA', 'Kategori biaya operasional', 'Dipakai pada form biaya.'], ['KAT_PRIBADI_MASUK', 'Kategori pemasukan pribadi', ''], ['KAT_PRIBADI_KELUAR', 'Kategori pengeluaran pribadi', ''], ['JENIS_KAYU', 'Jenis kayu', 'Pilihan pada form transaksi kayu.'], ['METODE_BAYAR', 'Metode pembayaran', '“Tempo” = dibayar belakangan (menjadi utang/piutang).']];
RENDER.pengaturan = function (el) {
  const admin = isAdmin(), tab = admin ? S.ui.f.atur.tab : 'akun';
  let body = '';
  if (tab === 'akun') {
    body = '<div class="card"><div class="card-h"><div><h3>' + ic('users') + 'Akun pengguna</h3><p>Masuk memakai PIN 6 digit. Ganti PIN awal yang dibuat otomatis saat setup.</p></div></div>' +
      S.users.map(u => '<div class="user-row"><span class="avatar">' + esc(initials(u.Nama)) + '</span><div class="grow"><b>' + esc(u.Nama) + '</b> ' + (u.ID === S.me.id ? '<span class="chip chip-ok">Anda</span> ' : '') + '<span class="pill ' + (u.Peran === 'admin' ? 'pill-warn' : 'pill-neutral') + '">' + (u.Peran === 'admin' ? 'Admin' : 'Staf') + '</span>' + (u.Aktif ? '' : ' <span class="pill pill-bad">Nonaktif</span>') + '<div class="mute" style="font-size:12px">' + esc(u.Jabatan || '—') + '</div></div><div class="row wrap">' +
        (admin ? '<button class="btn btn-ghost btn-sm" data-act="user-edit" data-id="' + esc(u.ID) + '">' + ic('pencil') + ' Ubah</button>' : '') +
        (admin || u.ID === S.me.id ? '<button class="btn btn-soft btn-sm" data-act="user-pin" data-id="' + esc(u.ID) + '">' + ic('key-round') + ' ' + (u.ID === S.me.id ? 'Ubah PIN' : 'Reset PIN') + '</button>' : '') + '</div></div>').join('') + '</div>';
  } else if (tab === 'kategori') {
    body = '<div class="grid g-2">' + LISTS.map(L2 => { const list = setList(L2[0]); return '<div class="card"><div class="card-h"><div><h3>' + esc(L2[1]) + '</h3>' + (L2[2] ? '<p>' + esc(L2[2]) + '</p>' : '') + '</div></div><div class="tag-edit">' + list.map((x, i) => '<span class="tag">' + esc(x) + '<button type="button" data-act="tag-del" data-k="' + L2[0] + '" data-i="' + i + '" aria-label="Hapus ' + esc(x) + '">' + ic('x') + '</button></span>').join('') + '</div><div class="row" style="margin-top:14px"><input class="input" id="tag-in-' + L2[0] + '" maxlength="40" placeholder="Tambah item…" autocomplete="off" data-enter="tag-add" data-k="' + L2[0] + '"><button class="btn btn-primary" data-act="tag-add" data-k="' + L2[0] + '">' + ic('plus') + '</button></div></div>'; }).join('') + '</div>';
  } else {
    body = '<div class="grid g-2"><div class="card"><div class="card-h"><div><h3>' + ic('sliders-horizontal') + 'Pengaturan umum</h3></div></div><div class="stack" style="gap:16px">' +
      '<div class="field"><label class="lbl">Nama aplikasi</label><input class="input" id="set-name" maxlength="30" value="' + esc(S.set.APP_NAME || 'AMJB') + '"></div>' +
      '<div class="field"><label class="lbl">Teks di bawah nama</label><input class="input" id="set-tagline" maxlength="30" value="' + esc(S.set.APP_TAGLINE !== undefined ? S.set.APP_TAGLINE : 'AGRO FINTECH') + '" placeholder="mis. Jual Beli Sawit & Kayu"></div>' +
      '<div class="field"><label class="lbl">Logo</label><div class="row" style="gap:12px;align-items:center"><div class="logo-prev">' + (S.set.APP_LOGO ? '<img alt="Logo" src="' + S.set.APP_LOGO + '">' : ic('sprout')) + '</div><div class="stack" style="gap:8px"><label class="btn btn-soft btn-sm" style="cursor:pointer">' + ic('image') + ' Pilih logo<input type="file" id="set-logo-file" accept="image/*" hidden></label>' + (S.set.APP_LOGO ? '<button class="btn btn-ghost btn-sm" data-act="logo-del">' + ic('trash-2') + ' Hapus logo</button>' : '') + '</div></div><span class="hint">Tersimpan langsung. Gambar persegi lebih bagus.</span></div>' +
      '<div class="field"><label class="lbl">Target laba bersih per bulan</label><div class="input-group"><span class="pre">Rp</span><input class="input money" id="set-target" inputmode="numeric" value="' + esc(fmtInput(setNum('TARGET_LABA', 0), 0)) + '" data-money="1"></div><span class="hint">Isi 0 untuk menonaktifkan indikator target di dashboard.</span></div>' +
      '<div class="field"><label class="lbl">Potongan awal TBS (%)</label><div class="input-group"><input class="input money" id="set-pot" inputmode="decimal" value="' + esc(fmtInput(setNum('POTONGAN_DEFAULT', 3), 2)) + '" data-money="2"><span class="suf">%</span></div></div>' +
      '<button class="btn btn-primary" data-act="save-umum">' + ic('check') + ' Simpan pengaturan</button></div></div>' +
      '<div class="stack"><div class="card"><div class="card-h"><div><h3>' + ic('sun') + 'Tampilan &amp; data</h3></div></div><div class="stack" style="gap:14px"><div class="row between"><span>Tema</span>' + seg([{ v: 'dark', l: 'Gelap', i: 'moon' }, { v: 'light', l: 'Terang', i: 'sun' }], document.documentElement.getAttribute('data-theme'), 'data-act="set-theme"') + '</div>' +
      '<button class="btn btn-ghost btn-block" data-act="refresh-data">' + ic('refresh-cw') + ' Muat ulang dari Google Sheets</button><span class="hint mute">Gunakan bila Anda mengubah data langsung di spreadsheet.</span></div></div>' +
      '<div class="card"><div class="card-h"><div><h3>' + ic('shield-check') + 'Keamanan &amp; penyimpanan</h3></div></div><div class="stack" style="gap:8px;font-size:13px" class="mute"><div class="row">' + ic('hard-drive') + '<span>Database: Google Sheets pemilik aplikasi</span></div><div class="row">' + ic('image') + '<span>Foto nota: folder Google Drive “Nota &amp; Timbangan”</span></div><div class="row">' + ic('key-round') + '<span>Rahasia sesi &amp; ID penyimpanan tersimpan di Script Properties (tidak di kode/Sheets).</span></div></div></div></div></div>';
  }
  el.innerHTML = pageHead('<span class="chip chip-ok"><span class="dot"></span>Konfigurasi</span>', 'Pengaturan', 'Kelola akun, kategori, dan preferensi aplikasi.', '<button class="btn btn-ghost" data-act="logout">' + ic('log-out') + ' Keluar</button>') +
    (admin ? '<div class="tabs" role="tablist">' + [['akun', 'Akun & Keamanan'], ['kategori', 'Kategori'], ['umum', 'Umum']].map(t => '<button role="tab" class="' + (tab === t[0] ? 'on' : '') + '" data-act="fset" data-fk="atur" data-ff="tab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' : '') + body;
};
async function saveSetting(key, value, silent) {
  const old = S.set[key], isArr = Array.isArray(value);
  S.set[key] = isArr ? JSON.stringify(value) : String(value); markDirty(); renderChrome(); renderCurrent();
  const res = await call('atur', { kunci: key, nilai: value });
  if (!res.success) { S.set[key] = old; markDirty(); renderCurrent(); toast('error', 'Gagal menyimpan', res.code === 'NET' ? 'Butuh koneksi internet.' : res.message); return false; }
  S.set[key] = res.data.nilai; saveCache(); if (!silent) toast('success', 'Pengaturan disimpan'); return true;
}
function userEditForm(u) {
  openForm({
    title: 'Ubah pengguna', sub: u.Nama, values: { Nama: u.Nama, Jabatan: u.Jabatan || '', Peran: u.Peran, Aktif: u.Aktif ? 'y' : 'n' },
    sections: [{ fields: [{ name: 'Nama', label: 'Nama', req: true, type: 'text', full: true, max: 40 }, { name: 'Jabatan', label: 'Jabatan', type: 'text', full: true, max: 40, ph: 'mis. Pemilik' },
      { name: 'Peran', label: 'Peran', type: 'seg', opts: [{ v: 'admin', l: 'Admin' }, { v: 'staf', l: 'Staf' }] }, { name: 'Aktif', label: 'Status', type: 'seg', opts: [{ v: 'y', l: 'Aktif' }, { v: 'n', l: 'Nonaktif' }] }] }],
    validate: V => String(V.Nama || '').trim() ? {} : { Nama: 'Nama wajib diisi.' },
    submit: async V => {
      const res = await call('user.simpan', { ID: u.ID, Nama: V.Nama, Jabatan: V.Jabatan, Peran: V.Peran, Aktif: V.Aktif === 'y' });
      if (!res.success) return { error: res.code === 'NET' ? 'Butuh koneksi internet.' : res.message };
      S.users = res.data; if (u.ID === S.me.id) { const me = S.users.find(x => x.ID === u.ID); S.me.nama = me.Nama; S.me.peran = me.Peran; saveSession(); }
      markDirty(); renderChrome(); renderCurrent(); saveCache(); toast('success', 'Pengguna diperbarui');
    }
  });
}
function pinForm(u) {
  const self = u.ID === S.me.id;
  openForm({
    title: self ? 'Ubah PIN' : 'Reset PIN — ' + u.Nama, sub: 'PIN terdiri dari 6 digit angka', values: { pinLama: '', pinBaru: '', pinUlang: '' }, okText: 'Simpan PIN',
    sections: [{ fields: (self ? [{ name: 'pinLama', label: 'PIN lama', req: true, type: 'pin', full: true }] : []).concat([{ name: 'pinBaru', label: 'PIN baru', req: true, type: 'pin', full: true }, { name: 'pinUlang', label: 'Ulangi PIN baru', req: true, type: 'pin', full: true }]) }],
    validate: V => { const e = {}; if (self && !/^\d{6}$/.test(V.pinLama)) e.pinLama = 'PIN lama 6 digit.'; if (!/^\d{6}$/.test(V.pinBaru)) e.pinBaru = 'PIN harus 6 digit angka.'; else if (V.pinBaru !== V.pinUlang) e.pinUlang = 'PIN tidak sama.'; return e; },
    submit: async V => {
      const res = await call('user.pin', { ID: u.ID, pinLama: V.pinLama, pinBaru: V.pinBaru });
      if (!res.success) return { error: res.code === 'NET' ? 'Butuh koneksi internet.' : res.message };
      if (res.data && res.data.token) { S.token = res.data.token; saveSession(); }
      toast('success', 'PIN diperbarui', self ? 'Gunakan PIN baru saat masuk berikutnya.' : u.Nama + ' harus masuk ulang.');
    }
  });
}

/* ============================== MENU & AKSI ============================== */
const QUICK = [['sawit', 'arrow-down-right', 'Beli Sawit', 'Dari petani / pemasok', 'Beli'], ['sawit', 'arrow-up-right', 'Jual Sawit ke PKS', 'Timbangan kita & PKS', 'Jual'], ['kayu', 'arrow-down-right', 'Beli Kayu', 'Dari pemasok', 'Beli'], ['kayu', 'arrow-up-right', 'Jual Kayu', 'Ke pembeli', 'Jual'], ['biaya', 'receipt', 'Catat Biaya', 'BBM, upah, servis'], ['modal', 'piggy-bank', 'Modal Usaha', 'Transfer dari saldo pribadi'], ['pribadi', 'wallet', 'Keuangan Pribadi', 'Pemasukan / pengeluaran'], ['mitra', 'handshake', 'Mitra Baru', 'Pemasok atau pembeli']];
const menuBtns = items => items.map(i => '<button data-act="' + i[0] + '"' + (i[4] ? ' data-k="' + i[4] + '"' : '') + (i[5] ? ' data-p="' + i[5] + '"' : '') + (i[6] ? ' data-tp="' + i[6] + '"' : '') + '>' + ic(i[1]) + '<span><b style="display:block">' + i[2] + '</b>' + (i[3] ? '<small class="mute">' + i[3] + '</small>' : '') + '</span></button>').join('');
function openMenu(anchor, title, html, owner) {
  if (popEl && popEl.dataset.owner === owner) { closePopover(); return; }
  if (window.innerWidth < 768) { openModal('<h3>' + esc(title) + '</h3><div class="popover" style="position:static;box-shadow:none;border:0;background:none;padding:0;animation:none;min-width:0;backdrop-filter:none">' + html + '</div>', { cls: 'menu-modal' }); return; }
  const p = openPopover(anchor, html); p.dataset.owner = owner;
}
function openFormFor(k, rec, jenis, tipe) {
  if (k === 'sawit') sawitForm(rec, tipe ? { Tipe: tipe } : null); else if (k === 'kayu') kayuForm(rec, tipe ? { Tipe: tipe } : null); else if (k === 'biaya') biayaForm(rec); else if (k === 'pribadi') pribadiForm(rec, jenis); else if (k === 'mitra') mitraForm(rec); else if (k === 'modal') modalForm(rec);
}
function dynRender(k) {
  if (k === 'sawit' || k === 'kayu') renderTxnDyn(k); else if (k === 'biaya') renderBiayaDyn(); else if (k === 'pribadi') renderPribadiDyn(); else if (k === 'lap') renderLapDetailDyn();
  else if (k === 'mitra') renderCurrent(); else renderCurrent();
}
function periodChanged() { Object.keys(S.ui.f).forEach(k => { if ('p' in S.ui.f[k]) S.ui.f[k].p = 1; }); markDirty(); renderChrome(); renderCurrent(); }
function toggleTheme(to) {
  const cur = document.documentElement.getAttribute('data-theme'), n = to || (cur === 'dark' ? 'light' : 'dark');
  document.documentElement.setAttribute('data-theme', n); try { localStorage.setItem('amjb_theme', n); } catch (e) { /* */ }
  const m = $('meta[name="theme-color"]'); if (m) m.content = n === 'dark' ? '#0b1120' : '#f8fafc';
  markDirty(); renderChrome(); renderCurrent();
}

const ACT = {
  'go': t => go(t.dataset.p),
  'close-layer': () => popLayer(),
  'fset': t => { const f = S.ui.f[t.dataset.fk]; f[t.dataset.ff] = t.dataset.v; if ('p' in f) f.p = 1; renderCurrent(); },
  'page': t => { S.ui.f[t.dataset.k].p = +t.dataset.p; dynRender(t.dataset.k); const tb = $('#' + t.dataset.k + '-tbl') || $('#lap-dyn'); if (tb && tb.getBoundingClientRect().top < 0) tb.scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  'period-prev': () => { if (S.ui.all) { S.ui.all = false; S.ui.ym = thisYM(); } else S.ui.ym = addMonth(S.ui.ym, -1); periodChanged(); },
  'period-next': () => { if (S.ui.all || S.ui.ym >= thisYM()) return; S.ui.ym = addMonth(S.ui.ym, 1); periodChanged(); },
  'period-pick': t => {
    if (popEl && popEl.dataset.owner === 'period') return closePopover();
    let h = '<button data-act="period-set" data-v="all">' + ic('infinity') + '<span><b>Semua waktu</b></span></button><hr>';
    for (let i = 0; i < 12; i++) { const ym = addMonth(thisYM(), -i); h += '<button data-act="period-set" data-v="' + ym + '">' + ic(!S.ui.all && S.ui.ym === ym ? 'check' : 'calendar') + '<span><b>' + fmtYM(ym) + '</b></span></button>'; }
    const p = openPopover(t, h, { align: 'left' }); p.dataset.owner = 'period'; p.style.maxHeight = '60vh'; p.style.overflowY = 'auto';
  },
  'period-set': t => { if (t.dataset.v === 'all') S.ui.all = true; else { S.ui.all = false; S.ui.ym = t.dataset.v; } periodChanged(); },
  'theme': () => toggleTheme(),
  'set-theme': t => toggleTheme(t.dataset.v),
  'quick-menu': t => openMenu(t, 'Transaksi baru', menuBtns(QUICK.map(q => ['new', q[1], q[2], q[3], q[0], '', q[4]])), 'quick'),
  'more-menu': t => openMenu(t, 'Menu', menuBtns([['go', 'receipt', 'Biaya Operasional', '', '', 'biaya'], ['go', 'handshake', 'Mitra & Utang', '', '', 'mitra'], ['go', 'wallet', 'Keuangan Pribadi', '', '', 'pribadi'], ['go', 'trending-up', 'Laporan Laba Rugi', '', '', 'laporan'], ['go', 'settings', 'Pengaturan', '', '', 'pengaturan'], ['harga-open', 'tags', 'Harga TBS & Brondol', ''], ['hk-open', 'trees', 'Daftar Harga Kayu', ''], ['sync-open', 'cloud', 'Sinkronisasi', S.queue.length ? S.queue.length + ' menunggu' : 'Semua tersinkron'], ['theme', 'sun', 'Ganti tema', ''], ['logout', 'log-out', 'Keluar', '']]), 'more'),
  'user-menu': t => openMenu(t, S.me.nama, '<div style="padding:10px 12px"><b>' + esc(S.me.nama) + '</b><div class="mute" style="font-size:12px">' + (S.me.peran === 'admin' ? 'Admin' : 'Staf') + '</div></div><hr>' + menuBtns([['user-pin-me', 'key-round', 'Ubah PIN', ''], ['sync-open', 'cloud', 'Sinkronisasi', S.queue.length ? S.queue.length + ' menunggu' : ''], ['theme', 'sun', 'Ganti tema', ''], ['logout', 'log-out', 'Keluar', '']]), 'user'),
  'user-pin-me': () => pinForm(S.users.find(u => u.ID === S.me.id) || { ID: S.me.id, Nama: S.me.nama }),
  'new': t => { FRM.lastV = null; openFormFor(t.dataset.k, null, t.dataset.j, t.dataset.tp); },
  'edit': t => { const r = findRec(t.dataset.t, t.dataset.id); if (r && canEdit(t.dataset.t, r)) { if (DETAIL.item) popLayer(DETAIL.item); openFormFor(t.dataset.t, r); } },
  'detail': t => { if (SEARCH) popLayer(SEARCH); openDetail(t.dataset.t, t.dataset.id); },
  'del': async t => {
    const tb = t.dataset.t, id = t.dataset.id, r = findRec(tb, id); if (!r || !canDelete(tb, r)) return;
    if (tb === 'mitra' && mitraSaldo(id).n > 0) return toast('warning', 'Mitra tidak bisa dihapus', 'Sudah punya transaksi. Nonaktifkan lewat menu Ubah.');
    const nm = r.NoTiket || r.NoNota || r.Kategori || r.Nama || (tb === 'modal' ? (r.Jenis === 'Tarik' ? 'Penarikan ' : 'Modal ') + rp(r.Nominal) : '');
    if (!await confirmDlg({ title: 'Hapus ' + TLABEL[tb].toLowerCase() + '?', text: nm + ' akan dihapus permanen dari Google Sheets' + ((tb === 'sawit' || tb === 'kayu') ? ' beserta riwayat pembayarannya' : '') + '.', ok: 'Hapus', danger: true })) return;
    if (DETAIL.item && DETAIL.t === tb && DETAIL.id === id) popLayer(DETAIL.item);
    enqueue('hapus', { tabel: tb, id, owner: S.me.id }, null); toast('success', 'Terhapus', nm);
  },
  'bayar': t => { const r = findRec(t.dataset.t, t.dataset.id); if (r && r.Sisa > 0) { if (DETAIL.item) popLayer(DETAIL.item); bayarForm(t.dataset.t, r); } },
  'show-foto': t => showFoto(t.dataset.id),
  'export-list': t => exportList(t.dataset.k),
  'modal-edit': t => { const r = findRec('modal', t.dataset.id); if (r && canEdit('modal', r)) modalForm(r); },
  'logo-del': async () => { if (await saveSetting('APP_LOGO', '', true)) toast('success', 'Logo dihapus'); },
  'hk-open': () => openHargaKayu(),
  'hk-save': () => hkSave(),
  'hk-new': () => { hkReset(); hkRender(); },
  'hk-sat': t => { HK.v.Satuan = t.dataset.v; hkRender(); },
  'hk-edit': t => { const h = (S.db.hargakayu || []).find(x => x.ID === t.dataset.id); if (!h) return; HK.id = h.ID; HK.v = { Nama: h.Nama, Jenis: h.Jenis || '', Ukuran: h.Ukuran || '', Satuan: h.Satuan, Beli: h.HargaBeli || '', Jual: h.HargaJual || '' }; hkRender(); const b = $('#hk-body', HK.item.el); if (b) b.scrollTo({ top: 0, behavior: 'smooth' }); },
  'hk-del': t => hkDel(t.dataset.id),
  'harga-open': () => openHarga(),
  'harga-save': () => hargaSave(),
  'harga-edit': t => { hargaLoad(t.dataset.d); hargaRender(); const b = $('#harga-body', HG.item.el); if (b) b.scrollTo({ top: 0, behavior: 'smooth' }); },
  'harga-del': t => hargaDel(t.dataset.d),
  'search-open': () => openSearch(),
  'sync-open': () => openSync(),
  'sync-now': async () => { S.queue.forEach(q => { if (q.status === 'gagal') { q.status = 'antri'; q.pesan = ''; } }); S.online = navigator.onLine; saveQueue(); await pump(); await pull(true); updateSyncUI(); },
  'q-retry': t => { const q = S.queue.find(x => x.qid === t.dataset.q); if (q) { q.status = 'antri'; q.pesan = ''; saveQueue(); updateSyncUI(); pump(); } },
  'q-drop': t => { S.queue = S.queue.filter(x => x.qid !== t.dataset.q); saveQueue(); updateSyncUI(); pull(true, true); },
  'q-fix': t => { const q = S.queue.find(x => x.qid === t.dataset.q); if (!q || !q.local) return; S.queue = S.queue.filter(x => x !== q); saveQueue(); if (SYNC) popLayer(SYNC); const old = Object.assign({}, q.local); delete old._q; setTimeout(() => openFormFor(q.payload.tabel, old), 260); },
  'tag-add': t => { const k = t.dataset.k, inp = $('#tag-in-' + k), v = inp ? inp.value.trim() : ''; if (!v) return; const l = setList(k); if (l.some(x => x.toLowerCase() === v.toLowerCase())) return toast('warning', 'Sudah ada', v); if (l.length >= 40) return toast('warning', 'Terlalu banyak', 'Maksimal 40 item.'); l.push(v); saveSetting(k, l, true); },
  'tag-del': t => { const k = t.dataset.k, l = setList(k); if (l.length <= 1) return toast('warning', 'Minimal satu item', 'Daftar tidak boleh kosong.'); l.splice(+t.dataset.i, 1); saveSetting(k, l, true); },
  'save-umum': async t => { t.disabled = true; const name = $('#set-name').value.trim(), target = parseNum($('#set-target').value), pot = parseNum($('#set-pot').value); if (!name) { t.disabled = false; return toast('warning', 'Nama aplikasi wajib diisi'); } if (pot < 0 || pot > 100) { t.disabled = false; return toast('warning', 'Potongan 0–100%'); } const tag = $('#set-tagline').value.trim(); await saveSetting('APP_TAGLINE', tag, true); const a = await saveSetting('APP_NAME', name, true), b = await saveSetting('TARGET_LABA', target, true), c = await saveSetting('POTONGAN_DEFAULT', pot, true); t.disabled = false; if (a && b && c) toast('success', 'Pengaturan disimpan'); },
  'user-edit': t => { const u = S.users.find(x => x.ID === t.dataset.id); if (u) userEditForm(u); },
  'user-pin': t => { const u = S.users.find(x => x.ID === t.dataset.id); if (u) pinForm(u); },
  'refresh-data': async () => { if (isAdmin()) await call('cache.segar', {}); await pull(true); },
  'logout': () => logout(),
  'lap-export': () => lapExport(),
  'lap-pdf': () => lapPdf()
};

/* ============================== INIT ============================== */
function resizeLogo(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader(); fr.onerror = rej;
    fr.onload = () => {
      const img = new Image(); img.onerror = rej;
      img.onload = () => {
        const c = document.createElement('canvas'), N = 128, sc = Math.min(1, N / Math.max(img.width, img.height));
        c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let u = c.toDataURL('image/png'); if (u.length > 38000) u = c.toDataURL('image/jpeg', 0.85);
        u.length > 38000 ? rej(new Error('Gambar terlalu besar.')) : res(u);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function bindEvents() {
  document.addEventListener('change', async e => {
    if (e.target.id !== 'set-logo-file') return;
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { const u = await resizeLogo(f); if (await saveSetting('APP_LOGO', u, true)) toast('success', 'Logo diganti'); } catch (err) { toast('error', 'Logo gagal dipakai', 'Coba gambar lain.'); }
    e.target.value = '';
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]');
    if (!t) { if (popEl && !e.target.closest('.popover')) closePopover(); return; }
    const a = t.dataset.act, fn = ACT[a]; if (!fn) return;
    const menu = t.closest('.menu-modal'), inPop = t.closest('.popover');
    if (popEl && !(a === 'quick-menu' || a === 'user-menu' || a === 'period-pick')) closePopover();
    fn(t, e);
    if (menu) { const it = LAYER.find(l => l.el === menu); if (it) popLayer(it); }
    if (inPop && !(a === 'quick-menu')) closePopover();
  });
  document.addEventListener('input', e => {
    const el = e.target.closest('[data-fk][data-live]'); if (el) liveFilter(el);
    const m = e.target.closest('[data-money]'); if (m) liveFmt(m, +m.dataset.money === 2 ? 2 : 0);
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-fk]'); if (!el || el.dataset.live) return;
    const f = S.ui.f[el.dataset.fk]; f[el.dataset.ff] = el.value; if ('p' in f) f.p = 1; renderCurrent();
  });
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { e.preventDefault(); const b = $('[data-act="' + e.target.dataset.enter + '"][data-k="' + e.target.dataset.k + '"]'); if (b) b.click(); return; }
    if (e.key === 'Escape') { if (popEl) closePopover(); else if (LAYER.length) popLayer(); return; }
    if (!$('#login').hidden) {
      if (/^\d$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('B'); else if (e.key === 'Enter') doLogin();
      return;
    }
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openSearch(); }
  });
  $('#btnSearch').addEventListener('click', openSearch); $('#btnSearchM').addEventListener('click', openSearch);
  $('#loginUsers').addEventListener('click', e => { const b = e.target.closest('[data-uid]'); if (!b) return; L.uid = b.dataset.uid; $$('.u-opt').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); L.pin = ''; drawPin(); });
  $('#keypad').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) pinKey(b.dataset.k); });
  $('#pinToggle').addEventListener('click', () => { L.show = !L.show; $('#pinToggle').innerHTML = ic(L.show ? 'eye' : 'eye-off') + ' <span>' + (L.show ? 'Tampilkan' : 'Sembunyikan') + '</span>'; refreshIcons(); drawPin(); });
  $('#loginBtn').addEventListener('click', doLogin);
  window.addEventListener('online', () => { S.online = true; updateSyncUI(); pump(); pull(false, true); });
  window.addEventListener('offline', () => { S.online = false; updateSyncUI(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token) { pump(); pull(false, true); } });
}
const liveFilter = debounce(el => { const k = el.dataset.fk, f = S.ui.f[k]; f[el.dataset.ff] = el.value; if ('p' in f) f.p = 1; dynRender(k); }, 110);

function init() {
  bindEvents(); refreshIcons();
  const sess = lsGet('amjb_sess', null);
  if (sess && sess.token && sess.me && sess.exp > Date.now()) {
    const c = lsGet('amjb_cache_' + sess.me.id, null);
    if (c) {
      S.token = sess.token; S.me = sess.me; S.db = Object.assign(EMPTY_DB(), c.db); S.vers = c.vers || {}; S.users = c.users || []; S.set = c.set || {}; S.lastSync = c.t || 0;
      S.queue = lsGet('amjb_queue', []).filter(q => !q.owner || q.owner === S.me.id);
      applyQueueToDb(); showApp(); pull(false, true); return;
    }
  }
  S.queue = lsGet('amjb_queue', []);
  window.BOOT = lsGet('amjb_boot', null) || {};
  showLogin();
  loadBoot();
}
/** Ambil daftar pengguna untuk layar login dari GAS (GET). Cache lokal agar login langsung muncul. */
function loadBoot() {
  if (!gasSiap()) { const m = $('#loginSetupMsg'); if (m) m.textContent = 'Alamat server belum diisi. Edit js/config.js lalu unggah ulang.'; return; }
  fetch(gasUrl() + '?aksi=boot').then(r => r.json()).then(r => {
    if (!r || !r.success || !r.data) return;
    window.BOOT = r.data; lsSet('amjb_boot', r.data);
    if (!$('#login').hidden && !L.pin && !L.busy) initLogin();
  }).catch(() => {});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();
