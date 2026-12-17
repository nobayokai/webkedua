// Download Legger Nilai Tahfidz (Guru Tahfidz) — Excel (2 sheet) & PDF + Popup A4/F4 & 1 Halaman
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

  const allProf = chk(await sb.from('profiles').select('id,nama,jabatan,kelas'));
  const semuaGuruTh = allProf.filter(p => /tahfidz/i.test(p.jabatan || ''));
  const guruKelas = semuaGuruTh.filter(p => (p.kelas || '').split(',').map(normKelasTh).includes(normKelasTh(kelas)));
  let daftarGuru = (guruKelas.length ? guruKelas : semuaGuruTh).map(p => (p.nama || '').trim()).filter(Boolean);
  const isGuruTh = !!ME.tahfidz && ME.role !== 'admin';
  if (isGuruTh && ME.nama) daftarGuru = [ME.nama.trim(), ...daftarGuru];
  daftarGuru = [...new Set(daftarGuru)];
  const defaultGuru = (isGuruTh && ME.nama) ? ME.nama.trim() : (daftarGuru[0] || ME.nama || '');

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
      <button class="btn ghost" onclick="downloadTahfidzPDF('print')">Cetak Langsung</button>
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

function drawPdfHeader(doc, pageW, pink, title, sub1, sub2, sem, tahun, mg = 10, hdrScale = 1) {
  const topY = Math.max(5, 8 * hdrScale);
  const barH = 9.5 * hdrScale;
  doc.setFillColor(...pink.primary);
  doc.roundedRect(mg, topY, pageW - mg * 2, barH, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5 * hdrScale);
  doc.setTextColor(255, 255, 255);
  doc.text(title, mg + 4, topY + barH * 0.65);
  doc.text(`SEMESTER ${sem} (${sem == 1 ? 'GANJIL' : 'GENAP'})  •  ${tahun || '-'}`, pageW - mg - 4, topY + barH * 0.65, { align: 'right' });

  const schoolY = topY + barH + 4.8 * hdrScale;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5 * hdrScale);
  doc.setTextColor(...pink.dark);
  doc.text(sub1, pageW / 2, schoolY, { align: 'center' });

  const subY = schoolY + 4.3 * hdrScale;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5 * hdrScale);
  doc.setTextColor(70, 55, 65);
  doc.text(sub2, pageW / 2, subY, { align: 'center' });
  return subY + 2.8 * hdrScale;
}

function downloadTahfidzPDF(action = 'download') {
  if (!LT || !LT.siswa.length) { toast(action === 'print' ? 'Tidak ada data untuk dicetak.' : 'Tidak ada data untuk diunduh.', 1); return; }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    toast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 1);
    return;
  }
  openPdfModal(opt => generateTahfidzPDF(opt), {
    subtitle: `Legger Tahfidz Kelas ${LT.kelas} (${MODE === 'rekap' ? 'Rekap Nilai' : 'Detail per Surah'}) • Semester ${LT.sem == 1 ? '1 (Ganjil)' : '2 (Genap)'}`,
    defaultAction: action
  });
}

