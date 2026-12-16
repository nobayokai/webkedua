// Guru: KKM & tujuan pembelajaran per mapel (TP dipisah per semester)
// Dilengkapi fitur Generate KKM & TP otomatis dari Rekap TP (Google Sheet / rekap_tp.html)
const REKAP_TP_GAS_URL = 'https://script.google.com/macros/s/AKfycby4w7PBty7uJpJh-2jOZZePkjyx5y36VsEniHchw4f44ogYQdfiIe14TKQKUfU7o36hJA/exec';

let MAPEL_LIST = [];
let GAS_OPT_CACHE = null;
let GAS_KELAS_CACHE = null;
let GEN_TP_STATE = { mapelId: null, kkm: null, tps: [], info: null };

(async () => { if (await init()) render(); })();
const SMT = () => +CFG.semester;
const tpRow = (id, t) => `<div class="tprow" data-id="${id}"><input value="${esc(t)}" placeholder="mis. memahami konsep dasar komputer"><button type="button" class="btn sm del" onclick="this.parentNode.remove()">✕</button></div>`;

async function render() {
  let M;
  try {
    M = chk(await (ME.role == 'guru'
      ? sb.from('mapel').select('*,tp(id,teks,semester)').eq('guru_id', ME.id)
      : sb.from('mapel').select('*,tp(id,teks,semester)')
    ).order('kelas').order('urutan'));
  } catch (e) { return fail(e); }

  MAPEL_LIST = M || [];
  const nm = SMT() == 1 ? 'Ganjil' : 'Genap';
  $('#content').innerHTML = `<div class="card"><b>Semester aktif: ${nm}.</b> <span class="muted">Daftar tujuan pembelajaran di bawah khusus semester ${nm}. Saat admin mengganti semester aktif, yang tampil adalah TP semester tersebut. Gunakan tombol <b>⚡ Generate KKM & TP</b> pada tiap mapel untuk mengambil KKM dan TP langsung dari aplikasi Rekap TP.</span></div>` +
  (MAPEL_LIST.map(m => `<div class="card" data-m="${m.id}">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
      <h4 style="margin:0">${esc(m.nama)} <small class="muted">• Kelas ${esc(m.kelas)}</small></h4>
      <button type="button" class="btn sm" style="background:#0ea5e9;border-color:#0ea5e9;color:#fff" onclick="openGenKkmTp(${m.id})">⚡ Generate KKM & TP</button>
    </div>
    <div style="max-width:180px"><label class="muted">KKM</label><input type="number" min="0" max="100" class="kkm" value="${m.kkm}"></div>
    <label class="muted" style="display:block;margin-top:12px">Tujuan Pembelajaran Semester ${nm}</label>
    <div class="tps">${(m.tp || []).filter(t => t.semester == SMT()).sort((a, b) => a.id - b.id).map(t => tpRow(t.id, t.teks)).join('')}</div>
    <button type="button" class="btn sm ghost" onclick="this.previousElementSibling.insertAdjacentHTML('beforeend',tpRow('',''))">+ Tambah TP</button>
    <button type="button" class="btn btn-save-tp" onclick="saveTP(this.closest('.card'), this)">Simpan</button>
  </div>`).join('') || '<div class="card muted">Anda belum memiliki mata pelajaran. Hubungi admin.</div>');
}

async function saveTP(c, btn) {
  const id = +c.dataset.m;
  const origLabel = btn ? btn.textContent : 'Simpan';
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

  try {
    chk(await sb.from('mapel').update({
      kkm: Math.max(0, Math.min(100, +c.querySelector('.kkm').value || 0))
    }).eq('id', id));

    const rows = [...c.querySelectorAll('.tprow')]
      .map(r => ({ id: r.dataset.id ? +r.dataset.id : null, teks: r.querySelector('input').value.trim() }))
      .filter(r => r.teks);

    const old = chk(await sb.from('tp').select('id').eq('mapel_id', id).eq('semester', SMT())).map(x => +x.id);
    const keep = rows.filter(r => r.id).map(r => r.id);
    const del = old.filter(x => !keep.includes(x));

    if (del.length) {
      chk(await sb.from('tp').delete().in('id', del));
    }

    const toUpdate = rows.filter(r => r.id);
    if (toUpdate.length) {
      const results = await Promise.all(
        toUpdate.map(r => sb.from('tp').update({ teks: r.teks }).eq('id', r.id).select('id,teks'))
      );
      for (let i = 0; i < results.length; i++) {
        const updated = chk(results[i]);
        if (!updated || updated.length === 0) {
          throw new Error('Perubahan kalimat TP ditolak oleh database (izin UPDATE/RLS tabel tp belum aktif). Cek panduan SQL.');
        }
      }
    }

    const nw = rows.filter(r => !r.id).map(r => ({ mapel_id: id, teks: r.teks, semester: SMT() }));
    if (nw.length) {
      chk(await sb.from('tp').insert(nw).select('id'));
    }

    logit('KKM & TP diperbarui');
    toast('KKM & tujuan pembelajaran disimpan');
    await render();
  } catch (e) {
    fail(e);
  } finally {
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.textContent = origLabel;
    }
  }
}

