// ============ MODUL BERSAMA (dipakai semua halaman) ============
let _refreshPromise = null;

async function refreshTokenSafe() {
  if (_refreshPromise) return _refreshPromise;
  _refreshPromise = (async () => {
    try {
      const { data, error } = await sb.auth.refreshSession();
      if (error || !data?.session?.access_token) return null;
      return data.session.access_token;
    } catch (e) {
      return null;
    } finally {
      _refreshPromise = null;
    }
  })();
  return _refreshPromise;
}

async function fetchWithAutoRefresh(url, opts = {}) {
  const urlStr = typeof url === 'string' ? url : (url?.url || '');
  const isAuthReq = /\/auth\/v1\//i.test(urlStr);
  const reqOpts = { ...opts, cache: 'no-store' };

  let res = await fetch(url, reqOpts);

  // Jika token kedaluwarsa (401 JWT expired) pada request data, perbarui sesi otomatis lalu ulangi request
  if (!isAuthReq && res.status === 401) {
    let isJwtErr = false;
    try {
      const txt = await res.clone().text();
      isJwtErr = /jwt|expired|pgrst301|unauthorized|invalid/i.test(txt);
    } catch (e) {
      isJwtErr = true;
    }
    if (isJwtErr) {
      const hdrs = new Headers(reqOpts.headers || (url instanceof Request ? url.headers : undefined));
      const auth = hdrs.get('authorization') || '';
      if (auth.startsWith('Bearer ') && auth !== 'Bearer ' + SUPABASE_ANON_KEY) {
        const newToken = await refreshTokenSafe();
        if (newToken) {
          hdrs.set('Authorization', 'Bearer ' + newToken);
          res = await fetch(url, { ...reqOpts, headers: hdrs });
        }
      }
    }
  }
  return res;
}

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false
  },
  global: {
    fetch: fetchWithAutoRefresh
  }
});

// Jaga sesi tetap segar sebelum kedaluwarsa (saat kembali ke tab, online lagi, atau tiap 10 menit)
async function ensureFreshSession(force = false) {
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return null;
    const now = Math.floor(Date.now() / 1000);
    const exp = session.expires_at || 0;
    if (force || (exp && exp - now < 600)) {
      const token = await refreshTokenSafe();
      if (token) {
        const { data } = await sb.auth.getSession();
        return data?.session || session;
      }
      return null;
    }
    return session;
  } catch (e) {
    return null;
  }
}

let _lastKeepAlive = 0;
function keepSessionAlive() {
  const now = Date.now();
  if (now - _lastKeepAlive < 30000) return;
  _lastKeepAlive = now;
  ensureFreshSession(false);
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') keepSessionAlive();
  });
}
if (typeof window !== 'undefined') {
  window.addEventListener('focus', keepSessionAlive);
  window.addEventListener('online', keepSessionAlive);
  setInterval(() => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      ensureFreshSession(false);
    }
  }, 10 * 60 * 1000);
}

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const tgl = d => { if (!d) return '..............'; const [y, m, x] = d.split('-'); return `${+x} ${BULAN[m - 1]} ${y}`; };
const has = (a, id) => (a || []).map(Number).includes(Number(id));
let ME, CFG;

