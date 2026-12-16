// Guru: input nilai + ceklis tujuan pembelajaran
// Dilengkapi fitur Generate Nilai & Ceklis TP otomatis dari Rekap TP (Google Sheet / rekap_tp.html)
const REKAP_TP_GAS_URL = 'https://script.google.com/macros/s/AKfycby4w7PBty7uJpJh-2jOZZePkjyx5y36VsEniHchw4f44ogYQdfiIe14TKQKUfU7o36hJA/exec';

let MM = [], NG;
let GAS_OPT_CACHE = null;
let GAS_SISWA_CACHE = null;
let GAS_EXAM_CACHE = {};
let GAS_ABSENSI_CACHE = null;
let GEN_NILAI_PREVIEW = [];

(async () => {
  if (!await init()) return;
  try {
    MM = chk(await (ME.role == 'guru'
      ? sb.from('mapel').select('id,nama,kelas,kkm').eq('guru_id', ME.id)
      : sb.from('mapel').select('id,nama,kelas,kkm')
    ).order('kelas').order('urutan'));
  } catch (e) { return fail(e); }
  if (!MM.length) { $('#content').innerHTML = '<div class="card muted">Belum ada mata pelajaran.</div>'; return; }
  const sel = new URLSearchParams(location.search).get('m') || MM[0].id;
  $('#content').innerHTML = `<div class="card"><select id="ms" onchange="loadNilai(this.value)">${MM.map(m => `<option value="${m.id}" ${m.id == sel ? 'selected' : ''}>${esc(m.nama)} — Kelas ${esc(m.kelas)}</option>`).join('')}</select>
  <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
    <button class="btn" onclick="saveNilai()">Simpan Nilai</button>
    <button class="btn" style="background:#0ea5e9;border-color:#0ea5e9;color:#fff" onclick="openGenNilai()">⚡ Generate Nilai & TP</button>
    <button class="btn alt" onclick="importNilai()">Import XLSX</button>
    <button class="btn ghost" onclick="tplNilai()">Unduh Template</button>
    <button class="btn ghost" onclick="autoTP()">Centang Otomatis (≥ KKM)</button>
    <button class="btn ghost" onclick="loadNilai($('#ms').value)">↻ Muat Ulang TP</button>
  </div>
  <p class="muted" style="margin:8px 0 0">Kolom kiri: TP tercapai optimal. Kolom kanan: TP perlu peningkatan.</p></div><div id="ng" class="card"></div>`;
  loadNilai(sel);
})();

// Pastikan saat kembali dari halaman KKM & TP (termasuk tombol Back browser), TP terbaru selalu dimuat ulang
window.addEventListener('pageshow', e => {
  if (e.persisted && $('#ms')) loadNilai($('#ms').value);
});

async function loadNilai(id) {
  try {
    const m = MM.find(x => x.id == id);
    const [tps, ss, nl] = (await Promise.all([
      sb.from('tp').select('id,teks').eq('mapel_id', id).eq('semester', +CFG.semester).order('id'),
      sb.from('siswa').select('id,nama,nisn,nis').eq('kelas', m.kelas).order('nama'),
      sb.from('nilai').select('*').eq('mapel_id', id).eq('tahun', CFG.tahun_ajaran).eq('semester', CFG.semester)
    ])).map(r => chk(r));
    NG = {
      m,
      tps,
      ss: ss.map(s => {
        const n = nl.find(x => x.siswa_id == s.id) || {};
        return { ...s, nilai: n.nilai, capai: n.tp_capai || [], perlu: n.tp_perlu || [] };
      })
    };
  } catch (e) { return fail(e); }

  if (!NG.ss.length) { $('#ng').innerHTML = '<p class="muted">Belum ada siswa di kelas ini. Wali kelas perlu mengisi data siswa.</p>'; return; }
  $('#ng').innerHTML = `<table class="tb"><tr><th>No</th><th>Nama Siswa</th><th>NISN / NIS</th><th>Nilai</th><th>TP Tercapai Optimal</th><th>TP Perlu Peningkatan</th></tr>
  ${NG.ss.map((s, i) => `<tr data-s="${s.id}"><td>${i + 1}</td><td>${esc(s.nama)}</td><td>${esc(s.nisn)} / ${esc(s.nis)}</td>
  <td style="width:90px"><input type="number" min="0" max="100" class="nv" value="${s.nilai ?? ''}"></td>
  <td>${NG.tps.map(t => `<label class="ck"><input type="checkbox" data-k="c" data-t="${t.id}" ${has(s.capai, t.id) ? 'checked' : ''} onchange="tpChg(this)"> ${esc(t.teks)}</label>`).join('') || '<span class="muted">Belum ada TP</span>'}</td>
  <td>${NG.tps.map(t => `<label class="ck"><input type="checkbox" data-k="p" data-t="${t.id}" ${has(s.perlu, t.id) ? 'checked' : ''} ${has(s.capai, t.id) ? 'disabled' : ''}> ${esc(t.teks)}</label>`).join('')}</td></tr>`).join('')}</table>`;
}

function tpChg(el) { const p = el.closest('tr').querySelector(`[data-k="p"][data-t="${el.dataset.t}"]`); p.disabled = el.checked; if (el.checked) p.checked = false; }

async function saveNilai() {
  const rows = [...document.querySelectorAll('#ng tr[data-s]')].map(r => {
    const v = r.querySelector('.nv').value;
    return {
      mapel_id: NG.m.id,
      siswa_id: +r.dataset.s,
      tahun: CFG.tahun_ajaran,
      semester: +CFG.semester,
      nilai: v === '' ? null : Math.max(0, Math.min(100, Math.round(+v))),
      tp_capai: [...r.querySelectorAll('[data-k="c"]:checked')].map(x => +x.dataset.t),
      tp_perlu: [...r.querySelectorAll('[data-k="p"]:checked')].map(x => +x.dataset.t)
    };
  });
  try {
    chk(await sb.from('nilai').upsert(rows, { onConflict: 'mapel_id,siswa_id,tahun,semester' }));
    logit(`Nilai ${NG.m.nama} kelas ${NG.m.kelas} disimpan`);
    toast('Nilai disimpan');
  } catch (e) { fail(e); }
}