// ============================================================================
// FITUR GENERATE KKM & TP OTOMATIS DARI REKAP TP (GOOGLE SHEET)
// ============================================================================
function normKelasRec(str) {
  let s = String(str || '').trim().toLowerCase().replace(/^kelas\s+/i, '');
  const m = s.match(/^(vi|iv|v|iii|ii|i)(?:\s*[-.]?\s*([a-z0-9]{1,3}))?$/i);
  if (m) {
    const rom = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6' };
    s = (rom[m[1].toLowerCase()] || m[1]) + (m[2] || '');
  }
  return s.replace(/[^a-z0-9]/g, '');
}

function normTextRec(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchBestMapel(raporMapel, listMapel) {
  if (!listMapel || !listMapel.length) return raporMapel || '';
  const target = normTextRec(raporMapel);
  if (!target) return listMapel[0];

  // 1. Persis
  let found = listMapel.find(x => normTextRec(x) === target);
  if (found) return found;

  // 2. Alias / singkatan umum mapel SD
  const expand = s => s
    .replace(/\bb\s+indonesia\b|\bbindo\b|\bb\s+indo\b/g, 'bahasa indonesia')
    .replace(/\bb\s+inggris\b|\bbing\b/g, 'bahasa inggris')
    .replace(/\bb\s+arab\b/g, 'bahasa arab')
    .replace(/\bb\s+sunda\b/g, 'bahasa sunda')
    .replace(/\bmtk\b|\bmat\b/g, 'matematika')
    .replace(/\bpai\b|\bpabp\b/g, 'pendidikan agama islam')
    .replace(/\bppkn\b|\bpkn\b/g, 'pendidikan pancasila')
    .replace(/\bpjok\b|\bpenjas\b/g, 'pendidikan jasmani olahraga kesehatan')
    .replace(/\bsbdp\b|\bsbdb\b/g, 'seni budaya');

  const tExp = expand(target);
  found = listMapel.find(x => expand(normTextRec(x)) === tExp);
  if (found) return found;

  // 3. Substring atau token overlap tertinggi
  found = listMapel.find(x => {
    const nx = expand(normTextRec(x));
    return nx.includes(tExp) || tExp.includes(nx);
  });
  if (found) return found;

  const tWords = new Set(tExp.split(' ').filter(w => w.length > 1));
  let best = null, bestScore = 0;
  listMapel.forEach(x => {
    const words = expand(normTextRec(x)).split(' ').filter(w => w.length > 1);
    const hit = words.filter(w => tWords.has(w)).length;
    if (hit > bestScore) { bestScore = hit; best = x; }
  });
  return bestScore > 0 ? best : raporMapel;
}

function matchBestKelas(raporKelas, listKelas) {
  if (!listKelas || !listKelas.length) return raporKelas || '';
  const target = normKelasRec(raporKelas);
  const found = listKelas.find(k => normKelasRec(k) === target);
  return found || raporKelas;
}

async function fetchGasOptionsAndKelas() {
  if (!GAS_OPT_CACHE || !GAS_KELAS_CACHE) {
    const [resOpt, resSiswa] = await Promise.all([
      fetch(REKAP_TP_GAS_URL + '?action=get_rekap_options'),
      fetch(REKAP_TP_GAS_URL + '?action=get_siswa')
    ]);
    const jOpt = await resOpt.json();
    const jSiswa = await resSiswa.json();
    GAS_OPT_CACHE = {
      mapel: (jOpt.status === 'success' && Array.isArray(jOpt.mapel)) ? jOpt.mapel : [],
      tahun: (jOpt.status === 'success' && Array.isArray(jOpt.tahun)) ? jOpt.tahun : []
    };
    const siswaArr = (jSiswa.status === 'success' && Array.isArray(jSiswa.data)) ? jSiswa.data : [];
    GAS_KELAS_CACHE = [...new Set(siswaArr.map(s => String(s.kelas || '').trim().toUpperCase()).filter(Boolean))].sort();
  }
  return { opt: GAS_OPT_CACHE, kelasList: GAS_KELAS_CACHE };
}

function ensureGenKkmTpModal() {
  if (document.getElementById('gtp-overlay')) return;
  const style = document.createElement('style');
  style.textContent = `
    .gtp-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;z-index:99999;padding:16px;font-family:'Poppins',sans-serif}
    .gtp-overlay.open{display:flex}
    .gtp-box{background:#fff;width:100%;max-width:640px;max-height:90vh;border-radius:16px;box-shadow:0 24px 50px rgba(0,0,0,.22);display:flex;flex-direction:column;overflow:hidden}
    .gtp-head{padding:16px 20px;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;display:flex;justify-content:space-between;align-items:center}
    .gtp-head h4{margin:0;font-size:15.5px;font-weight:700}
    .gtp-head small{display:block;opacity:.9;font-size:12px;margin-top:2px}
    .gtp-close{background:rgba(255,255,255,.2);border:none;color:#fff;width:32px;height:32px;border-radius:8px;font-size:18px;cursor:pointer}
    .gtp-body{padding:18px 20px;overflow-y:auto;flex:1}
    .gtp-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
    @media(max-width:560px){.gtp-grid{grid-template-columns:1fr}}
    .gtp-field label{display:block;font-size:11.5px;font-weight:600;color:#475569;margin-bottom:4px}
    .gtp-field input,.gtp-field select{width:100%;padding:8px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box}
    .gtp-status{padding:10px 12px;border-radius:10px;font-size:12.5px;margin-bottom:12px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af}
    .gtp-status.ok{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}
    .gtp-status.warn{background:#fffbeb;border-color:#fde68a;color:#92400e}
    .gtp-status.err{background:#fef2f2;border-color:#fecaca;color:#991b1b}
    .gtp-preview{border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;background:#f8fafc}
    .gtp-kkm-pill{display:inline-block;background:#dbeafe;color:#1d4ed8;font-weight:700;padding:4px 10px;border-radius:999px;font-size:12.5px;margin-bottom:8px}
    .gtp-list{margin:6px 0 0;padding-left:20px;font-size:12.5px;color:#0f172a}
    .gtp-list li{margin-bottom:5px}
    .gtp-badge{display:inline-block;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;margin-left:6px;background:#e2e8f0;color:#334155}
    .gtp-foot{padding:14px 20px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
  `;
  document.head.appendChild(style);

  const div = document.createElement('div');
  div.id = 'gtp-overlay';
  div.className = 'gtp-overlay';
  div.innerHTML = `
    <div class="gtp-box">
      <div class="gtp-head">
        <div>
          <h4>⚡ Generate KKM & Tujuan Pembelajaran</h4>
          <small id="gtp-sub">Mengambil data dari Rekap TP (Google Sheet)</small>
        </div>
        <button type="button" class="gtp-close" onclick="closeGenKkmTp()">✕</button>
      </div>
      <div class="gtp-body">
        <div class="gtp-grid">
          <div class="gtp-field">
            <label>Mata Pelajaran (di Rekap TP)</label>
            <input type="text" id="gtp-mapel" list="gtp-mapel-list" placeholder="Pilih / ketik nama mapel...">
            <datalist id="gtp-mapel-list"></datalist>
          </div>
          <div class="gtp-field">
            <label>Kelas (di Rekap TP)</label>
            <input type="text" id="gtp-kelas" list="gtp-kelas-list" placeholder="Contoh: 4A">
            <datalist id="gtp-kelas-list"></datalist>
          </div>
          <div class="gtp-field">
            <label>Tahun Ajaran</label>
            <input type="text" id="gtp-tahun" list="gtp-tahun-list" placeholder="Contoh: 2025/2026">
            <datalist id="gtp-tahun-list"></datalist>
          </div>
          <div class="gtp-field">
            <label>Semester</label>
            <select id="gtp-semester">
              <option value="1 (Ganjil)">1 (Ganjil)</option>
              <option value="2 (Genap)">2 (Genap)</option>
              <option value="">Semua / Data Lama (Tanpa Semester)</option>
            </select>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
          <button type="button" class="btn sm" id="gtp-btn-load" onclick="loadPreviewKkmTp()">🔄 Muat Data dari Rekap TP</button>
          <label style="font-size:12px;color:#334155;display:inline-flex;align-items:center;gap:5px;cursor:pointer">
            <input type="checkbox" id="gtp-chk-kkm" checked> Terapkan KKM
          </label>
          <select id="gtp-mode" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px">
            <option value="replace">Ganti semua TP di form</option>
            <option value="append">Tambahkan ke TP yang ada</option>
          </select>
        </div>
        <div id="gtp-status" class="gtp-status">⏳ Menyiapkan data...</div>
        <div id="gtp-preview" class="gtp-preview" style="display:none"></div>
      </div>
      <div class="gtp-foot">
        <button type="button" class="btn ghost" onclick="closeGenKkmTp()">Batal</button>
        <button type="button" class="btn" id="gtp-btn-apply" disabled onclick="applyGenKkmTp()">✓ Terapkan ke Form</button>
      </div>
    </div>
  `;
  div.addEventListener('click', e => { if (e.target === div) closeGenKkmTp(); });
  document.body.appendChild(div);
}

async function openGenKkmTp(mapelId) {
  const m = MAPEL_LIST.find(x => +x.id === +mapelId);
  if (!m) return;
  ensureGenKkmTpModal();

  GEN_TP_STATE = { mapelId: m.id, kkm: null, tps: [], info: null };
  $('#gtp-sub').textContent = `${m.nama} • Kelas ${m.kelas} • Semester ${SMT() == 1 ? 'Ganjil' : 'Genap'} (${CFG.tahun_ajaran})`;
  $('#gtp-preview').style.display = 'none';
  $('#gtp-btn-apply').disabled = true;
  $('#gtp-status').className = 'gtp-status';
  $('#gtp-status').textContent = '⏳ Menghubungkan ke aplikasi Rekap TP...';
  $('#gtp-overlay').classList.add('open');

  try {
    const { opt, kelasList } = await fetchGasOptionsAndKelas();
    $('#gtp-mapel-list').innerHTML = opt.mapel.map(x => `<option value="${esc(x)}">`).join('');
    $('#gtp-tahun-list').innerHTML = opt.tahun.map(x => `<option value="${esc(x)}">`).join('');
    $('#gtp-kelas-list').innerHTML = kelasList.map(x => `<option value="${esc(x)}">`).join('');

    $('#gtp-mapel').value = matchBestMapel(m.nama, opt.mapel);
    $('#gtp-kelas').value = matchBestKelas(m.kelas, kelasList);
    $('#gtp-tahun').value = opt.tahun.find(t => normTextRec(t) === normTextRec(CFG.tahun_ajaran)) || CFG.tahun_ajaran || '';
    $('#gtp-semester').value = SMT() == 1 ? '1 (Ganjil)' : '2 (Genap)';

    await loadPreviewKkmTp();
  } catch (e) {
    $('#gtp-status').className = 'gtp-status err';
    $('#gtp-status').textContent = '❌ Gagal mengambil daftar filter dari Rekap TP. Periksa koneksi internet.';
  }
}

function closeGenKkmTp() {
  const el = document.getElementById('gtp-overlay');
  if (el) el.classList.remove('open');
}

async function loadPreviewKkmTp() {
  const mapel = $('#gtp-mapel').value.trim();
  const kelas = $('#gtp-kelas').value.trim();
  const tahun = $('#gtp-tahun').value.trim();
  const semester = $('#gtp-semester').value.trim();
  const st = $('#gtp-status');
  const pv = $('#gtp-preview');
  const btnLoad = $('#gtp-btn-load');
  const btnApply = $('#gtp-btn-apply');

  if (!mapel || !kelas || !tahun) {
    st.className = 'gtp-status warn';
    st.textContent = '⚠️ Harap lengkapi Mata Pelajaran, Kelas, dan Tahun Ajaran terlebih dahulu.';
    pv.style.display = 'none';
    btnApply.disabled = true;
    return;
  }

  btnLoad.disabled = true;
  btnApply.disabled = true;
  pv.style.display = 'none';
  st.className = 'gtp-status';
  st.textContent = `⏳ Mengambil KKM & TP untuk ${mapel} (${kelas}, ${tahun})...`;

  try {
    const fetchRec = async smt => {
      const url = `${REKAP_TP_GAS_URL}?action=get_rekap_tp&mapel=${encodeURIComponent(mapel)}&kelas=${encodeURIComponent(kelas)}&tahun=${encodeURIComponent(tahun)}&semester=${encodeURIComponent(smt)}`;
      const res = await fetch(url);
      return await res.json();
    };

    let json = await fetchRec(semester);
    let fallbackLegacy = false;
    if ((!json || json.status !== 'success' || !json.found) && semester) {
      const jsonAll = await fetchRec('');
      if (jsonAll && jsonAll.status === 'success' && jsonAll.found) {
        json = jsonAll;
        fallbackLegacy = true;
      }
    }

    if (!json || json.status !== 'success' || !json.found || !json.data) {
      st.className = 'gtp-status warn';
      st.innerHTML = `⚠️ Data Rekap TP tidak ditemukan untuk <b>${esc(mapel)}</b> — Kelas <b>${esc(kelas)}</b> — TA <b>${esc(tahun)}</b>. Pastikan nama Mapel/Kelas sesuai dengan yang tersimpan di halaman Rekap TP.`;
      return;
    }

    const d = json.data;
    const rawList = Array.isArray(d.tp_list) ? d.tp_list : [];
    // Pisahkan TP biasa dari kolom absensi
    const tps = rawList
      .filter(t => t && t.mode !== 'absensi' && !t.isAbsensi && String(t.nama || '').trim())
      .map(t => ({ nama: String(t.nama).trim(), mode: t.mode === 'manual' ? 'Manual' : 'Otomatis' }));

    const kkmVal = (d.kkm !== undefined && d.kkm !== null && !isNaN(Number(d.kkm))) ? Number(d.kkm) : null;

    GEN_TP_STATE.kkm = kkmVal;
    GEN_TP_STATE.tps = tps;
    GEN_TP_STATE.info = d;

    if (!tps.length && kkmVal === null) {
      st.className = 'gtp-status warn';
      st.textContent = '⚠️ Data ditemukan, tetapi belum ada KKM maupun daftar TP yang tersimpan.';
      return;
    }

    st.className = 'gtp-status ok';
    st.innerHTML = `✅ Berhasil memuat <b>${tps.length} Tujuan Pembelajaran</b>${kkmVal !== null ? ` & KKM <b>${kkmVal}</b>` : ''} dari Rekap TP.${fallbackLegacy ? ' <br><small>(Diambil dari data Rekap TP tanpa label semester)</small>' : ''}`;

    pv.style.display = 'block';
    pv.innerHTML = `
      ${kkmVal !== null ? `<div class="gtp-kkm-pill">KKM: ${kkmVal}</div>` : ''}
      <div style="font-weight:600;font-size:12.5px;color:#334155">Daftar Tujuan Pembelajaran (${tps.length}):</div>
      ${tps.length
        ? `<ol class="gtp-list">${tps.map(t => `<li>${esc(t.nama)} <span class="gtp-badge">${t.mode}</span></li>`).join('')}</ol>`
        : '<div class="muted" style="font-size:12px;margin-top:4px">Belum ada daftar TP.</div>'}
    `;
    btnApply.disabled = false;
  } catch (e) {
    console.error(e);
    st.className = 'gtp-status err';
    st.textContent = '❌ Gagal mengambil data dari Rekap TP. Periksa koneksi internet Anda.';
  } finally {
    btnLoad.disabled = false;
  }
}

function applyGenKkmTp() {
  const card = document.querySelector(`.card[data-m="${GEN_TP_STATE.mapelId}"]`);
  if (!card) return;

  const applyKkm = $('#gtp-chk-kkm').checked;
  const mode = $('#gtp-mode').value;

  if (applyKkm && GEN_TP_STATE.kkm !== null) {
    const kkmInp = card.querySelector('.kkm');
    if (kkmInp) kkmInp.value = Math.max(0, Math.min(100, Math.round(GEN_TP_STATE.kkm)));
  }

  const tpsBox = card.querySelector('.tps');
  if (tpsBox && GEN_TP_STATE.tps.length) {
    if (mode === 'replace') {
      // Pertahankan ID TP lama jika teksnya identik agar relasi nilai tetap aman
      const existingMap = new Map();
      [...tpsBox.querySelectorAll('.tprow')].forEach(r => {
        const id = r.dataset.id || '';
        const teks = normTextRec(r.querySelector('input')?.value || '');
        if (id && teks && !existingMap.has(teks)) existingMap.set(teks, id);
      });
      tpsBox.innerHTML = GEN_TP_STATE.tps.map(t => {
        const key = normTextRec(t.nama);
        const keepId = existingMap.get(key) || '';
        return tpRow(keepId, t.nama);
      }).join('');
    } else {
      const existingSet = new Set(
        [...tpsBox.querySelectorAll('.tprow input')].map(i => normTextRec(i.value)).filter(Boolean)
      );
      GEN_TP_STATE.tps.forEach(t => {
        const key = normTextRec(t.nama);
        if (!existingSet.has(key)) {
          tpsBox.insertAdjacentHTML('beforeend', tpRow('', t.nama));
          existingSet.add(key);
        }
      });
    }
  }

  closeGenKkmTp();
  toast(`KKM & ${GEN_TP_STATE.tps.length} TP diterapkan ke form. Klik Simpan untuk menyimpan ke database.`);
  const saveBtn = card.querySelector('.btn-save-tp');
  if (saveBtn) saveBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