function generateTahfidzPDF(opt) {
  const { jsPDF } = window.jspdf;
  const pink = getPinkTheme();
  const { kelas, sem, guru, posList, targetKelasTeks, siswa, stat, cfg } = LT;
  const semText = sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = sem == 1 ? 'ganjil' : 'genap';
  const tempat = cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(cfg['tgl_' + g]) : (cfg['tgl_' + g] || '..............');
  const schoolUp = String(cfg.sekolah_nama || 'Rapor Digital').toUpperCase();
  const sub = `Kelas: ${kelas}   |   Semester: ${semText}   |   Target Kelas: ${targetKelasTeks}   |   Guru Tahfidz: ${guru || '-'}`;

  const getNisWidths = (d, fontSize, pad) => {
    d.setFont('helvetica', 'normal');
    d.setFontSize(fontSize);
    const wNisn = Math.max(d.getTextWidth('NISN'), ...siswa.map(s => d.getTextWidth(String(s.nisn || ''))));
    const wNis = Math.max(d.getTextWidth('NIS'), ...siswa.map(s => d.getTextWidth(String(s.nis || ''))));
    return {
      nisnColW: Math.max(13, Math.ceil(wNisn + pad * 2 + 3)),
      nisColW: Math.max(12, Math.ceil(wNis + pad * 2 + 3))
    };
  };

  let doc;
  if (MODE === 'rekap') {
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

    doc = buildFitPdf(scale => {
      const d = new jsPDF({ orientation: 'landscape', unit: 'mm', format: opt.format });
      const pageW = d.internal.pageSize.getWidth();
      const pageH = d.internal.pageSize.getHeight();
      const mg = Math.max(6, 10 * Math.min(1, scale + 0.15));
      const fs = Math.max(4.5, +(7.2 * scale).toFixed(2));
      const pad = Math.max(0.45, +(1.4 * scale).toFixed(2));
      const hdrScale = Math.max(0.72, scale);
      const startY = drawPdfHeader(d, pageW, pink, 'LEGGER REKAP NILAI TAHFIDZ', schoolUp, sub, sem, cfg.tahun_ajaran, mg, hdrScale);
      const { nisnColW, nisColW } = getNisWidths(d, fs, pad);
      const wRatio = pageW / 330;

      d.autoTable({
        startY,
        margin: { left: mg, right: mg, bottom: opt.fitOnePage ? 8 : 14 },
        head,
        body,
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: fs, cellPadding: pad, valign: 'middle', halign: 'center', lineColor: pink.border, lineWidth: 0.2, textColor: [40, 32, 38] },
        headStyles: { fillColor: pink.primary, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
        alternateRowStyles: { fillColor: pink.softBg },
        columnStyles: {
          0: { cellWidth: Math.max(6, 7.5 * wRatio) },
          1: { cellWidth: nisnColW, halign: 'center' },
          2: { cellWidth: nisColW, halign: 'center' },
          3: { cellWidth: Math.max(32, 46 * wRatio), halign: 'left' },
          4: { cellWidth: Math.max(30, 44 * wRatio), halign: 'left' },
          5: { cellWidth: Math.max(8, 10 * wRatio) },
          6: { cellWidth: Math.max(8, 10 * wRatio) },
          7: { cellWidth: Math.max(12, 15 * wRatio) },
          8: { cellWidth: Math.max(11, 14 * wRatio) },
          9: { cellWidth: Math.max(10.5, 13 * wRatio) },
          10: { cellWidth: Math.max(10.5, 13 * wRatio) },
          11: { cellWidth: Math.max(12, 15 * wRatio) },
          12: { cellWidth: Math.max(10, 12 * wRatio) },
          13: { cellWidth: Math.max(11, 14 * wRatio) },
          14: { cellWidth: Math.max(17, 22 * wRatio) }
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

      let y = d.lastAutoTable.finalY + 4 * hdrScale;
      d.setFont('helvetica', 'italic');
      d.setFontSize(Math.max(6, 7.5 * hdrScale));
      d.setTextColor(115, 85, 100);
      d.text('Keterangan: * = target khusus siswa. Nilai berwarna merah menandakan kurang (< 60).', mg, y);

      const sigGap = 6.5 * hdrScale;
      const sigBlockH = 26 * hdrScale;
      y += sigGap;

      const fits = d.getNumberOfPages() === 1 && (y + sigBlockH <= pageH - 8);
      if (!opt.fitOnePage && y + sigBlockH > pageH - 10) {
        d.addPage();
        y = 20;
      }

      const leftX = pageW * 0.22;
      const rightX = pageW * 0.78;
      d.setFont('helvetica', 'normal');
      d.setFontSize(Math.max(7, 9 * hdrScale));
      d.setTextColor(40, 32, 38);
      d.text('Mengetahui,', leftX, y, { align: 'center' });
      d.text('Kepala Sekolah', leftX, y + 4.5 * hdrScale, { align: 'center' });
      d.text(`${tempat}, ${tglText}`, rightX, y, { align: 'center' });
      d.text('Guru Tahfidz', rightX, y + 4.5 * hdrScale, { align: 'center' });

      d.setFont('helvetica', 'bold');
      d.setTextColor(...pink.dark);
      d.text(`( ${cfg.kepsek || '..............................'} )`, leftX, y + 22 * hdrScale, { align: 'center' });
      d.text(`( ${guru || '..............................'} )`, rightX, y + 22 * hdrScale, { align: 'center' });

      const totalPages = d.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        d.setPage(p);
        d.setFont('helvetica', 'normal');
        d.setFontSize(7.2);
        d.setTextColor(140, 105, 120);
        d.text(`Halaman ${p} dari ${totalPages}`, pageW - mg, pageH - 5, { align: 'right' });
      }
      return { doc: d, fits };
    }, opt.fitOnePage);
  } else {
    // Mode Detail per Surah: bagi kolom per 19 surah (A4: 16 surah) agar tetap terbaca rapi
    const CHUNK = opt.paper === 'a4' ? 16 : 19;
    const chunks = [];
    for (let i = 0; i < posList.length; i += CHUNK) chunks.push(posList.slice(i, i + CHUNK));
    const expectedPages = chunks.length + 1;

    doc = buildFitPdf(scale => {
      const d = new jsPDF({ orientation: 'landscape', unit: 'mm', format: opt.format });
      const pageW = d.internal.pageSize.getWidth();
      const pageH = d.internal.pageSize.getHeight();
      const mg = Math.max(6, 10 * Math.min(1, scale + 0.15));
      const fs = Math.max(4.5, +(6.2 * scale).toFixed(2));
      const pad = Math.max(0.45, +(1.1 * scale).toFixed(2));
      const hdrScale = Math.max(0.72, scale);
      const { nisnColW, nisColW } = getNisWidths(d, fs, pad);
      const wRatio = pageW / 330;

      chunks.forEach((part, idx) => {
        if (idx > 0) d.addPage();
        const sNums = part.map(p => URUTAN[p - 1]);
        const title = `LEGGER DETAIL HAFALAN TAHFIDZ (BAGIAN ${idx + 1} DARI ${chunks.length})`;
        const startY = drawPdfHeader(d, pageW, pink, title, schoolUp, sub, sem, cfg.tahun_ajaran, mg, hdrScale);

        const head = [['No', 'NISN', 'NIS', 'Nama Siswa', ...sNums.map(surahLatin)]];
        const body = siswa.map((s, i) => [
          i + 1, s.nisn || '', s.nis || '', s.nama, ...sNums.map(n => s.nilaiSurah[n] ?? '')
        ]);
        const statStartIdx = body.length;
        body.push(['', '', '', 'Rata-rata Kelas', ...sNums.map(n => stat.surah[n].avg)]);
        body.push(['', '', '', 'Nilai Tertinggi', ...sNums.map(n => stat.surah[n].max)]);
        body.push(['', '', '', 'Nilai Terendah', ...sNums.map(n => stat.surah[n].min)]);

        d.autoTable({
          startY,
          margin: { left: mg, right: mg, bottom: opt.fitOnePage ? 8 : 14 },
          head,
          body,
          theme: 'grid',
          styles: { font: 'helvetica', fontSize: fs, cellPadding: pad, valign: 'middle', halign: 'center', lineColor: pink.border, lineWidth: 0.2, textColor: [40, 32, 38] },
          headStyles: { fillColor: pink.primary, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
          alternateRowStyles: { fillColor: pink.softBg },
          columnStyles: {
            0: { cellWidth: Math.max(5.5, 7 * wRatio) },
            1: { cellWidth: nisnColW, halign: 'center' },
            2: { cellWidth: nisColW, halign: 'center' },
            3: { cellWidth: Math.max(28, 38 * wRatio), halign: 'left' }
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

      // Halaman penutup rekap bacaan & nilai akhir
      d.addPage();
      const startYR = drawPdfHeader(d, pageW, pink, 'REKAP BACAAN (TAHSIN) & NILAI AKHIR TAHFIDZ', schoolUp, sub, sem, cfg.tahun_ajaran, mg, hdrScale);
      const fsR = Math.max(4.8, +(7.5 * scale).toFixed(2));
      const padR = Math.max(0.5, +(1.4 * scale).toFixed(2));
      const nwR = getNisWidths(d, fsR, padR);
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

      d.autoTable({
        startY: startYR,
        margin: { left: mg, right: mg, bottom: opt.fitOnePage ? 8 : 14 },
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

      let y = d.lastAutoTable.finalY + 4 * hdrScale;
      d.setFont('helvetica', 'italic');
      d.setFontSize(Math.max(6, 7.5 * hdrScale));
      d.setTextColor(115, 85, 100);
      d.text('Keterangan: * = target khusus siswa. Nilai berwarna merah menandakan kurang (< 60). Nama surah ditampilkan dalam huruf Latin.', mg, y);

      const sigGap = 6.5 * hdrScale;
      const sigBlockH = 26 * hdrScale;
      y += sigGap;

      const fits = d.getNumberOfPages() === expectedPages && (y + sigBlockH <= pageH - 8);
      if (!opt.fitOnePage && y + sigBlockH > pageH - 10) {
        d.addPage();
        y = 20;
      }

      const leftX = pageW * 0.22;
      const rightX = pageW * 0.78;
      d.setFont('helvetica', 'normal');
      d.setFontSize(Math.max(7, 9 * hdrScale));
      d.setTextColor(40, 32, 38);
      d.text('Mengetahui,', leftX, y, { align: 'center' });
      d.text('Kepala Sekolah', leftX, y + 4.5 * hdrScale, { align: 'center' });
      d.text(`${tempat}, ${tglText}`, rightX, y, { align: 'center' });
      d.text('Guru Tahfidz', rightX, y + 4.5 * hdrScale, { align: 'center' });

      d.setFont('helvetica', 'bold');
      d.setTextColor(...pink.dark);
      d.text(`( ${cfg.kepsek || '..............................'} )`, leftX, y + 22 * hdrScale, { align: 'center' });
      d.text(`( ${guru || '..............................'} )`, rightX, y + 22 * hdrScale, { align: 'center' });

      const totalPages = d.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        d.setPage(p);
        d.setFont('helvetica', 'normal');
        d.setFontSize(7.2);
        d.setTextColor(140, 105, 120);
        d.text(`Halaman ${p} dari ${totalPages}`, pageW - mg, pageH - 5, { align: 'right' });
      }
      return { doc: d, fits };
    }, opt.fitOnePage);
  }

  const fname = `Legger_Tahfidz_Kelas_${slugFile(kelas)}_Sem${sem}_${slugFile(cfg.tahun_ajaran)}.pdf`;
  outputLeggerPdf(
    doc,
    fname,
    opt,
    `${opt.action === 'print' ? 'Cetak' : 'Download'} legger tahfidz PDF kelas ${kelas} semester ${sem} (${MODE}, ${opt.paper.toUpperCase()}, ${opt.fitOnePage ? '1 hal' : 'normal'})`,
    'File legger tahfidz PDF berhasil diunduh.'
  );
}
