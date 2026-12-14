// Wali kelas: ketidakhadiran, catatan, keputusan
// Koneksi Supabase khusus database absensi-guru.html (terpisah dari database rapor)
const ABSENSI_SUPABASE_URL = 'https://oymqvhnnildxjzditspj.supabase.co';
const ABSENSI_SUPABASE_KEY = 'sb_publishable_cC4V71R2tZ6cTGXtplcFEw_93AwvCTz';

let A = [];
let GEN_PREVIEW = [];
let ABSENSI_SB = null;

(async () => { if (await init()) render(); })();

async function render() {
  try {
    const [ss, ab] = (await Promise.all([
      sb.from('siswa').select('id,nama,nis').eq('kelas', ME.wali).order('nama'),
      sb.from('absen').select('*').eq('tahun', CFG.tahun_ajaran).eq('semester', CFG.semester)
    ])).map(r => chk(r));
    A = ss.map(s => ({ ...s, ...(ab.find(a => a.siswa_id == s.id) || {}), id: s.id }));
  } catch (e) { return fail(e); }

  const g2 = CFG.semester == 2, KEP = parseInt(ME.wali) == 6 ? ['Lulus', 'Tidak Lulus'] : ['Naik Kelas', 'Tinggal Kelas'];
  $('#content').innerHTML = `<div class="card"><h4>Ketidakhadiran & Catatan — Kelas ${esc(ME.wali)}, Semester ${CFG.semester}</h4>
  <button class="btn" onclick="saveAbsen()">Simpan</button>
  <button class="btn" style="background:#0ea5e9;border-color:#0ea5e9" onclick="openGenAbsen()">⚡ Generate Otomatis</button>
  <button class="btn alt" onclick="importAbsen()">Import XLSX</button>
  <button class="btn ghost" onclick="tpl('template_absen',['nis','nama','sakit','izin','alpa'],A.map(s=>[s.nis,s.nama,s.sakit||0,s.izin||0,s.alpa||0]))">Unduh Template</button></div>
  <div class="card"><table class="tb" id="at"><tr><th>Nama</th><th>Sakit</th><th>Izin</th><th>Tanpa Ket.</th><th>Catatan Wali Kelas</th>${g2 ? '<th>Keputusan</th>' : ''}</tr>
  ${A.map(s => `<tr data-s="${s.id}"><td>${esc(s.nama)}</td><td><input type="number" min="0" class="a1" value="${s.sakit || 0}"></td><td><input type="number" min="0" class="a2" value="${s.izin || 0}"></td><td><input type="number" min="0" class="a3" value="${s.alpa || 0}"></td>
  <td><input class="cat" value="${esc(s.catatan)}"></td>${g2 ? `<td><select class="kp"><option value="">-</option>${KEP.map(o => `<option ${s.keputusan == o ? 'selected' : ''}>${o}</option>`).join('')}</select></td>` : ''}</tr>`).join('')}</table></div>`;
}

async function saveAbsen() {
  const rows = [...document.querySelectorAll('#at tr[data-s]')].map(r => ({
    siswa_id: +r.dataset.s,
    tahun: CFG.tahun_ajaran,
    semester: +CFG.semester,
    sakit: +r.querySelector('.a1').value || 0,
    izin: +r.querySelector('.a2').value || 0,
    alpa: +r.querySelector('.a3').value || 0,
    catatan: r.querySelector('.cat').value.trim(),
    keputusan: r.querySelector('.kp')?.value || ''
  }));
  try {
    chk(await sb.from('absen').upsert(rows, { onConflict: 'siswa_id,tahun,semester' }));
    logit(`Ketidakhadiran kelas ${ME.wali} disimpan`);
    toast('Ketidakhadiran disimpan');
  } catch (e) { fail(e); }
}

function importAbsen() {
  pickX(r => {
    let n = 0;
    const T = [...document.querySelectorAll('#at tr[data-s]')];
    r.forEach(x => {
      const i = A.findIndex(s => String(s.nis) == x.nis);
      if (i < 0) return;
      T[i].querySelector('.a1').value = x.sakit || 0;
      T[i].querySelector('.a2').value = x.izin || 0;
      T[i].querySelector('.a3').value = x.alpa || 0;
      n++;
    });
    toast(n + ' data diimpor. Klik Simpan.');
  });
}