function toast(m, err) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = m;
  document.body.appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 3500);
}
// Cek hasil query Supabase. Error dicatat di console (F12) dan ditampilkan.
function chk(r) {
  if (r.error) {
    console.error('[Supabase]', r.error);
    const msg = String(r.error.message || '');
    if (/jwt\s*expired|invalid\s*jwt|pgrst301/i.test(msg)) {
      toast('Sesi login telah habis. Buka halaman login di tab baru lalu masuk ulang, kemudian klik Simpan lagi agar ketikan tidak hilang.', 1);
    } else {
      toast(msg || 'Terjadi kesalahan', 1);
    }
    r.error.shown = 1;
    throw r.error;
  }
  return r.data;
}
// Ambil semua baris (Supabase membatasi 1000 baris per request)
async function all(build) {
  let out = [], from = 0;
  for (;;) { const r = chk(await build().range(from, from + 999)); out = out.concat(r); if (r.length < 1000) break; from += 1000; }
  return out;
}
// Skala otomatis: tiap rapor (.sheet) diperkecil secukupnya agar pas satu halaman F4 potret (margin 10 mm)
function fitSheets(pageW = 195, pageH = 306) {
  const MM = 96 / 25.4, W = pageW * MM, H = pageH * MM, box = $('#print');
  box.classList.add('measure');                       // ditampilkan di luar layar hanya untuk mengukur
  box.querySelectorAll('.sheet').forEach(sh => {
    const el = sh.firstElementChild; el.style.transformOrigin = 'top left'; let s = 1;
    for (; s > 0.4; s = Math.round((s - 0.02) * 100) / 100) {
      el.style.width = (W / s) + 'px'; el.style.transform = `scale(${s})`;
      if (el.offsetHeight * s <= H - 24) break;   // sisakan ruang agar garis bawah tidak terpotong
    }
    sh.style.height = Math.min(H, Math.ceil(el.offsetHeight * s) + 18) + 'px';   // +18px cadangan jika hasil cetak sedikit lebih tinggi
  });
  box.classList.remove('measure');
}
const logit = t => sb.from('log').insert({ teks: t }).then(() => {}, () => {}); // .then() wajib agar query terkirim
const fail = e => { if (!e.shown) toast(e.message || 'Terjadi kesalahan', 1); console.error(e); };

// ---------- Excel ----------
function pickX(cb) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xls,.csv';
  i.onchange = async () => {
    const wb = XLSX.read(await i.files[0].arrayBuffer());
    const rs = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
    cb(rs.map(r => { const o = {}; for (const k in r) o[String(k).trim().toLowerCase()] = String(r[k]).trim(); return o; }));
  };
  i.click();
}
function tpl(name, cols, rows) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cols, ...rows]), 'Data');
  XLSX.writeFile(wb, name + '.xlsx');
}

// ---------- Menu & sidebar: lihat js/sidebar.js ----------
function headInfo() {
  $('#who').textContent = ME.nama + ' • ' + ME.jabatan;
  $('#ta').textContent = `TA ${CFG.tahun_ajaran} • Semester ${CFG.semester == 1 ? 'Ganjil' : 'Genap'}`;
  $('#sn').textContent = CFG.sekolah_nama || 'Rapor Digital';
  simpanUI(); // simpan cache sidebar (js/sidebar.js)
}
async function logout() { sessionStorage.removeItem('rapor_ui'); sessionStorage.removeItem('rapor_ind'); await sb.auth.signOut(); location.replace('index.html'); }

// Dipanggil di awal setiap halaman. Mengembalikan profil, atau null jika dialihkan.
async function init(opt = {}) {
  try {
    let { data: { session } } = await sb.auth.getSession();
    if (!session) { sessionStorage.removeItem('rapor_ui'); location.replace('index.html'); return null; }
    const fresh = await ensureFreshSession(false);
    if (fresh) session = fresh;
    ME = chk(await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle());
    if (!ME) { toast('Profil akun belum dibuat. Jalankan sql/02_admin.sql atau hubungi admin.', 1); await sb.auth.signOut(); setTimeout(() => location.replace('index.html'), 2500); return null; }
    CFG = Object.fromEntries(chk(await sb.from('setting').select('*').neq('k', 'logo')).map(x => [x.k, x.v]));
    ME.wali = /wali/i.test(ME.jabatan || '') ? ((ME.kelas || '').split(',')[0].trim() || null) : null;
    ME.tahfidz = /tahfidz/i.test(ME.jabatan || '');
    const m = MENU.find(x => x[0] == FILE);
    if (m && !boleh(m[3])) { location.replace('dashboard.html'); return null; }
    renderMenu();
    headInfo();
    return ME;
  } catch (e) { fail(e); return null; }
}
