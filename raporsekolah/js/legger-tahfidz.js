// Download Legger Nilai Tahfidz (Guru Tahfidz) — Excel (2 sheet) & PDF + Tanda Tangan
let KLS = [], KL = '', SM = 1, MODE = 'rekap', LT = null;
const TK = ['tajwid', 'tartil', 'fashahah', 'adab'];

(async () => {
  if (!await init()) return;
  try {
    SM = +CFG.semester || 1;
    KLS = ME.role == 'admin'
      ? [...new Set((await all(() => sb.from('siswa').select('kelas'))).map(x => x.kelas))].sort()
      : (ME.kelas || '').split(',').map(x => x.trim()).filter(Boolean);
    if (!KLS.length) {
      $('#content').innerHTML = '<div class="card muted">Kolom kelas pada akun Anda masih kosong. Minta admin mengisi kelas yang Anda ajar.</div>';
      return;
    }
    KL = KLS[0];
    showTahfidz();
  } catch (e) { fail(e); }
})();

// Ambil warna tema pink dari CSS variabel --pink (mengikuti tema rapor sekolah)
function getPinkTheme() {
  let rgb = [219, 39, 119]; // fallback #db2777
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--pink').trim();
    if (raw) {
      if (raw.startsWith('#')) {
        let h = raw.slice(1);
        if (h.length === 3) h = h.split('').map(c => c + c).join('');
        if (h.length === 6) {
          const n = parseInt(h, 16);
          rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        }
      } else {
        const m = raw.match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (m) rgb = [+m[1], +m[2], +m[3]];
      }
    }
  } catch (e) {}
  const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));
  return {
    primary: rgb,
    dark: mix(rgb, [45, 10, 28], 0.35),
    softBg: mix(rgb, [255, 255, 255], 0.93),
    statBg: mix(rgb, [255, 255, 255], 0.84),
    statBg2: mix(rgb, [255, 255, 255], 0.90),
    border: mix(rgb, [255, 255, 255], 0.68)
  };
}