// ============================================================================
// FITUR GENERATE OTOMATIS KETIDAKHADIRAN DARI ABSENSI-GURU.HTML
// ============================================================================
function getAbsensiClient() {
  if (!ABSENSI_SB) {
    if (!window.supabase) throw new Error('Library Supabase JS belum dimuat.');
    ABSENSI_SB = window.supabase.createClient(ABSENSI_SUPABASE_URL, ABSENSI_SUPABASE_KEY);
  }
  return ABSENSI_SB;
}

function normKelasAbsen(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/^kelas\s*/i, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function normNamaAbsen(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getTahunSemesterRange(semOverride) {
  const ta = String(CFG?.tahun_ajaran || '');
  const years = ta.match(/\d{4}/g);
  const now = new Date();
  const curY = now.getFullYear();
  const y1 = years && years[0] ? parseInt(years[0], 10) : (now.getMonth() >= 6 ? curY : curY - 1);
  const y2 = years && years[1] ? parseInt(years[1], 10) : y1 + 1;
  const sem = semOverride || Number(CFG?.semester || 1);

  if (sem === 1) {
    return { dari: `${y1}-07`, sampai: `${y1}-12` };
  }
  return { dari: `${y2}-01`, sampai: `${y2}-06` };
}

function ensureGenAbsenModal() {
  if (document.getElementById('ga-modal-overlay')) return;

  const style = document.createElement('style');
  style.textContent = `
    .ga-overlay {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(4px); display: none; align-items: center;
      justify-content: center; z-index: 99999; padding: 16px;
      font-family: 'Poppins', sans-serif;
    }
    .ga-overlay.open { display: flex; }
    .ga-box {
      background: #fff; width: 100%; max-width: 650px; max-height: 90vh;
      border-radius: 16px; box-shadow: 0 24px 50px rgba(0,0,0,0.22);
      display: flex; flex-direction: column; overflow: hidden;
      animation: gaFadeIn 0.18s ease-out;
    }
    @keyframes gaFadeIn {
      from { opacity: 0; transform: translateY(8px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .ga-head {
      padding: 18px 22px; background: linear-gradient(135deg, #0284c7, #0ea5e9);
      color: #fff; display: flex; justify-content: space-between; align-items: center;
    }
    .ga-head h4 { margin: 0; font-size: 16px; font-weight: 700; }
    .ga-head small { display: block; opacity: 0.92; font-size: 12px; margin-top: 2px; }
    .ga-close {
      background: rgba(255,255,255,0.2); border: none; color: #fff;
      width: 32px; height: 32px; border-radius: 8px; font-size: 18px;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .ga-close:hover { background: rgba(255,255,255,0.32); }
    .ga-body { padding: 20px 22px; overflow-y: auto; flex: 1; }
    .ga-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
    .ga-field { margin-bottom: 12px; }
    .ga-field label {
      display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 5px;
    }
    .ga-field select, .ga-field input {
      width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 9px;
      font-family: inherit; font-size: 13px; color: #1e293b; box-sizing: border-box;
    }
    .ga-presets { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
    .ga-preset {
      padding: 6px 12px; font-size: 12px; font-weight: 600; border-radius: 8px;
      border: 1px solid #bae6fd; background: #f0f9ff; color: #0369a1; cursor: pointer;
    }
    .ga-preset:hover { background: #e0f2fe; }
    .ga-status {
      padding: 10px 13px; border-radius: 10px; font-size: 12.5px; margin-bottom: 14px;
      background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; display: none;
    }
    .ga-status.err { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
    .ga-table-wrap {
      border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; margin-top: 10px;
    }
    .ga-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    .ga-table th {
      background: #f8fafc; color: #334155; font-weight: 700; padding: 9px 10px;
      text-align: left; border-bottom: 1px solid #e2e8f0;
    }
    .ga-table td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; color: #1e293b; }
    .ga-table tr:last-child td { border-bottom: none; }
    .ga-table tr.ga-total td { background: #f0f9ff; font-weight: 700; color: #0369a1; border-top: 1px solid #bae6fd; }
    .ga-num { text-align: center !important; width: 78px; font-weight: 600; }
    .ga-badge-s { background: #dbeafe; color: #1d4ed8; padding: 2px 9px; border-radius: 99px; }
    .ga-badge-i { background: #fef3c7; color: #b45309; padding: 2px 9px; border-radius: 99px; }
    .ga-badge-a { background: #fee2e2; color: #b91c1c; padding: 2px 9px; border-radius: 99px; }
    .ga-foot {
      padding: 14px 22px; background: #f8fafc; border-top: 1px solid #e2e8f0;
      display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
    }
    .ga-btn {
      padding: 9px 16px; border-radius: 9px; border: none; font-family: inherit;
      font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .ga-btn-sec { background: #fff; border: 1px solid #cbd5e1; color: #475569; }
    .ga-btn-fetch { background: #0ea5e9; color: #fff; }
    .ga-btn-apply { background: #10b981; color: #fff; }
    .ga-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    tr.ga-flash td { background-color: #dcfce7 !important; transition: background-color 1.2s ease; }
  `;
  document.head.appendChild(style);

  const defRange = getTahunSemesterRange();
  const overlay = document.createElement('div');
  overlay.id = 'ga-modal-overlay';
  overlay.className = 'ga-overlay';
  overlay.innerHTML = `
    <div class="ga-box">
      <div class="ga-head">
        <div>
          <h4>⚡ Generate Otomatis Ketidakhadiran</h4>
          <small>Kelas Rapor: <b>${esc(ME.wali)}</b> • Tahun Ajaran ${esc(CFG.tahun_ajaran)} (Semester ${CFG.semester})</small>
        </div>
        <button type="button" class="ga-close" id="ga-btn-x" title="Tutup">&times;</button>
      </div>
      <div class="ga-body">
        <div class="ga-field">
          <label for="ga-kelas">Pilih Kelas (Data Absensi Guru)</label>
          <select id="ga-kelas"><option value="">Memuat daftar kelas...</option></select>
        </div>

        <div class="ga-presets">
          <button type="button" class="ga-preset" data-sem="1">📅 Semester 1 (Jul – Des)</button>
          <button type="button" class="ga-preset" data-sem="2">📅 Semester 2 (Jan – Jun)</button>
        </div>

        <div class="ga-row">
          <div class="ga-field" style="margin-bottom:0">
            <label for="ga-dari">Dari Bulan</label>
            <input type="month" id="ga-dari" value="${defRange.dari}">
          </div>
          <div class="ga-field" style="margin-bottom:0">
            <label for="ga-sampai">Sampai Bulan</label>
            <input type="month" id="ga-sampai" value="${defRange.sampai}">
          </div>
        </div>

        <div style="margin-top:12px; display:flex; justify-content:flex-end;">
          <button type="button" class="ga-btn ga-btn-fetch" id="ga-btn-ambil">🔍 Ambil Data Absen</button>
        </div>

        <div id="ga-status" class="ga-status" style="margin-top:14px"></div>
        <div id="ga-preview-area"></div>
      </div>
      <div class="ga-foot">
        <button type="button" class="ga-btn ga-btn-sec" id="ga-btn-batal">Tutup</button>
        <button type="button" class="ga-btn ga-btn-apply" id="ga-btn-terapkan" disabled>✅ Terapkan ke Tabel Rapor</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const closeModal = () => overlay.classList.remove('open');
  document.getElementById('ga-btn-x').onclick = closeModal;
  document.getElementById('ga-btn-batal').onclick = closeModal;
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

  overlay.querySelectorAll('.ga-preset[data-sem]').forEach(btn => {
    btn.onclick = () => {
      const r = getTahunSemesterRange(Number(btn.dataset.sem));
      document.getElementById('ga-dari').value = r.dari;
      document.getElementById('ga-sampai').value = r.sampai;
    };
  });

  document.getElementById('ga-btn-ambil').onclick = fetchDanHitungAbsensi;
  document.getElementById('ga-btn-terapkan').onclick = terapkanHasilGenerate;
}

async function loadDaftarKelasAbsensi() {
  const selKelas = document.getElementById('ga-kelas');
  const statusEl = document.getElementById('ga-status');
  selKelas.innerHTML = `<option value="">Memuat daftar kelas...</option>`;
  statusEl.style.display = 'none';

  try {
    const client = getAbsensiClient();
    const { data, error } = await client
      .from('absensi')
      .select('kelas')
      .not('kelas', 'is', null)
      .limit(5000);

    if (error) throw error;

    let kelasList = [...new Set((data || []).map(r => String(r.kelas).trim()).filter(Boolean))].sort();

    // Cadangan dari tabel portal_data_siswa jika absensi belum terisi
    if (kelasList.length === 0) {
      const resSiswa = await client.from('portal_data_siswa').select('Kelas').limit(2000);
      if (!resSiswa.error && resSiswa.data) {
        kelasList = [...new Set(resSiswa.data.map(r => String(r['Kelas'] || '').trim()).filter(Boolean))].sort();
      }
    }

    if (kelasList.length === 0) {
      selKelas.innerHTML = `<option value="">Belum ada data kelas di database absensi</option>`;
      return;
    }

    selKelas.innerHTML = kelasList.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('');

    // Otomatis pilih kelas yang sesuai dengan wali kelas rapor (ME.wali)
    const targetNorm = normKelasAbsen(ME.wali);
    const cocok = kelasList.find(k => normKelasAbsen(k) === targetNorm);
    if (cocok) selKelas.value = cocok;
  } catch (err) {
    selKelas.innerHTML = `<option value="">Gagal memuat daftar kelas</option>`;
    statusEl.className = 'ga-status err';
    statusEl.textContent = 'Gagal terhubung ke database absensi: ' + (err.message || err);
    statusEl.style.display = 'block';
  }
}

async function openGenAbsen() {
  ensureGenAbsenModal();
  GEN_PREVIEW = [];
  document.getElementById('ga-preview-area').innerHTML = '';
  document.getElementById('ga-btn-terapkan').disabled = true;
  document.getElementById('ga-modal-overlay').classList.add('open');
  await loadDaftarKelasAbsensi();
}

async function fetchAllAbsensiRows(client, kelasVal, tglAwal, tglAkhir) {
  let all = [];
  let from = 0;
  const step = 1000;
  while (true) {
    let q = client
      .from('absensi')
      .select('tanggal_hadir, kelas, nis, nama_siswa, keterangan')
      .gte('tanggal_hadir', tglAwal)
      .lte('tanggal_hadir', tglAkhir)
      .range(from, from + step - 1);

    if (kelasVal) q = q.eq('kelas', kelasVal);

    const { data, error } = await q;
    if (error) throw error;
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < step) break;
    from += step;
  }
  return all;
}

async function fetchDanHitungAbsensi() {
  const kelasVal = document.getElementById('ga-kelas').value;
  const dari = document.getElementById('ga-dari').value;
  const sampai = document.getElementById('ga-sampai').value;
  const statusEl = document.getElementById('ga-status');
  const previewArea = document.getElementById('ga-preview-area');
  const btnAmbil = document.getElementById('ga-btn-ambil');
  const btnTerapkan = document.getElementById('ga-btn-terapkan');

  statusEl.className = 'ga-status';
  statusEl.style.display = 'none';
  previewArea.innerHTML = '';
  btnTerapkan.disabled = true;

  if (!kelasVal) {
    statusEl.className = 'ga-status err';
    statusEl.textContent = 'Pilih kelas terlebih dahulu.';
    statusEl.style.display = 'block';
    return;
  }
  if (!dari || !sampai || dari > sampai) {
    statusEl.className = 'ga-status err';
    statusEl.textContent = 'Rentang bulan tidak valid. Pastikan "Dari Bulan" tidak lebih besar dari "Sampai Bulan".';
    statusEl.style.display = 'block';
    return;
  }

  const tglAwal = `${dari}-01`;
  const [yEnd, mEnd] = sampai.split('-').map(Number);
  const lastDay = new Date(yEnd, mEnd, 0).getDate();
  const tglAkhir = `${sampai}-${String(lastDay).padStart(2, '0')}`;

  btnAmbil.disabled = true;
  btnAmbil.textContent = '⏳ Mengambil data...';

  try {
    const client = getAbsensiClient();
    const rows = await fetchAllAbsensiRows(client, kelasVal, tglAwal, tglAkhir);

    const byNis = {};
    const byNama = {};

    rows.forEach(r => {
      const ket = String(r.keterangan || '').trim().toLowerCase();
      let tipe = null;
      if (ket === 'sakit' || ket === 's') tipe = 'sakit';
      else if (ket === 'izin' || ket === 'i') tipe = 'izin';
      else if (ket === 'alpa' || ket === 'alpha' || ket === 'a' || ket === 'tanpa keterangan') tipe = 'alpha';
      if (!tipe) return; // Hadir / Libur dilewati

      const nisKey = String(r.nis || '').trim();
      const namaKey = normNamaAbsen(r.nama_siswa);

      if (nisKey) {
        if (!byNis[nisKey]) byNis[nisKey] = { sakit: 0, izin: 0, alpha: 0 };
        byNis[nisKey][tipe]++;
      }
      if (namaKey) {
        if (!byNama[namaKey]) byNama[namaKey] = { sakit: 0, izin: 0, alpha: 0 };
        byNama[namaKey][tipe]++;
      }
    });

    let totS = 0, totI = 0, totA = 0;
    GEN_PREVIEW = A.map(s => {
      const nisStr = String(s.nis || '').trim();
      const namaStr = normNamaAbsen(s.nama);
      const hit = (nisStr && byNis[nisStr]) || (namaStr && byNama[namaStr]) || { sakit: 0, izin: 0, alpha: 0 };
      totS += hit.sakit;
      totI += hit.izin;
      totA += hit.alpha;
      return {
        id: s.id,
        nis: s.nis,
        nama: s.nama,
        sakit: hit.sakit,
        izin: hit.izin,
        alpha: hit.alpha
      };
    });

    statusEl.innerHTML = `✅ Ditemukan <b>${rows.length}</b> catatan absensi kelas <b>${esc(kelasVal)}</b> periode <b>${tglAwal}</b> s.d. <b>${tglAkhir}</b>.`;
    statusEl.style.display = 'block';

    previewArea.innerHTML = `
      <div class="ga-table-wrap">
        <table class="ga-table">
          <thead>
            <tr>
              <th style="width:36px">No</th>
              <th>Nama Siswa</th>
              <th class="ga-num">Sakit</th>
              <th class="ga-num">Izin</th>
              <th class="ga-num">Tanpa Ket.</th>
            </tr>
          </thead>
          <tbody>
            ${GEN_PREVIEW.map((item, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${esc(item.nama)}</td>
                <td class="ga-num"><span class="${item.sakit > 0 ? 'ga-badge-s' : ''}">${item.sakit}</span></td>
                <td class="ga-num"><span class="${item.izin > 0 ? 'ga-badge-i' : ''}">${item.izin}</span></td>
                <td class="ga-num"><span class="${item.alpha > 0 ? 'ga-badge-a' : ''}">${item.alpha}</span></td>
              </tr>
            `).join('')}
            <tr class="ga-total">
              <td colspan="2">Total Keseluruhan (${GEN_PREVIEW.length} Siswa)</td>
              <td class="ga-num">${totS}</td>
              <td class="ga-num">${totI}</td>
              <td class="ga-num">${totA}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    btnTerapkan.disabled = false;
  } catch (err) {
    statusEl.className = 'ga-status err';
    statusEl.textContent = 'Gagal mengambil data absensi: ' + (err.message || err);
    statusEl.style.display = 'block';
  } finally {
    btnAmbil.disabled = false;
    btnAmbil.textContent = '🔍 Ambil Data Absen';
  }
}

function terapkanHasilGenerate() {
  if (!GEN_PREVIEW.length) return;
  let updated = 0;

  GEN_PREVIEW.forEach(item => {
    const tr = document.querySelector(`#at tr[data-s="${item.id}"]`);
    if (!tr) return;
    tr.querySelector('.a1').value = item.sakit;
    tr.querySelector('.a2').value = item.izin;
    tr.querySelector('.a3').value = item.alpha;
    tr.classList.remove('ga-flash');
    void tr.offsetWidth;
    tr.classList.add('ga-flash');
    updated++;
  });

  document.getElementById('ga-modal-overlay').classList.remove('open');
  toast(`${updated} data absensi siswa diterapkan. Klik Simpan untuk menyimpan.`);
}