function autoTP() {
  const kkm = +NG.m.kkm;
  document.querySelectorAll('#ng tr[data-s]').forEach(r => {
    const v = r.querySelector('.nv').value;
    if (v === '') return;
    const ok = +v >= kkm;
    r.querySelectorAll('[data-k="c"]').forEach(c => { c.checked = ok; tpChg(c); });
    r.querySelectorAll('[data-k="p"]').forEach(p => { if (!ok) p.checked = true; });
  });
}

function importNilai() {
  pickX(r => {
    let n = 0;
    const I = document.querySelectorAll('#ng .nv');
    r.forEach(x => {
      const k = x.nis || x.nisn;
      const s = NG.ss.findIndex(s => String(s.nis) == k || String(s.nisn) == k);
      if (s < 0) return;
      I[s].value = x.nilai;
      n++;
    });
    toast(n + ' nilai diimpor. Klik Simpan Nilai.');
  });
}

function tplNilai() { tpl('template_nilai', ['nis', 'nama', 'nilai'], NG.ss.map(s => [s.nis, s.nama, s.nilai ?? ''])); }

// ============================================================================
// FITUR GENERATE NILAI & CEKLIS TP OTOMATIS DARI REKAP TP (GOOGLE SHEET)
// ============================================================================
function gnNormKelas(str) {
  let s = String(str || '').trim().toLowerCase().replace(/^kelas\s+/i, '');
  const m = s.match(/^(vi|iv|v|iii|ii|i)(?:\s*[-.]?\s*([a-z0-9]{1,3}))?$/i);
  if (m) {
    const rom = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6' };
    s = (rom[m[1].toLowerCase()] || m[1]) + (m[2] || '');
  }
  return s.replace(/[^a-z0-9]/g, '');
}