const normKelasTh = s => String(s || '').trim().toLowerCase();
const surahLatin = n => LATIN[n - 1] || ('Surah ' + n);
const predLabel = n => {
  if (n == null) return '';
  const p = PRED.find(x => n >= x[0]);
  return p ? p[1] : '';
};
const slugFile = s => String(s || '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

function calcStat(vals) {
  const vs = vals.filter(v => v != null).map(Number);
  return {
    avg: vs.length ? +(vs.reduce((a, b) => a + b, 0) / vs.length).toFixed(1) : '',
    max: vs.length ? Math.max(...vs) : '',
    min: vs.length ? Math.min(...vs) : ''
  };
}

async function loadLeggerTahfidz(kelas, sem) {
  const ta = CFG.tahun_ajaran;
  const S = chk(await sb.from('siswa').select('id,nama,nisn,nis').eq('kelas', kelas).order('nama'));
  const TG = chk(await sb.from('tahfidz_target').select('*').eq('kelas', kelas).eq('tahun', ta).eq('semester', sem).maybeSingle());
  const ids = S.map(s => s.id), cur = {}, hist = {}, TSK = {}, TS = {};

  if (ids.length) {
    (await all(() => sb.from('tahfidz_nilai').select('*').in('siswa_id', ids))).forEach(r => {
      if (r.tahun == ta && r.semester == sem) (cur[r.siswa_id] ??= {})[r.surah] = r.nilai;
      if (r.tahun < ta || (r.tahun == ta && r.semester <= sem)) {
        const k = r.tahun + '|' + r.semester, o = (hist[r.siswa_id] ??= {});
        if (!o[r.surah] || k > o[r.surah].k) o[r.surah] = { k, v: r.nilai };
      }
    });
    chk(await sb.from('tahfidz_target_siswa').select('*').eq('tahun', ta).eq('semester', sem).in('siswa_id', ids))
      .forEach(r => { TSK[r.siswa_id] = r; });
    chk(await sb.from('tahfidz_tahsin').select('*').eq('tahun', ta).eq('semester', sem).in('siswa_id', ids))
      .forEach(r => { TS[r.siswa_id] = r; });
  }

  // Daftar guru tahfidz untuk tanda tangan (prioritaskan guru yang login)
  const allProf = chk(await sb.from('profiles').select('id,nama,jabatan,kelas'));
  const semuaGuruTh = allProf.filter(p => /tahfidz/i.test(p.jabatan || ''));
  const guruKelas = semuaGuruTh.filter(p => (p.kelas || '').split(',').map(normKelasTh).includes(normKelasTh(kelas)));
  let daftarGuru = (guruKelas.length ? guruKelas : semuaGuruTh).map(p => (p.nama || '').trim()).filter(Boolean);
  const isGuruTh = !!ME.tahfidz && ME.role !== 'admin';
  if (isGuruTh && ME.nama) daftarGuru = [ME.nama.trim(), ...daftarGuru];
  daftarGuru = [...new Set(daftarGuru)];
  const defaultGuru = (isGuruTh && ME.nama) ? ME.nama.trim() : (daftarGuru[0] || ME.nama || '');

  // Gabungan posisi surah standar (Al-Fatihah..An-Naba') + target kelas + target khusus
  const posSet = new Set(BASE_POS);
  if (TG) for (let p = TG.dari; p <= TG.sampai; p++) posSet.add(p);
  Object.values(TSK).forEach(t => { if (t) for (let p = t.dari; p <= t.sampai; p++) posSet.add(p); });
  const posList = [...posSet].sort((a, b) => a - b);

  const siswa = S.map(s => {
    const eff = TSK[s.id] || TG;
    const E = eff ? rentang(eff.dari, eff.sampai) : [];
    const c = cur[s.id] || {};
    const t = TS[s.id] || {};
    const nilaiSurah = {};
    posList.forEach(p => {
      const n = URUTAN[p - 1];
      nilaiSurah[n] = c[n] != null ? Number(c[n]) : (hist[s.id]?.[n]?.v != null ? Number(hist[s.id][n].v) : null);
    });

    const jmlTarget = E.length;
    const hafal = E.filter(n => (c[n] || 0) > 0).length;
    const pen = jmlTarget ? Math.round(hafal * 100 / jmlTarget) : null;
    const rataHafalan = jmlTarget ? +(E.reduce((a, n) => a + (c[n] || 0), 0) / jmlTarget).toFixed(1) : null;
    const tf = TK.filter(k => t[k] != null).length;
    const nilaiAkhir = (tf > 0 || jmlTarget > 0)
      ? Math.round((TK.reduce((a, k) => a + (t[k] || 0), 0) + (pen || 0)) / 5)
      : null;

    const targetLabel = eff
      ? `${surahLatin(URUTAN[eff.dari - 1])} - ${surahLatin(URUTAN[eff.sampai - 1])}`
      : '-';

    return {
      ...s,
      khusus: !!TSK[s.id],
      targetLabel,
      jmlTarget,
      hafal,
      rataHafalan,
      pen,
      tajwid: t.tajwid != null ? Number(t.tajwid) : null,
      tartil: t.tartil != null ? Number(t.tartil) : null,
      fashahah: t.fashahah != null ? Number(t.fashahah) : null,
      adab: t.adab != null ? Number(t.adab) : null,
      nilaiAkhir,
      predikat: predLabel(nilaiAkhir),
      nilaiSurah
    };
  });

  const stat = {
    rataHafalan: calcStat(siswa.map(s => s.rataHafalan)),
    pen: calcStat(siswa.map(s => s.pen)),
    tajwid: calcStat(siswa.map(s => s.tajwid)),
    tartil: calcStat(siswa.map(s => s.tartil)),
    fashahah: calcStat(siswa.map(s => s.fashahah)),
    adab: calcStat(siswa.map(s => s.adab)),
    nilaiAkhir: calcStat(siswa.map(s => s.nilaiAkhir)),
    surah: {}
  };
  posList.forEach(p => {
    const n = URUTAN[p - 1];
    stat.surah[n] = calcStat(siswa.map(s => s.nilaiSurah[n]));
  });

  const targetKelasTeks = TG
    ? `${surahLatin(URUTAN[TG.dari - 1])} - ${surahLatin(URUTAN[TG.sampai - 1])} (${rentang(TG.dari, TG.sampai).length} surah)`
    : 'Belum diatur';

  return { cfg: CFG, kelas, sem, guru: defaultGuru, daftarGuru, posList, targetKelasTeks, siswa, stat };
}

async function showTahfidz() {
  $('#content').innerHTML = '<div class="card"><p class="muted">Memuat data legger tahfidz…</p></div>';
  try { LT = await loadLeggerTahfidz(KL, SM); } catch (e) { return fail(e); }
  renderTahfidz();
}

function renderTahfidz() {
  const { kelas, sem, guru, daftarGuru, posList, targetKelasTeks, siswa, stat, cfg } = LT;
  const semLabel = sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = sem == 1 ? 'ganjil' : 'genap';
  const tempat = cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(cfg['tgl_' + g]) : (cfg['tgl_' + g] || '..............');

  const optGuru = daftarGuru.length
    ? daftarGuru.map(nm => `<option value="${esc(nm)}" ${nm == guru ? 'selected' : ''}>${esc(nm)}</option>`).join('')
    : `<option value="${esc(guru)}">${esc(guru || '(Guru Tahfidz)')}</option>`;

  let tableHTML = '<p class="muted">Belum ada data siswa pada kelas ini.</p>';
  if (siswa.length && MODE === 'rekap') {
    const rows = siswa.map((s, i) => `<tr>
      <td style="text-align:center">${i + 1}</td>
      <td style="white-space:nowrap">${esc(s.nisn || '')}</td>
      <td style="white-space:nowrap">${esc(s.nis || '')}</td>
      <td style="white-space:nowrap"><b>${esc(s.nama)}</b>${s.khusus ? ' <small class="muted">(khusus)</small>' : ''}</td>
      <td style="white-space:nowrap;font-size:12px">${esc(s.targetLabel)}</td>
      <td style="text-align:center">${s.jmlTarget || ''}</td>
      <td style="text-align:center">${s.jmlTarget ? s.hafal : ''}</td>
      <td style="text-align:center"><b>${s.rataHafalan ?? ''}</b></td>
      <td style="text-align:center">${s.pen != null ? s.pen + '%' : ''}</td>
      <td style="text-align:center">${s.tajwid ?? ''}</td>
      <td style="text-align:center">${s.tartil ?? ''}</td>
      <td style="text-align:center">${s.fashahah ?? ''}</td>
      <td style="text-align:center">${s.adab ?? ''}</td>
      <td style="text-align:center;${s.nilaiAkhir != null && s.nilaiAkhir < 60 ? 'color:#d93025;' : ''}font-weight:700">${s.nilaiAkhir ?? ''}</td>
      <td style="text-align:center;white-space:nowrap">${esc(s.predikat)}</td>
    </tr>`).join('');

    const foot = (label, key, bg) => `<tr style="background:${bg};font-weight:${key === 'avg' ? 600 : 400}">
      <td colspan="7" style="text-align:right">${label}</td>
      <td style="text-align:center">${stat.rataHafalan[key]}</td>
      <td style="text-align:center">${stat.pen[key] !== '' ? stat.pen[key] + '%' : ''}</td>
      <td style="text-align:center">${stat.tajwid[key]}</td>
      <td style="text-align:center">${stat.tartil[key]}</td>
      <td style="text-align:center">${stat.fashahah[key]}</td>
      <td style="text-align:center">${stat.adab[key]}</td>
      <td style="text-align:center">${stat.nilaiAkhir[key]}</td>
      <td></td>
    </tr>`;

    tableHTML = `<table class="tb" style="font-size:13px">
      <thead><tr>
        <th style="text-align:center">No</th><th>NISN</th><th>NIS</th><th>Nama Siswa</th><th>Target Hafalan</th>
        <th style="text-align:center">Jml</th><th style="text-align:center">Hafal</th><th style="text-align:center">Rata² Hafalan</th>
        <th style="text-align:center">Pencapaian</th><th style="text-align:center">Tajwid</th><th style="text-align:center">Tartil</th>
        <th style="text-align:center">Fashahah</th><th style="text-align:center">Adab</th><th style="text-align:center">Nilai Akhir</th>
        <th style="text-align:center">Predikat</th>
      </tr></thead>
      <tbody>${rows}${foot('Rata-rata Kelas', 'avg', 'rgba(219,39,119,.09)')}${foot('Nilai Tertinggi', 'max', 'rgba(219,39,119,.04)')}${foot('Nilai Terendah', 'min', 'rgba(219,39,119,.04)')}</tbody>
    </table>`;
  } else if (siswa.length && MODE === 'detail') {
    const thSurah = posList.map(p => {
      const n = URUTAN[p - 1];
      return `<th style="text-align:center;min-width:62px;font-size:11px">${esc(surahLatin(n))}</th>`;
    }).join('');
    const rows = siswa.map((s, i) => `<tr>
      <td style="text-align:center">${i + 1}</td>
      <td style="white-space:nowrap">${esc(s.nisn || '')}</td>
      <td style="white-space:nowrap">${esc(s.nis || '')}</td>
      <td style="white-space:nowrap"><b>${esc(s.nama)}</b></td>
      ${posList.map(p => {
        const v = s.nilaiSurah[URUTAN[p - 1]];
        return `<td style="text-align:center;${v != null && v < 60 ? 'color:#d93025;font-weight:600' : ''}">${v ?? ''}</td>`;
      }).join('')}
      <td style="text-align:center"><b>${s.rataHafalan ?? ''}</b></td>
      <td style="text-align:center">${s.tajwid ?? ''}</td>
      <td style="text-align:center">${s.tartil ?? ''}</td>
      <td style="text-align:center">${s.fashahah ?? ''}</td>
      <td style="text-align:center">${s.adab ?? ''}</td>
      <td style="text-align:center">${s.pen != null ? s.pen + '%' : ''}</td>
      <td style="text-align:center"><b>${s.nilaiAkhir ?? ''}</b></td>
    </tr>`).join('');

    tableHTML = `<table class="tb" style="font-size:12.5px">
      <thead><tr>
        <th style="text-align:center">No</th><th>NISN</th><th>NIS</th><th>Nama Siswa</th>${thSurah}
        <th style="text-align:center">Rata²</th><th style="text-align:center">Tajwid</th><th style="text-align:center">Tartil</th>
        <th style="text-align:center">Fashahah</th><th style="text-align:center">Adab</th><th style="text-align:center">Capai</th>
        <th style="text-align:center">Akhir</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  $('#content').innerHTML = `
  <div class="card">
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px">
      <select style="max-width:150px" onchange="KL=this.value;showTahfidz()">
        ${KLS.map(k => `<option value="${esc(k)}" ${k == KL ? 'selected' : ''}>Kelas ${esc(k)}</option>`).join('')}
      </select>
      <select style="max-width:185px" onchange="SM=+this.value;showTahfidz()">
        <option value="1" ${SM == 1 ? 'selected' : ''}>Semester 1 (Ganjil)</option>
        <option value="2" ${SM == 2 ? 'selected' : ''}>Semester 2 (Genap)</option>
      </select>
      <select style="min-width:200px" onchange="LT.guru=this.value;renderTahfidz()">
        ${optGuru}
      </select>
      <select style="max-width:225px" onchange="MODE=this.value;renderTahfidz()">
        <option value="rekap" ${MODE == 'rekap' ? 'selected' : ''}>Tampilan: Rekap Nilai (Ringkas)</option>
        <option value="detail" ${MODE == 'detail' ? 'selected' : ''}>Tampilan: Detail per Surah</option>
      </select>
      <button class="btn" onclick="downloadTahfidzXLSX()">Download Excel (.xlsx)</button>
      <button class="btn alt" onclick="downloadTahfidzPDF()">Download PDF (.pdf)</button>
    </div>
    <p class="muted" style="margin:0">
      Legger Tahfidz Kelas ${esc(kelas)} • Semester ${semLabel} • TA ${esc(cfg.tahun_ajaran)} • Target Kelas: ${esc(targetKelasTeks)} • ${siswa.length} siswa.
      File Excel otomatis berisi 2 sheet (Rekap Nilai &amp; Detail per Surah).
    </p>
  </div>
  <div class="card" style="overflow-x:auto">
    ${tableHTML}
    ${siswa.length ? `<div style="display:flex;justify-content:space-between;gap:24px;margin-top:24px;padding:0 16px;font-size:13px;flex-wrap:wrap">
      <div style="text-align:center;min-width:220px">
        Mengetahui,<br>Kepala Sekolah<br><br><br>
        <b>( ${esc(cfg.kepsek || '..............................')} )</b>
      </div>
      <div style="text-align:center;min-width:220px">
        ${esc(tempat)}, ${esc(tglText)}<br>Guru Tahfidz<br><br><br>
        <b>( ${esc(guru || '..............................')} )</b>
      </div>
    </div>` : ''}
  </div>`;
}

function appendSignatureAOA(aoa, rightColIdx, cfg, guru, sem) {
  const g = sem == 1 ? 'ganjil' : 'genap';
  const tempat = cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(cfg['tgl_' + g]) : (cfg['tgl_' + g] || '..............');
  const row = (l, r) => {
    const a = new Array(Math.max(rightColIdx + 1, 5)).fill('');
    a[1] = l;
    a[rightColIdx] = r;
    return a;
  };
  aoa.push([]);
  aoa.push([]);
  aoa.push(row('Mengetahui,', `${tempat}, ${tglText}`));
  aoa.push(row('Kepala Sekolah', 'Guru Tahfidz'));
  aoa.push([]);
  aoa.push([]);
  aoa.push([]);
  aoa.push(row(`( ${cfg.kepsek || '..............................'} )`, `( ${guru || '..............................'} )`));
}

function downloadTahfidzXLSX() {
  if (!LT || !LT.siswa.length) { toast('Tidak ada data untuk diunduh.', 1); return; }
  const { kelas, sem, guru, posList, targetKelasTeks, siswa, stat, cfg } = LT;
  const semText = sem == 1 ? '1 (Ganjil)' : '2 (Genap)';

  // Sheet 1: Rekap Nilai Hafalan & Bacaan
  const aoa1 = [
    ['LEGGER REKAP NILAI TAHFIDZ'],
    [`Sekolah: ${cfg.sekolah_nama || '-'} | Kelas: ${kelas} | Semester: ${semText} | Tahun Pelajaran: ${cfg.tahun_ajaran || '-'}`],
    [`Target Kelas: ${targetKelasTeks} | Guru Tahfidz: ${guru || '-'}`],
    [],
    ['No', 'NISN', 'NIS', 'Nama Siswa', 'Target Hafalan', 'Jml Target', 'Surah Hafal', 'Rata-rata Hafalan', 'Pencapaian (%)', 'Tajwid', 'Tartil', 'Fashahah', 'Adab', 'Nilai Akhir Bacaan', 'Predikat']
  ];
  siswa.forEach((s, i) => {
    aoa1.push([
      i + 1, s.nisn || '', s.nis || '', s.nama, s.targetLabel,
      s.jmlTarget || '', s.jmlTarget ? s.hafal : '', s.rataHafalan ?? '',
      s.pen ?? '', s.tajwid ?? '', s.tartil ?? '', s.fashahah ?? '',
      s.adab ?? '', s.nilaiAkhir ?? '', s.predikat
    ]);
  });
  aoa1.push([]);
  const statLine = (lbl, k) => ['', '', '', lbl, '', '', '', stat.rataHafalan[k], stat.pen[k], stat.tajwid[k], stat.tartil[k], stat.fashahah[k], stat.adab[k], stat.nilaiAkhir[k], ''];
  aoa1.push(statLine('Rata-rata Kelas', 'avg'));
  aoa1.push(statLine('Nilai Tertinggi', 'max'));
  aoa1.push(statLine('Nilai Terendah', 'min'));
  appendSignatureAOA(aoa1, 12, cfg, guru, sem);

  const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
  ws1['!cols'] = [
    { wch: 5 }, { wch: 14 }, { wch: 13 }, { wch: 28 }, { wch: 28 },
    { wch: 10 }, { wch: 11 }, { wch: 14 }, { wch: 13 },
    { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 8 }, { wch: 14 }, { wch: 14 }
  ];

  // Sheet 2: Detail Hafalan per Surah + Bacaan
  const surahNums = posList.map(p => URUTAN[p - 1]);
  const aoa2 = [
    ['LEGGER DETAIL NILAI HAFALAN PER SURAH & BACAAN'],
    [`Sekolah: ${cfg.sekolah_nama || '-'} | Kelas: ${kelas} | Semester: ${semText} | Tahun Pelajaran: ${cfg.tahun_ajaran || '-'}`],
    [`Guru Tahfidz: ${guru || '-'}`],
    [],
    ['No', 'NISN', 'NIS', 'Nama Siswa', ...surahNums.map(surahLatin), 'Rata-rata Hafalan', 'Pencapaian (%)', 'Tajwid', 'Tartil', 'Fashahah', 'Adab', 'Nilai Akhir', 'Predikat']
  ];
  siswa.forEach((s, i) => {
    aoa2.push([
      i + 1, s.nisn || '', s.nis || '', s.nama,
      ...surahNums.map(n => s.nilaiSurah[n] ?? ''),
      s.rataHafalan ?? '', s.pen ?? '', s.tajwid ?? '', s.tartil ?? '',
      s.fashahah ?? '', s.adab ?? '', s.nilaiAkhir ?? '', s.predikat
    ]);
  });
  aoa2.push([]);
  const sRow = (lbl, k) => ['', '', '', lbl, ...surahNums.map(n => stat.surah[n][k]), stat.rataHafalan[k], stat.pen[k], stat.tajwid[k], stat.tartil[k], stat.fashahah[k], stat.adab[k], stat.nilaiAkhir[k], ''];
  aoa2.push(sRow('Rata-rata Kelas', 'avg'));
  aoa2.push(sRow('Nilai Tertinggi', 'max'));
  aoa2.push(sRow('Nilai Terendah', 'min'));
  appendSignatureAOA(aoa2, Math.max(6, 4 + surahNums.length + 2), cfg, guru, sem);

  const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
  ws2['!cols'] = [
    { wch: 5 }, { wch: 14 }, { wch: 13 }, { wch: 28 },
    ...surahNums.map(n => ({ wch: Math.max(9, Math.min(16, surahLatin(n).length + 2)) })),
    { wch: 14 }, { wch: 13 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 8 }, { wch: 11 }, { wch: 14 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, `Rekap Tahfidz ${kelas}`.slice(0, 31));
  XLSX.utils.book_append_sheet(wb, ws2, `Detail Surah ${kelas}`.slice(0, 31));
  const fname = `Legger_Tahfidz_Kelas_${slugFile(kelas)}_Sem${sem}_${slugFile(cfg.tahun_ajaran)}.xlsx`;
  XLSX.writeFile(wb, fname);
  logit(`Download legger tahfidz Excel kelas ${kelas} semester ${sem}`);
  toast('File legger tahfidz Excel berhasil diunduh.');
}

function drawPdfHeader(doc, pageW, pink, title, sub1, sub2, sem, tahun) {
  doc.setFillColor(...pink.primary);
  doc.roundedRect(10, 8, pageW - 20, 9.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text(title, 14, 14);
  doc.text(`SEMESTER ${sem} (${sem == 1 ? 'GANJIL' : 'GENAP'})  •  ${tahun || '-'}`, pageW - 14, 14, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...pink.dark);
  doc.text(sub1, pageW / 2, 22.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(70, 55, 65);
  doc.text(sub2, pageW / 2, 27, { align: 'center' });
}

function downloadTahfidzPDF() {
  if (!LT || !LT.siswa.length) { toast('Tidak ada data untuk diunduh.', 1); return; }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    toast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 1);
    return;
  }

  const { jsPDF } = window.jspdf;
  const pink = getPinkTheme();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [215, 330] });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const { kelas, sem, guru, posList, targetKelasTeks, siswa, stat, cfg } = LT;
  const semText = sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = sem == 1 ? 'ganjil' : 'genap';
  const schoolUp = String(cfg.sekolah_nama || 'Rapor Digital').toUpperCase();
  const sub = `Kelas: ${kelas}   |   Semester: ${semText}   |   Target Kelas: ${targetKelasTeks}   |   Guru Tahfidz: ${guru || '-'}`;

  const nisWidths = (fontSize, pad) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    const wNisn = Math.max(doc.getTextWidth('NISN'), ...siswa.map(s => doc.getTextWidth(String(s.nisn || ''))));
    const wNis = Math.max(doc.getTextWidth('NIS'), ...siswa.map(s => doc.getTextWidth(String(s.nis || ''))));
    return {
      nisnColW: Math.max(19, Math.ceil(wNisn + pad * 2 + 3.5)),
      nisColW: Math.max(18, Math.ceil(wNis + pad * 2 + 3.5))
    };
  };

  if (MODE === 'rekap') {
    drawPdfHeader(doc, pageW, pink, 'LEGGER REKAP NILAI TAHFIDZ', schoolUp, sub, sem, cfg.tahun_ajaran);
    const head = [[
      'No', 'NISN', 'NIS', 'Nama Siswa', 'Target Hafalan',
      'Jml', 'Hafal', 'Rata2\nHafalan', 'Capai\n(%)',
      'Tajwid', 'Tartil', 'Fashahah', 'Adab', 'Nilai\nAkhir', 'Predikat'
    ]];
    const body = siswa.map((s, i) => [
      i + 1, s.nisn || '', s.nis || '', s.nama + (s.khusus ? ' *' : ''), s.targetLabel,
      s.jmlTarget || '', s.jmlTarget ? s.hafal : '', s.rataHafalan ?? '',
      s.pen != null ? s.pen + '%' : '', s.tajwid ?? '', s.tartil ?? '',
      s.fashahah ?? '', s.adab ?? '', s.nilaiAkhir ?? '', s.predikat
    ]);
    const statStartIdx = body.length;
    const mkStat = (lbl, k) => ['', '', '', lbl, '', '', '', stat.rataHafalan[k], stat.pen[k] !== '' ? stat.pen[k] + '%' : '', stat.tajwid[k], stat.tartil[k], stat.fashahah[k], stat.adab[k], stat.nilaiAkhir[k], ''];
    body.push(mkStat('Rata-rata Kelas', 'avg'));
    body.push(mkStat('Nilai Tertinggi', 'max'));
    body.push(mkStat('Nilai Terendah', 'min'));

    const fs = 7.2, pad = 1.4;
    const { nisnColW, nisColW } = nisWidths(fs, pad);

    doc.autoTable({
      startY: 30,
      margin: { left: 10, right: 10, bottom: 14 },
      head,
      body,
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: fs, cellPadding: pad, valign: 'middle', halign: 'center', lineColor: pink.border, lineWidth: 0.2, textColor: [40, 32, 38] },
      headStyles: { fillColor: pink.primary, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: pink.softBg },
      columnStyles: {
        0: { cellWidth: 7.5 },
        1: { cellWidth: nisnColW, halign: 'center' },
        2: { cellWidth: nisColW, halign: 'center' },
        3: { cellWidth: 48, halign: 'left' },
        4: { cellWidth: 46, halign: 'left' },
        5: { cellWidth: 10 },
        6: { cellWidth: 10 },
        7: { cellWidth: 15 },
        8: { cellWidth: 14 },
        9: { cellWidth: 13 },
        10: { cellWidth: 13 },
        11: { cellWidth: 15 },
        12: { cellWidth: 12 },
        13: { cellWidth: 14 },
        14: { cellWidth: 22 }
      },
      didParseCell: function (data) {
        if (data.section !== 'body') return;
        const r = data.row.index, c = data.column.index;
        if (r >= statStartIdx) {
          data.cell.styles.fillColor = r === statStartIdx ? pink.statBg : pink.statBg2;
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = pink.dark;
          if (c === 3) data.cell.styles.halign = 'right';
          return;
        }
        if (c === 7 || c === 13) data.cell.styles.fontStyle = 'bold';
        if (c === 13 && siswa[r]?.nilaiAkhir != null && siswa[r].nilaiAkhir < 60) {
          data.cell.styles.textColor = [217, 48, 37];
        }
      }
    });
  } else {
    // Detail per Surah dibagi per 19 surah agar terbaca jelas di kertas F4 Landscape
    const CHUNK = 19;
    const chunks = [];
    for (let i = 0; i < posList.length; i += CHUNK) chunks.push(posList.slice(i, i + CHUNK));
    const fs = 6.2, pad = 1.1;
    const { nisnColW, nisColW } = nisWidths(fs, pad);

    chunks.forEach((part, idx) => {
      if (idx > 0) doc.addPage();
      const sNums = part.map(p => URUTAN[p - 1]);
      const title = `LEGGER DETAIL HAFALAN TAHFIDZ (BAGIAN ${idx + 1} DARI ${chunks.length})`;
      drawPdfHeader(doc, pageW, pink, title, schoolUp, sub, sem, cfg.tahun_ajaran);

      const head = [['No', 'NISN', 'NIS', 'Nama Siswa', ...sNums.map(surahLatin)]];
      const body = siswa.map((s, i) => [
        i + 1, s.nisn || '', s.nis || '', s.nama, ...sNums.map(n => s.nilaiSurah[n] ?? '')
      ]);
      const statStartIdx = body.length;
      body.push(['', '', '', 'Rata-rata Kelas', ...sNums.map(n => stat.surah[n].avg)]);
      body.push(['', '', '', 'Nilai Tertinggi', ...sNums.map(n => stat.surah[n].max)]);
      body.push(['', '', '', 'Nilai Terendah', ...sNums.map(n => stat.surah[n].min)]);

      doc.autoTable({
        startY: 30,
        margin: { left: 10, right: 10, bottom: 14 },
        head,
        body,
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: fs, cellPadding: pad, valign: 'middle', halign: 'center', lineColor: pink.border, lineWidth: 0.2, textColor: [40, 32, 38] },
        headStyles: { fillColor: pink.primary, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
        alternateRowStyles: { fillColor: pink.softBg },
        columnStyles: {
          0: { cellWidth: 7 },
          1: { cellWidth: nisnColW, halign: 'center' },
          2: { cellWidth: nisColW, halign: 'center' },
          3: { cellWidth: 38, halign: 'left' }
        },
        didParseCell: function (data) {
          if (data.section !== 'body') return;
          const r = data.row.index, c = data.column.index;
          if (r >= statStartIdx) {
            data.cell.styles.fillColor = r === statStartIdx ? pink.statBg : pink.statBg2;
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = pink.dark;
            if (c === 3) data.cell.styles.halign = 'right';
            return;
          }
          if (c >= 4) {
            const val = siswa[r]?.nilaiSurah?.[sNums[c - 4]];
            if (val != null && val < 60) {
              data.cell.styles.textColor = [217, 48, 37];
              data.cell.styles.fontStyle = 'bold';
            }
          }
        }
      });
    });

    // Halaman penutup berisi rekap bacaan & nilai akhir
    doc.addPage();
    drawPdfHeader(doc, pageW, pink, 'REKAP BACAAN (TAHSIN) & NILAI AKHIR TAHFIDZ', schoolUp, sub, sem, cfg.tahun_ajaran);
    const fsR = 7.5, padR = 1.4;
    const nwR = nisWidths(fsR, padR);
    const bodyR = siswa.map((s, i) => [
      i + 1, s.nisn || '', s.nis || '', s.nama + (s.khusus ? ' *' : ''), s.rataHafalan ?? '',
      s.pen != null ? s.pen + '%' : '', s.tajwid ?? '', s.tartil ?? '',
      s.fashahah ?? '', s.adab ?? '', s.nilaiAkhir ?? '', s.predikat
    ]);
    const stIdxR = bodyR.length;
    const mkR = (lbl, k) => ['', '', '', lbl, stat.rataHafalan[k], stat.pen[k] !== '' ? stat.pen[k] + '%' : '', stat.tajwid[k], stat.tartil[k], stat.fashahah[k], stat.adab[k], stat.nilaiAkhir[k], ''];
    bodyR.push(mkR('Rata-rata Kelas', 'avg'));
    bodyR.push(mkR('Nilai Tertinggi', 'max'));
    bodyR.push(mkR('Nilai Terendah', 'min'));

    doc.autoTable({
      startY: 30,
      margin: { left: 10, right: 10, bottom: 14 },
      head: [['No', 'NISN', 'NIS', 'Nama Siswa', 'Rata2 Hafalan', 'Pencapaian', 'Tajwid', 'Tartil', 'Fashahah', 'Adab', 'Nilai Akhir', 'Predikat']],
      body: bodyR,
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: fsR, cellPadding: padR, valign: 'middle', halign: 'center', lineColor: pink.border, lineWidth: 0.2, textColor: [40, 32, 38] },
      headStyles: { fillColor: pink.primary, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: pink.softBg },
      columnStyles: {
        0: { cellWidth: 8 },
        1: { cellWidth: nwR.nisnColW, halign: 'center' },
        2: { cellWidth: nwR.nisColW, halign: 'center' },
        3: { halign: 'left' }
      },
      didParseCell: function (data) {
        if (data.section !== 'body') return;
        const r = data.row.index, c = data.column.index;
        if (r >= stIdxR) {
          data.cell.styles.fillColor = r === stIdxR ? pink.statBg : pink.statBg2;
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = pink.dark;
          if (c === 3) data.cell.styles.halign = 'right';
          return;
        }
        if (c === 10) {
          data.cell.styles.fontStyle = 'bold';
          if (siswa[r]?.nilaiAkhir != null && siswa[r].nilaiAkhir < 60) {
            data.cell.styles.textColor = [217, 48, 37];
          }
        }
      }
    });
  }

  let y = doc.lastAutoTable.finalY + 5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(115, 85, 100);
  doc.text('Keterangan: * = target khusus siswa. Nilai berwarna merah menandakan kurang (< 60). Nama surah ditampilkan dalam huruf Latin agar terbaca rapi di PDF.', 10, y);

  // Blok tanda tangan Kepala Sekolah & Guru Tahfidz
  y += 9;
  if (y + 32 > pageH - 10) {
    doc.addPage();
    y = 20;
  }

  const tempat = cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(cfg['tgl_' + g]) : (cfg['tgl_' + g] || '..............');
  const leftX = pageW * 0.22;
  const rightX = pageW * 0.78;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(40, 32, 38);
  doc.text('Mengetahui,', leftX, y, { align: 'center' });
  doc.text('Kepala Sekolah', leftX, y + 5, { align: 'center' });
  doc.text(`${tempat}, ${tglText}`, rightX, y, { align: 'center' });
  doc.text('Guru Tahfidz', rightX, y + 5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...pink.dark);
  doc.text(`( ${cfg.kepsek || '..............................'} )`, leftX, y + 25, { align: 'center' });
  doc.text(`( ${guru || '..............................'} )`, rightX, y + 25, { align: 'center' });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(140, 105, 120);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageW - 10, pageH - 6, { align: 'right' });
  }

  const fname = `Legger_Tahfidz_Kelas_${slugFile(kelas)}_Sem${sem}_${slugFile(cfg.tahun_ajaran)}.pdf`;
  doc.save(fname);
  logit(`Download legger tahfidz PDF kelas ${kelas} semester ${sem} (${MODE})`);
  toast('File legger tahfidz PDF berhasil diunduh.');
}