function gnNormText(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function gnNormNamaRaw(str) {
  return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function gnNormDigits(str) {
  return String(str || '').replace(/\D/g, '');
}

function gnSameDigits(a, b) {
  const da = gnNormDigits(a), db = gnNormDigits(b);
  if (!da || !db) return false;
  if (da === db) return true;
  const sa = da.replace(/^0+/, ''), sb2 = db.replace(/^0+/, '');
  return sa.length >= 4 && sa === sb2;
}

function gnGetFieldCI(obj, keys) {
  if (!obj || typeof obj !== 'object') return '';
  const map = {};
  Object.keys(obj).forEach(k => { map[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = obj[k]; });
  for (const k of keys) {
    const v = map[k.toLowerCase().replace(/[^a-z0-9]/g, '')];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
  }
  return '';
}

function gnMatchBestMapel(raporMapel, listMapel) {
  if (!listMapel || !listMapel.length) return raporMapel || '';
  const target = gnNormText(raporMapel);
  if (!target) return listMapel[0];
  let found = listMapel.find(x => gnNormText(x) === target);
  if (found) return found;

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
  found = listMapel.find(x => expand(gnNormText(x)) === tExp);
  if (found) return found;
  found = listMapel.find(x => {
    const nx = expand(gnNormText(x));
    return nx.includes(tExp) || tExp.includes(nx);
  });
  if (found) return found;

  const tWords = new Set(tExp.split(' ').filter(w => w.length > 1));
  let best = null, bestScore = 0;
  listMapel.forEach(x => {
    const hit = expand(gnNormText(x)).split(' ').filter(w => w.length > 1 && tWords.has(w)).length;
    if (hit > bestScore) { bestScore = hit; best = x; }
  });
  return bestScore > 0 ? best : raporMapel;
}

function gnMatchBestKelas(raporKelas, listKelas) {
  if (!listKelas || !listKelas.length) return raporKelas || '';
  const target = gnNormKelas(raporKelas);
  return listKelas.find(k => gnNormKelas(k) === target) || raporKelas;
}

async function gnEnsureGasMeta() {
  if (!GAS_OPT_CACHE || !GAS_SISWA_CACHE) {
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
    GAS_SISWA_CACHE = (jSiswa.status === 'success' && Array.isArray(jSiswa.data)) ? jSiswa.data : [];
  }
  const kelasList = [...new Set(GAS_SISWA_CACHE.map(s => String(s.kelas || '').trim().toUpperCase()).filter(Boolean))].sort();
  return { opt: GAS_OPT_CACHE, siswaAll: GAS_SISWA_CACHE, kelasList };
}

async function gnFetchExamData(mapel, kelas, tahun, judul) {
  const key = `${mapel}|${kelas}|${tahun}|${judul}`;
  if (GAS_EXAM_CACHE[key]) return GAS_EXAM_CACHE[key];

  const url = `${REKAP_TP_GAS_URL}?action=get_rekap_sumatif&mapel=${encodeURIComponent(mapel)}&kelas=${encodeURIComponent(kelas)}&tahun=${encodeURIComponent(tahun)}&judul=${encodeURIComponent(judul)}`;
  const res = await fetch(url);
  const json = await res.json();
  if (json.status !== 'success') throw new Error(`Gagal mengambil data ujian "${judul}"`);

  const rawData = json.data || [];
  let kunci = { pg: [], pgk: [], max_pgk: [] };
  if (Array.isArray(json.kunci)) kunci = { pg: json.kunci, pgk: [], max_pgk: [] };
  else if (typeof json.kunci === 'object' && json.kunci !== null) {
    kunci = { pg: json.kunci.pg || [], pgk: json.kunci.pgk || [], max_pgk: json.kunci.max_pgk || [] };
  }

  const sampleAns = rawData.length > 0 && rawData[0].jawaban ? rawData[0].jawaban : {};
  const configPG = (kunci.pg && kunci.pg.length > 0) ? kunci.pg.length : (sampleAns.pg ? sampleAns.pg.length : 0);
  const configPGK = (kunci.pgk && kunci.pgk.length > 0) ? kunci.pgk.length : (sampleAns.pgk ? sampleAns.pgk.length : 0);
  const configIsian = sampleAns.isian ? sampleAns.isian.length : 0;
  const configEsai = sampleAns.esai ? sampleAns.esai.length : 0;

  const maxIsianDetected = new Array(configIsian).fill(0);
  const maxEsaiDetected = new Array(configEsai).fill(0);
  const dataMap = {};

  rawData.forEach(item => {
    const keyNama = gnNormNamaRaw(item.nama);
    dataMap[keyNama] = item;
    const ans = item.jawaban || {};
    if (Array.isArray(ans.isian)) {
      ans.isian.forEach((v, i) => {
        const num = parseFloat(v) || 0;
        if (i < configIsian && num > maxIsianDetected[i]) maxIsianDetected[i] = num;
      });
    }
    if (Array.isArray(ans.esai)) {
      ans.esai.forEach((v, i) => {
        const num = parseFloat(v) || 0;
        if (i < configEsai && num > maxEsaiDetected[i]) maxEsaiDetected[i] = num;
      });
    }
  });

  const examObj = {
    judul,
    found: rawData.length > 0,
    config: { pg: configPG, pgk: configPGK, isian: configIsian, esai: configEsai, total: configPG + configPGK + configIsian + configEsai },
    kunci,
    dataMap,
    maxIsianDetected,
    maxEsaiDetected
  };
  GAS_EXAM_CACHE[key] = examObj;
  return examObj;
}

function gnGetQuestionMeta(examObj, q) {
  const { pg, pgk, isian, esai } = examObj.config;
  if (q >= 1 && q <= pg) return { type: 'PG', idx: q - 1, defaultMax: 1 };
  if (q > pg && q <= pg + pgk) {
    const idx = q - pg - 1;
    const kMax = parseFloat(examObj.kunci.max_pgk[idx]);
    return { type: 'PGK', idx, defaultMax: (!isNaN(kMax) && kMax > 0) ? kMax : 2 };
  }
  if (q > pg + pgk && q <= pg + pgk + isian) {
    const idx = q - pg - pgk - 1;
    const det = examObj.maxIsianDetected[idx];
    return { type: 'ISIAN', idx, defaultMax: det > 0 ? det : 2 };
  }
  if (q > pg + pgk + isian && q <= pg + pgk + isian + esai) {
    const idx = q - pg - pgk - isian - 1;
    const det = examObj.maxEsaiDetected[idx];
    return { type: 'ESAI', idx, defaultMax: det > 0 ? det : 10 };
  }
  return { type: 'INVALID', idx: -1, defaultMax: 0 };
}

function gnHitungNilaiTP(siswaNamaGas, tp, mapel, kelas, tahun) {
  const keyNama = gnNormNamaRaw(siswaNamaGas);
  const overrides = tp.manualOverrides || {};
  // Cari override baik dengan key persis maupun key ter-trim/spasi rapih
  let overrideVal = null;
  if (Object.prototype.hasOwnProperty.call(overrides, keyNama)) {
    overrideVal = overrides[keyNama];
  } else {
    const normTarget = gnNormText(siswaNamaGas);
    for (const k of Object.keys(overrides)) {
      if (gnNormText(k) === normTarget) { overrideVal = overrides[k]; break; }
    }
  }
  const hasOverride = overrideVal !== null && overrideVal !== '' && !isNaN(parseFloat(overrideVal));

  if (tp.mode === 'manual') {
    return hasOverride ? parseFloat(overrideVal) : null;
  }
  if (hasOverride) return parseFloat(overrideVal);

  const examObj = GAS_EXAM_CACHE[`${mapel}|${kelas}|${tahun}|${tp.jenisUjian}`];
  if (!examObj || !examObj.found) return null;

  let rec = examObj.dataMap[keyNama];
  if (!rec) {
    const normTarget = gnNormText(siswaNamaGas);
    for (const k of Object.keys(examObj.dataMap)) {
      if (gnNormText(k) === normTarget) { rec = examObj.dataMap[k]; break; }
    }
  }
  const ans = rec && rec.jawaban ? rec.jawaban : { pg: [], pgk: [], isian: [], esai: [] };

  let totalEarned = 0, totalMax = 0;
  (tp.soalNumbers || []).forEach(q => {
    const meta = gnGetQuestionMeta(examObj, q);
    if (meta.type === 'INVALID') return;
    const customVal = tp.customMaxScores && tp.customMaxScores[q] !== undefined ? parseFloat(tp.customMaxScores[q]) : NaN;
    const maxScore = (!isNaN(customVal) && customVal > 0) ? customVal : meta.defaultMax;
    let earned = 0;

    if (meta.type === 'PG') {
      const sAns = String((ans.pg && ans.pg[meta.idx]) || '').trim().toUpperCase();
      const key = String((examObj.kunci.pg && examObj.kunci.pg[meta.idx]) || '').trim().toUpperCase();
      if (sAns !== '' && key !== '' && sAns === key) earned = maxScore;
    } else if (meta.type === 'PGK') {
      const sAns = String((ans.pgk && ans.pgk[meta.idx]) || '').toUpperCase().replace(/\s/g, '').split('').sort().join('');
      const key = String((examObj.kunci.pgk && examObj.kunci.pgk[meta.idx]) || '').toUpperCase().replace(/\s/g, '').split('').sort().join('');
      if (sAns !== '' && key !== '' && sAns === key) earned = maxScore;
    } else if (meta.type === 'ISIAN') {
      earned = parseFloat(ans.isian && ans.isian[meta.idx]) || 0;
    } else if (meta.type === 'ESAI') {
      earned = parseFloat(ans.esai && ans.esai[meta.idx]) || 0;
    }
    totalEarned += earned;
    totalMax += maxScore;
  });

  return totalMax > 0 ? (totalEarned * 100) / totalMax : 0;
}

function gnParseAbsenDate(rawTgl) {
  const s = String(rawTgl || '').replace(/['"]/g, '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (m) {
    const y = +m[1], mo = +m[2] - 1, d = +m[3];
    if (mo >= 0 && mo <= 11 && d >= 1 && d <= 31)
      return { ym: y * 12 + mo, dateKey: `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
  }
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (m) {
    const d = +m[1], mo = +m[2] - 1, y = +m[3];
    if (mo >= 0 && mo <= 11 && d >= 1 && d <= 31)
      return { ym: y * 12 + mo, dateKey: `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
  }
  return null;
}

async function gnComputeAbsensiStats(cfg, kelas) {
  if (!GAS_ABSENSI_CACHE) {
    const res = await fetch(REKAP_TP_GAS_URL + '?action=get_rekap_absensi');
    const json = await res.json();
    GAS_ABSENSI_CACHE = (json.status === 'success' && Array.isArray(json.data)) ? json.data : [];
  }
  const kelasKey = gnNormKelas(kelas);
  const startYM = (+cfg.startYear || 0) * 12 + (+cfg.startMonth || 0);
  const endYM = (+cfg.endYear || 0) * 12 + (+cfg.endMonth || 0);

  const uniqueDates = new Set();
  const byName = new Map(), byNis = new Map();
  GAS_ABSENSI_CACHE.forEach(row => {
    if (gnNormKelas(row.kelas) !== kelasKey) return;
    const p = gnParseAbsenDate(row.tanggal);
    if (!p || p.ym < startYM || p.ym > endYM) return;
    uniqueDates.add(p.dateKey);
    const st = String(row.status || '').trim().toLowerCase();
    const nk = gnNormNamaRaw(row.nama);
    const nisK = String(row.nis || '').replace(/['"]/g, '').trim();
    if (nk) byName.set(`${p.dateKey}|${nk}`, st);
    if (nisK) byNis.set(`${p.dateKey}|${nisK}`, st);
  });

  const countByName = {}, countByNis = {};
  byName.forEach((st, k) => {
    const nk = k.split('|').slice(1).join('|');
    if (!countByName[nk]) countByName[nk] = 0;
    if (st === 'hadir') countByName[nk]++;
  });
  byNis.forEach((st, k) => {
    const nisK = k.split('|').slice(1).join('|');
    if (!countByNis[nisK]) countByNis[nisK] = 0;
    if (st === 'hadir') countByNis[nisK]++;
  });
  const maxDays = (cfg.customMaxDays && +cfg.customMaxDays > 0) ? +cfg.customMaxDays : uniqueDates.size;
  return { maxDays, countByName, countByNis };
}

function gnGetNilaiAbsensi(namaGas, nisGas, cfg, stats) {
  const nk = gnNormNamaRaw(namaGas);
  const ov = (cfg && cfg.manualOverrides) || {};
  if (Object.prototype.hasOwnProperty.call(ov, nk) && ov[nk] !== null && ov[nk] !== '' && !isNaN(parseFloat(ov[nk]))) {
    return parseFloat(ov[nk]);
  }
  if (!stats || stats.maxDays <= 0) return null;
  const nisK = String(nisGas || '').replace(/['"]/g, '').trim();
  const hadir = stats.countByName[nk] ?? (nisK ? stats.countByNis[nisK] : undefined) ?? 0;
  return Math.min(100, (hadir / stats.maxDays) * 100);
}

// Cocokkan daftar TP dari Rekap TP ke daftar TP rapor (NG.tps)
function gnMapTpToRapor(tpBiasa, raporTps) {
  const usedRaporIds = new Set();
  return tpBiasa.map((tp, idx) => {
    const target = gnNormText(tp.nama);
    // 1. Cocok persis setelah normalisasi
    let hit = raporTps.find(r => !usedRaporIds.has(r.id) && gnNormText(r.teks) === target);
    // 2. Substring (jika salah satu sedikit lebih pendek/panjang)
    if (!hit && target.length >= 6) {
      hit = raporTps.find(r => {
        if (usedRaporIds.has(r.id)) return false;
        const rt = gnNormText(r.teks);
        return rt.length >= 6 && (rt.includes(target) || target.includes(rt));
      });
    }
    // 3. Kemiripan kata >= 70%
    if (!hit && target) {
      const tWords = new Set(target.split(' ').filter(w => w.length > 2));
      if (tWords.size > 0) {
        let best = null, bestRatio = 0;
        raporTps.forEach(r => {
          if (usedRaporIds.has(r.id)) return;
          const rWords = gnNormText(r.teks).split(' ').filter(w => w.length > 2);
          if (!rWords.length) return;
          const same = rWords.filter(w => tWords.has(w)).length;
          const ratio = same / Math.max(tWords.size, rWords.length);
          if (ratio >= 0.7 && ratio > bestRatio) { bestRatio = ratio; best = r; }
        });
        hit = best;
      }
    }
    if (hit) usedRaporIds.add(hit.id);
    return {
      idx,
      tp,
      raporTp: hit || null
    };
  });
}

// Cocokkan 1 siswa rapor (NG.ss) ke data siswa Rekap TP berdasarkan Nama -> NISN -> NIS
function gnMatchSiswa(sRapor, siswaKelasGas, siswaAllGas, extraNamesInData) {
  const rNamaNorm = gnNormText(sRapor.nama);
  const rNisn = gnNormDigits(sRapor.nisn);
  const rNis = gnNormDigits(sRapor.nis);

  // 1. Cek Nama Persis di kelas yang sesuai
  let hit = siswaKelasGas.find(g => gnNormText(g.nama) === rNamaNorm);
  if (hit) return { namaGas: hit.nama, nisGas: gnGetFieldCI(hit, ['nis']), via: 'Nama', gasSiswa: hit };

  // 2. Cek NISN di kelas yang sesuai
  if (rNisn) {
    hit = siswaKelasGas.find(g => gnSameDigits(gnGetFieldCI(g, ['nisn', 'no_nisn', 'nisn_siswa']), rNisn));
    if (hit) return { namaGas: hit.nama, nisGas: gnGetFieldCI(hit, ['nis']), via: 'NISN', gasSiswa: hit };
  }

  // 3. Cek NISN di seluruh siswa GAS (antisipasi penulisan kelas sedikit berbeda di sheet siswa)
  if (rNisn) {
    hit = siswaAllGas.find(g => gnSameDigits(gnGetFieldCI(g, ['nisn', 'no_nisn', 'nisn_siswa']), rNisn));
    if (hit) return { namaGas: hit.nama, nisGas: gnGetFieldCI(hit, ['nis']), via: 'NISN', gasSiswa: hit };
  }

  // 4. Cek NIS di kelas yang sesuai (fallback bila NISN kosong)
  if (rNis) {
    hit = siswaKelasGas.find(g => gnSameDigits(gnGetFieldCI(g, ['nis', 'no_nis', 'nis_siswa']), rNis));
    if (hit) return { namaGas: hit.nama, nisGas: gnGetFieldCI(hit, ['nis']), via: 'NIS', gasSiswa: hit };
  }

  // 5. Fallback: cek langsung pada nama yang ada di data ujian / manualOverrides / rekap_siswa
  const extraHit = extraNamesInData.find(nm => gnNormText(nm) === rNamaNorm);
  if (extraHit) return { namaGas: extraHit, nisGas: sRapor.nis || '', via: 'Nama', gasSiswa: null };

  return null;
}

function ensureGenNilaiModal() {
  if (document.getElementById('gn-overlay')) return;
  const style = document.createElement('style');
  style.textContent = `
    .gn-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;z-index:99999;padding:16px;font-family:'Poppins',sans-serif}
    .gn-overlay.open{display:flex}
    .gn-box{background:#fff;width:100%;max-width:960px;max-height:92vh;border-radius:16px;box-shadow:0 24px 50px rgba(0,0,0,.25);display:flex;flex-direction:column;overflow:hidden}
    .gn-head{padding:16px 20px;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;display:flex;justify-content:space-between;align-items:center}
    .gn-head h4{margin:0;font-size:15.5px;font-weight:700}
    .gn-head small{display:block;opacity:.92;font-size:12px;margin-top:2px}
    .gn-close{background:rgba(255,255,255,.2);border:none;color:#fff;width:32px;height:32px;border-radius:8px;font-size:18px;cursor:pointer}
    .gn-body{padding:16px 20px;overflow-y:auto;flex:1}
    .gn-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:10px}
    @media(max-width:740px){.gn-grid{grid-template-columns:1fr 1fr}}
    @media(max-width:480px){.gn-grid{grid-template-columns:1fr}}
    .gn-field label{display:block;font-size:11.5px;font-weight:600;color:#475569;margin-bottom:4px}
    .gn-field input,.gn-field select{width:100%;padding:7px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:12.5px;box-sizing:border-box}
    .gn-status{padding:10px 12px;border-radius:10px;font-size:12.5px;margin:10px 0;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;line-height:1.45}
    .gn-status.ok{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}
    .gn-status.warn{background:#fffbeb;border-color:#fde68a;color:#92400e}
    .gn-status.err{background:#fef2f2;border-color:#fecaca;color:#991b1b}
    .gn-tbl-wrap{max-height:44vh;overflow:auto;border:1px solid #e2e8f0;border-radius:10px}
    .gn-tbl{width:100%;border-collapse:collapse;font-size:12px}
    .gn-tbl th,.gn-tbl td{padding:7px 9px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}
    .gn-tbl th{background:#f1f5f9;position:sticky;top:0;z-index:2;font-weight:700;color:#334155}
    .gn-pill{display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700}
    .gn-pill.nama{background:#d1fae5;color:#065f46}
    .gn-pill.nisn{background:#dbeafe;color:#1d4ed8}
    .gn-pill.nis{background:#e0e7ff;color:#3730a3}
    .gn-pill.miss{background:#fee2e2;color:#991b1b}
    .gn-tp-tag{display:inline-block;padding:2px 7px;border-radius:6px;font-size:11px;margin:1px 2px 2px 0;line-height:1.3}
    .gn-tp-tag.opt{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}
    .gn-tp-tag.low{background:#fffbeb;color:#92400e;border:1px solid #fde68a}
    .gn-foot{padding:14px 20px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
  `;
  document.head.appendChild(style);

  const div = document.createElement('div');
  div.id = 'gn-overlay';
  div.className = 'gn-overlay';
  div.innerHTML = `
    <div class="gn-box">
      <div class="gn-head">
        <div>
          <h4>⚡ Generate Nilai & Ceklis TP Otomatis</h4>
          <small id="gn-sub">Mengambil nilai rapor & nilai per TP dari Rekap TP (Google Sheet)</small>
        </div>
        <button type="button" class="gn-close" onclick="closeGenNilai()">✕</button>
      </div>
      <div class="gn-body">
        <div class="gn-grid">
          <div class="gn-field">
            <label>Mata Pelajaran (di Rekap TP)</label>
            <input type="text" id="gn-mapel" list="gn-mapel-list">
            <datalist id="gn-mapel-list"></datalist>
          </div>
          <div class="gn-field">
            <label>Kelas (di Rekap TP)</label>
            <input type="text" id="gn-kelas" list="gn-kelas-list">
            <datalist id="gn-kelas-list"></datalist>
          </div>
          <div class="gn-field">
            <label>Tahun Ajaran</label>
            <input type="text" id="gn-tahun" list="gn-tahun-list">
            <datalist id="gn-tahun-list"></datalist>
          </div>
          <div class="gn-field">
            <label>Semester</label>
            <select id="gn-semester">
              <option value="1 (Ganjil)">1 (Ganjil)</option>
              <option value="2 (Genap)">2 (Genap)</option>
              <option value="">Semua / Data Lama</option>
            </select>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button type="button" class="btn sm" id="gn-btn-load" onclick="loadPreviewNilai()">🔄 Muat Preview Nilai & TP</button>
          <span class="muted" style="font-size:11.5px">Pencocokan siswa: <b>Nama</b> → jika tidak cocok otomatis cek <b>NISN</b>. Nilai TP tertinggi → <b>Optimal</b>, terendah → <b>Perlu Peningkatan</b>.</span>
        </div>
        <div id="gn-status" class="gn-status">⏳ Menyiapkan data...</div>
        <div id="gn-tp-warn" class="gn-status warn" style="display:none"></div>
        <div id="gn-tbl-wrap" class="gn-tbl-wrap" style="display:none"></div>
      </div>
      <div class="gn-foot">
        <span class="muted" id="gn-foot-note" style="font-size:12px"></span>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn ghost" onclick="closeGenNilai()">Batal</button>
          <button type="button" class="btn" id="gn-btn-apply" disabled onclick="applyGenNilai()">✓ Terapkan ke Tabel Input Nilai</button>
        </div>
      </div>
    </div>
  `;
  div.addEventListener('click', e => { if (e.target === div) closeGenNilai(); });
  document.body.appendChild(div);
}

async function openGenNilai() {
  if (!NG || !NG.m) return;
  if (!NG.ss || !NG.ss.length) return toast('Belum ada data siswa di kelas ini.', 1);

  ensureGenNilaiModal();
  GEN_NILAI_PREVIEW = [];
  $('#gn-sub').textContent = `${NG.m.nama} • Kelas ${NG.m.kelas} • Semester ${+CFG.semester == 1 ? 'Ganjil' : 'Genap'} (${CFG.tahun_ajaran})`;
  $('#gn-tbl-wrap').style.display = 'none';
  $('#gn-tp-warn').style.display = 'none';
  $('#gn-btn-apply').disabled = true;
  $('#gn-foot-note').textContent = '';
  $('#gn-status').className = 'gn-status';
  $('#gn-status').textContent = '⏳ Menghubungkan ke aplikasi Rekap TP...';
  $('#gn-overlay').classList.add('open');

  try {
    const { opt, kelasList } = await gnEnsureGasMeta();
    $('#gn-mapel-list').innerHTML = opt.mapel.map(x => `<option value="${esc(x)}">`).join('');
    $('#gn-tahun-list').innerHTML = opt.tahun.map(x => `<option value="${esc(x)}">`).join('');
    $('#gn-kelas-list').innerHTML = kelasList.map(x => `<option value="${esc(x)}">`).join('');

    $('#gn-mapel').value = gnMatchBestMapel(NG.m.nama, opt.mapel);
    $('#gn-kelas').value = gnMatchBestKelas(NG.m.kelas, kelasList);
    $('#gn-tahun').value = opt.tahun.find(t => gnNormText(t) === gnNormText(CFG.tahun_ajaran)) || CFG.tahun_ajaran || '';
    $('#gn-semester').value = +CFG.semester == 1 ? '1 (Ganjil)' : '2 (Genap)';

    await loadPreviewNilai();
  } catch (e) {
    console.error(e);
    $('#gn-status').className = 'gn-status err';
    $('#gn-status').textContent = '❌ Gagal menghubungi Rekap TP. Periksa koneksi internet Anda.';
  }
}

function closeGenNilai() {
  const el = document.getElementById('gn-overlay');
  if (el) el.classList.remove('open');
}

async function loadPreviewNilai() {
  const mapel = $('#gn-mapel').value.trim();
  const kelas = $('#gn-kelas').value.trim();
  const tahun = $('#gn-tahun').value.trim();
  const semester = $('#gn-semester').value.trim();
  const st = $('#gn-status');
  const warnEl = $('#gn-tp-warn');
  const wrap = $('#gn-tbl-wrap');
  const btnLoad = $('#gn-btn-load');
  const btnApply = $('#gn-btn-apply');

  if (!mapel || !kelas || !tahun) {
    st.className = 'gn-status warn';
    st.textContent = '⚠️ Harap isi Mata Pelajaran, Kelas, dan Tahun Ajaran terlebih dahulu.';
    return;
  }

  btnLoad.disabled = true;
  btnApply.disabled = true;
  wrap.style.display = 'none';
  warnEl.style.display = 'none';
  GEN_NILAI_PREVIEW = [];
  st.className = 'gn-status';
  st.textContent = `⏳ Mengambil data Rekap TP & rincian nilai per TP untuk ${mapel} (${kelas})...`;

  try {
    const { siswaAll } = await gnEnsureGasMeta();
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
      st.className = 'gn-status warn';
      st.innerHTML = `⚠️ Data Rekap TP tidak ditemukan untuk <b>${esc(mapel)}</b> — Kelas <b>${esc(kelas)}</b> — TA <b>${esc(tahun)}</b>.`;
      return;
    }

    const d = json.data;
    const rawList = Array.isArray(d.tp_list) ? d.tp_list : [];
    const absensiCfg = rawList.find(t => t && (t.mode === 'absensi' || t.isAbsensi)) || null;
    const tpBiasa = rawList.filter(t => t && t.mode !== 'absensi' && !t.isAbsensi);

    // Muat semua ujian yang dirujuk TP mode otomatis
    const uniqueExams = [...new Set(tpBiasa.filter(t => t.mode !== 'manual' && t.jenisUjian).map(t => t.jenisUjian))];
    if (uniqueExams.length) {
      st.textContent = `⏳ Memuat data ${uniqueExams.length} ujian sumatif dari Google Sheet...`;
      await Promise.all(uniqueExams.map(j => gnFetchExamData(mapel, kelas, tahun, j)));
    }

    let absStats = null;
    if (absensiCfg) {
      st.textContent = '⏳ Memuat data absensi untuk perhitungan nilai rapor...';
      absStats = await gnComputeAbsensiStats(absensiCfg, kelas);
    }

    // Petakan TP Rekap TP ke TP Rapor (NG.tps)
    const tpMappings = gnMapTpToRapor(tpBiasa, NG.tps || []);
    const matchedTpCount = tpMappings.filter(m => m.raporTp).length;
    const unmatchedTps = tpMappings.filter(m => !m.raporTp);

    if (!NG.tps.length) {
      warnEl.style.display = 'block';
      warnEl.innerHTML = '⚠️ Daftar Tujuan Pembelajaran (TP) di menu <b>KKM & Tujuan Pembelajaran</b> masih kosong. Nilai angka tetap bisa di-generate, tetapi ceklis TP baru bisa terisi otomatis setelah Anda menjalankan <b>⚡ Generate KKM & TP</b> di menu KKM & TP.';
    } else if (unmatchedTps.length) {
      warnEl.style.display = 'block';
      warnEl.innerHTML = `⚠️ ${unmatchedTps.length} dari ${tpBiasa.length} TP di Rekap TP belum cocok dengan TP di rapor (${unmatchedTps.map(u => esc(u.tp.nama)).join('; ')}). Jika ingin semua TP sinkron, jalankan <b>⚡ Generate KKM & TP</b> di menu KKM & TP terlebih dahulu.`;
    }

    // Kumpulkan kandidat siswa di kelas yang sesuai dari GAS
    const targetKelasKey = gnNormKelas(kelas);
    const siswaKelasGas = siswaAll.filter(s => gnNormKelas(s.kelas) === targetKelasKey);

    // Kumpulkan nama tambahan yang muncul di manualOverrides / exam dataMap / rekap_siswa sebagai fallback terakhir
    const extraSet = new Set();
    tpBiasa.forEach(tp => Object.keys(tp.manualOverrides || {}).forEach(k => extraSet.add(k)));
    uniqueExams.forEach(j => {
      const ex = GAS_EXAM_CACHE[`${mapel}|${kelas}|${tahun}|${j}`];
      if (ex && ex.dataMap) Object.values(ex.dataMap).forEach(r => { if (r.nama) extraSet.add(r.nama); });
    });
    if (Array.isArray(d.rekap_siswa)) d.rekap_siswa.forEach(r => { if (r.nama) extraSet.add(r.nama); });
    const extraNames = [...extraSet];

    const kkmRef = Number(NG.m.kkm) || Number(d.kkm) || 75;
    let cntNama = 0, cntNisn = 0, cntNis = 0, cntMiss = 0, cntReady = 0;

    GEN_NILAI_PREVIEW = NG.ss.map(sRapor => {
      const m = gnMatchSiswa(sRapor, siswaKelasGas, siswaAll, extraNames);
      if (!m) {
        cntMiss++;
        return { siswaId: sRapor.id, sRapor, matched: false, via: '', namaGas: '', nilaiAkhir: null, capai: [], perlu: [] };
      }
      if (m.via === 'Nama') cntNama++;
      else if (m.via === 'NISN') cntNisn++;
      else if (m.via === 'NIS') cntNis++;

      let sum = 0, cnt = 0;
      const scoredMappedTps = [];

      tpMappings.forEach(mp => {
        const val = gnHitungNilaiTP(m.namaGas, mp.tp, mapel, kelas, tahun);
        if (val !== null && !isNaN(val)) {
          sum += val;
          cnt++;
          if (mp.raporTp) {
            scoredMappedTps.push({ tpId: mp.raporTp.id, teks: mp.raporTp.teks, nilai: val });
          }
        }
      });

      if (absensiCfg) {
        const absVal = gnGetNilaiAbsensi(m.namaGas, m.nisGas, absensiCfg, absStats);
        if (absVal !== null && !isNaN(absVal) && absensiCfg.includeInAverage !== false) {
          sum += absVal;
          cnt++;
        }
      }

      // Fallback bila rekap_siswa tersedia dan hitungan kosong
      let avg = cnt > 0 ? (sum / cnt) : null;
      if (avg === null && Array.isArray(d.rekap_siswa)) {
        const rs = d.rekap_siswa.find(r => gnNormText(r.nama) === gnNormText(m.namaGas));
        if (rs && rs.rata_rata !== null && rs.rata_rata !== undefined && !isNaN(parseFloat(rs.rata_rata))) {
          avg = parseFloat(rs.rata_rata);
        }
      }

      const nilaiAkhir = avg !== null ? Math.max(0, Math.min(100, Math.round(avg))) : null;

      // Tentukan TP Tercapai Optimal (nilai tertinggi) & TP Perlu Peningkatan (nilai terendah)
      let capai = [], perlu = [];
      if (scoredMappedTps.length > 0) {
        const maxVal = Math.max(...scoredMappedTps.map(x => x.nilai));
        const minVal = Math.min(...scoredMappedTps.map(x => x.nilai));
        if (Math.abs(maxVal - minVal) < 0.001) {
          // Semua nilai TP anak sama persis (atau hanya 1 TP): tentukan berdasarkan KKM agar tidak bentrok
          if (maxVal >= kkmRef) capai = scoredMappedTps;
          else perlu = scoredMappedTps;
        } else {
          capai = scoredMappedTps.filter(x => Math.abs(x.nilai - maxVal) < 0.001);
          perlu = scoredMappedTps.filter(x => Math.abs(x.nilai - minVal) < 0.001);
        }
      }

      if (nilaiAkhir !== null || capai.length || perlu.length) cntReady++;
      return { siswaId: sRapor.id, sRapor, matched: true, via: m.via, namaGas: m.namaGas, nilaiAkhir, capai, perlu };
    });

    const fmtScore = v => Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, '');
    const shortTp = t => t.length > 48 ? t.slice(0, 48) + '…' : t;

    st.className = cntReady > 0 ? 'gn-status ok' : 'gn-status warn';
    st.innerHTML = `✅ Data dimuat: <b>${cntNama + cntNisn + cntNis} dari ${NG.ss.length} siswa</b> cocok (<b>${cntNama}</b> via Nama, <b>${cntNisn}</b> via NISN${cntNis ? `, <b>${cntNis}</b> via NIS` : ''}${cntMiss ? `, <b>${cntMiss}</b> tidak ditemukan` : ''}). TP cocok: <b>${matchedTpCount}/${tpBiasa.length}</b>.${fallbackLegacy ? ' <small>(Data Rekap TP tanpa label semester)</small>' : ''}`;

    wrap.style.display = 'block';
    wrap.innerHTML = `<table class="gn-tbl">
      <thead>
        <tr>
          <th style="width:36px">No</th>
          <th>Siswa (Rapor)</th>
          <th style="width:95px">Cocok Via</th>
          <th style="width:65px">Nilai</th>
          <th>TP Tercapai Optimal (Tertinggi)</th>
          <th>TP Perlu Peningkatan (Terendah)</th>
        </tr>
      </thead>
      <tbody>
        ${GEN_NILAI_PREVIEW.map((row, idx) => {
          const pillCls = !row.matched ? 'miss' : row.via === 'Nama' ? 'nama' : row.via === 'NISN' ? 'nisn' : 'nis';
          const viaLbl = !row.matched ? 'Tidak ketemu' : `✓ ${row.via}`;
          const diffNote = (row.matched && gnNormText(row.namaGas) !== gnNormText(row.sRapor.nama))
            ? `<div style="font-size:10.5px;color:#1d4ed8">Di Rekap TP: ${esc(row.namaGas)}</div>` : '';
          const optHtml = row.capai.length
            ? row.capai.map(x => `<span class="gn-tp-tag opt" title="${esc(x.teks)}"><b>${fmtScore(x.nilai)}</b> • ${esc(shortTp(x.teks))}</span>`).join('')
            : '<span class="muted">-</span>';
          const lowHtml = row.perlu.length
            ? row.perlu.map(x => `<span class="gn-tp-tag low" title="${esc(x.teks)}"><b>${fmtScore(x.nilai)}</b> • ${esc(shortTp(x.teks))}</span>`).join('')
            : '<span class="muted">-</span>';
          return `<tr>
            <td>${idx + 1}</td>
            <td><b>${esc(row.sRapor.nama)}</b><div class="muted" style="font-size:10.5px">NISN: ${esc(row.sRapor.nisn || '-')}</div>${diffNote}</td>
            <td><span class="gn-pill ${pillCls}">${viaLbl}</span></td>
            <td style="font-weight:700;font-size:13px">${row.nilaiAkhir !== null ? row.nilaiAkhir : '-'}</td>
            <td>${optHtml}</td>
            <td>${lowHtml}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;

    $('#gn-foot-note').textContent = `${cntReady} siswa siap diterapkan. Siswa yang tidak ditemukan tidak akan diubah.`;
    btnApply.disabled = cntReady === 0;
  } catch (e) {
    console.error(e);
    st.className = 'gn-status err';
    st.textContent = '❌ Terjadi kesalahan saat mengambil atau menghitung data dari Rekap TP.';
  } finally {
    btnLoad.disabled = false;
  }
}

function applyGenNilai() {
  if (!GEN_NILAI_PREVIEW.length) return;
  let appliedNilai = 0, appliedTp = 0;

  GEN_NILAI_PREVIEW.forEach(row => {
    if (!row.matched) return;
    const tr = document.querySelector(`#ng tr[data-s="${row.siswaId}"]`);
    if (!tr) return;

    if (row.nilaiAkhir !== null) {
      const inp = tr.querySelector('.nv');
      if (inp) { inp.value = row.nilaiAkhir; appliedNilai++; }
    }

    if (row.capai.length || row.perlu.length) {
      const capaiSet = new Set(row.capai.map(x => Number(x.tpId)));
      const perluSet = new Set(row.perlu.map(x => Number(x.tpId)));

      // Reset dulu semua checkbox pada baris siswa ini
      tr.querySelectorAll('[data-k="p"]').forEach(p => { p.disabled = false; p.checked = false; });
      tr.querySelectorAll('[data-k="c"]').forEach(c => {
        c.checked = capaiSet.has(Number(c.dataset.t));
        tpChg(c);
      });
      tr.querySelectorAll('[data-k="p"]').forEach(p => {
        if (!p.disabled && perluSet.has(Number(p.dataset.t))) p.checked = true;
      });
      appliedTp++;
    }
  });

  closeGenNilai();
  toast(`${appliedNilai} nilai & ${appliedTp} ceklis TP diterapkan. Klik Simpan Nilai untuk menyimpan.`);
}
