// Download Legger Nilai Rapor Sekolah (Wali Kelas) + Tab Legger Bidang Studi (jika Wali Kelas juga mengajar mapel)
// Dilengkapi Popup Pengaturan PDF (A4 / F4 & Dipaskan 1 Halaman / Normal)
let ACTIVE_TAB = 'wali'; // 'wali' | 'mapel'
let LGR = null, KL = '', SM = 1, SORT_BY = 'nama';
let MY_MAPEL = [], SEL_MAPEL_ID = '', SHOW_DESC = true, LM = null;

const slugFile = s => String(s || '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

(async () => {
  if (!await init()) return;
  try {
    SM = +CFG.semester || 1;
    const qMapel = ME.role == 'guru'
      ? sb.from('mapel').select('id,nama,kelas,kkm,guru_id').eq('guru_id', ME.id)
      : sb.from('mapel').select('id,nama,kelas,kkm,guru_id');

    const [myMapelRes, siswaKls] = await Promise.all([
      qMapel.order('kelas').order('urutan').order('id'),
      ME.role == 'admin' ? all(() => sb.from('siswa').select('kelas')) : Promise.resolve([])
    ]);

    MY_MAPEL = chk(myMapelRes);
    if (MY_MAPEL.length) SEL_MAPEL_ID = String(MY_MAPEL[0].id);

    if (ME.role == 'admin') {
      const L = [...new Set(siswaKls.map(x => x.kelas))].sort();
      KL = L[0] || '';
      window.KLS = L;
    } else {
      KL = ME.wali || '';
    }

    if (!KL && !MY_MAPEL.length) {
      $('#content').innerHTML = '<div class="card muted">Kelas wali maupun mata pelajaran bidang studi belum diatur pada profil Anda. Hubungi admin.</div>';
      return;
    }

    ACTIVE_TAB = KL ? 'wali' : 'mapel';
    showCurrentTab();
  } catch (e) { fail(e); }
})();

function renderTabBar() {
  if (!KL || !MY_MAPEL.length) return '';
  const waliLabel = ME.role == 'admin' ? 'Legger Wali Kelas' : `Legger Wali Kelas (Kelas ${esc(KL)})`;
  return `
  <div class="card" style="padding:10px 14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <button class="btn ${ACTIVE_TAB === 'wali' ? '' : 'ghost'}" onclick="switchTab('wali')">${waliLabel}</button>
    <button class="btn ${ACTIVE_TAB === 'mapel' ? '' : 'ghost'}" onclick="switchTab('mapel')">Legger Bidang Studi (${MY_MAPEL.length} Mapel)</button>
    <span class="muted" style="font-size:12px;margin-left:auto">Pilih tab untuk melihat legger kelas wali atau nilai bidang studi yang diampu.</span>
  </div>`;
}

function switchTab(tab) {
  if (ACTIVE_TAB === tab) return;
  ACTIVE_TAB = tab;
  showCurrentTab();
}

function showCurrentTab() {
  if (ACTIVE_TAB === 'mapel') return showMapelTab();
  return showWaliTab();
}

// ======================== TAB 1: LEGGER WALI KELAS ========================
async function loadLegger(kelas, sem) {
  const ta = CFG.tahun_ajaran;
  const M = chk(await sb.from('mapel').select('id,nama,kkm').eq('kelas', kelas).order('urutan').order('id'));
  const S = chk(await sb.from('siswa').select('id,nama,nisn,nis').eq('kelas', kelas).order('nama'));
  const ids = M.map(m => m.id), sids = S.map(s => s.id), N = {}, A = {};
  if (ids.length) {
    (await all(() => sb.from('nilai').select('siswa_id,mapel_id,nilai').eq('tahun', ta).eq('semester', sem).in('mapel_id', ids)))
      .forEach(n => { (N[n.siswa_id] ??= {})[n.mapel_id] = n.nilai; });
  }
  if (sids.length) {
    (await all(() => sb.from('absen').select('siswa_id,sakit,izin,alpa').eq('tahun', ta).eq('semester', sem).in('siswa_id', sids)))
      .forEach(a => { A[a.siswa_id] = a; });
  }
  const W = chk(await sb.from('profiles').select('nama,kelas,jabatan'))
    .find(p => /wali/i.test(p.jabatan || '') && (p.kelas || '').split(',')[0].trim() == kelas);

  const siswa = S.map(s => {
    let jumlah = 0, cnt = 0;
    const nilai = {};
    M.forEach(m => {
      const v = N[s.id]?.[m.id] ?? null;
      nilai[m.id] = v;
      if (v != null) { jumlah += Number(v); cnt++; }
    });
    const a = A[s.id] || {};
    const sakit = Number(a.sakit || 0), izin = Number(a.izin || 0), alpa = Number(a.alpa || 0);
    return {
      ...s,
      nilai,
      jumlah,
      ada: cnt > 0,
      rata: cnt ? +(jumlah / cnt).toFixed(2) : null,
      rank: null,
      sakit,
      izin,
      alpa
    };
  });

  // Hitung ranking berdasarkan Jumlah Nilai tertinggi (standar kompetisi: 1, 2, 2, 4)
  let r = 0, prev = null;
  [...siswa].sort((a, b) => (b.ada ? b.jumlah : -1) - (a.ada ? a.jumlah : -1)).forEach((s, i) => {
    if (!s.ada || s.jumlah <= 0) { s.rank = null; return; }
    if (s.jumlah !== prev) r = i + 1;
    prev = s.jumlah;
    s.rank = r;
  });

  // Statistik per mapel (Rata-rata kelas, Tertinggi, Terendah)
  const stat = { rata: {}, max: {}, min: {} };
  M.forEach(m => {
    const vs = siswa.map(s => s.nilai[m.id]).filter(v => v != null).map(Number);
    stat.rata[m.id] = vs.length ? +(vs.reduce((a, b) => a + b, 0) / vs.length).toFixed(2) : '';
    stat.max[m.id] = vs.length ? Math.max(...vs) : '';
    stat.min[m.id] = vs.length ? Math.min(...vs) : '';
  });

  const jmlList = siswa.filter(s => s.ada).map(s => s.jumlah);
  const rataList = siswa.filter(s => s.rata != null).map(s => s.rata);
  stat.rataJumlah = jmlList.length ? +(jmlList.reduce((a, b) => a + b, 0) / jmlList.length).toFixed(2) : '';
  stat.maxJumlah = jmlList.length ? Math.max(...jmlList) : '';
  stat.minJumlah = jmlList.length ? Math.min(...jmlList) : '';
  stat.rataAll = rataList.length ? +(rataList.reduce((a, b) => a + b, 0) / rataList.length).toFixed(2) : '';
  stat.maxRata = rataList.length ? Math.max(...rataList) : '';
  stat.minRata = rataList.length ? Math.min(...rataList) : '';

  return { cfg: CFG, kelas, sem, wali: W?.nama || ME.nama || '', mapel: M, siswa, stat };
}

function getSortedSiswa() {
  const list = [...LGR.siswa];
  if (SORT_BY === 'rank') {
    list.sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999) || a.nama.localeCompare(b.nama, 'id'));
  } else {
    list.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }
  return list;
}

async function showWaliTab() {
  $('#content').innerHTML = renderTabBar() + '<div class="card"><p class="muted">Memuat data legger kelas…</p></div>';
  try { LGR = await loadLegger(KL, SM); } catch (e) { return fail(e); }
  renderWali();
}

function renderWali() {
  const list = getSortedSiswa();
  const M = LGR.mapel;
  const semLabel = LGR.sem == 1 ? '1 (Ganjil)' : '2 (Genap)';

  const thMapel = M.map(m => `<th style="text-align:center;min-width:70px" title="${esc(m.nama)}">${esc(m.nama)}<br><small class="muted">KKM ${m.kkm}</small></th>`).join('');
  const bodyRows = list.map((s, i) => `<tr>
    <td style="text-align:center">${i + 1}</td>
    <td style="white-space:nowrap">${esc(s.nisn || '')}</td>
    <td style="white-space:nowrap">${esc(s.nis || '')}</td>
    <td style="white-space:nowrap"><b>${esc(s.nama)}</b></td>
    ${M.map(m => {
      const v = s.nilai[m.id];
      const below = v != null && m.kkm != null && Number(v) < Number(m.kkm);
      return `<td style="text-align:center;${below ? 'color:#d93025;font-weight:600' : ''}">${v ?? ''}</td>`;
    }).join('')}
    <td style="text-align:center"><b>${s.ada ? s.jumlah : ''}</b></td>
    <td style="text-align:center">${s.rata ?? ''}</td>
    <td style="text-align:center"><b>${s.rank ?? ''}</b></td>
    <td style="text-align:center">${s.sakit}</td>
    <td style="text-align:center">${s.izin}</td>
    <td style="text-align:center">${s.alpa}</td>
  </tr>`).join('');

  const footRows = M.length ? `
    <tr style="background:rgba(219,39,119,.09);font-weight:600">
      <td colspan="4" style="text-align:right">Rata-rata Kelas</td>
      ${M.map(m => `<td style="text-align:center">${LGR.stat.rata[m.id]}</td>`).join('')}
      <td style="text-align:center">${LGR.stat.rataJumlah}</td>
      <td style="text-align:center">${LGR.stat.rataAll}</td>
      <td colspan="4"></td>
    </tr>
    <tr style="background:rgba(219,39,119,.04)">
      <td colspan="4" style="text-align:right">Nilai Tertinggi</td>
      ${M.map(m => `<td style="text-align:center">${LGR.stat.max[m.id]}</td>`).join('')}
      <td style="text-align:center">${LGR.stat.maxJumlah}</td>
      <td style="text-align:center">${LGR.stat.maxRata}</td>
      <td colspan="4"></td>
    </tr>
    <tr style="background:rgba(219,39,119,.04)">
      <td colspan="4" style="text-align:right">Nilai Terendah</td>
      ${M.map(m => `<td style="text-align:center">${LGR.stat.min[m.id]}</td>`).join('')}
      <td style="text-align:center">${LGR.stat.minJumlah}</td>
      <td style="text-align:center">${LGR.stat.minRata}</td>
      <td colspan="4"></td>
    </tr>` : '';

  $('#content').innerHTML = renderTabBar() + `
  <div class="card">
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px">
      ${ME.role == 'admin' ? `<select style="max-width:160px" onchange="KL=this.value;showWaliTab()">${KLS.map(k => `<option value="${esc(k)}" ${k == KL ? 'selected' : ''}>Kelas ${esc(k)}</option>`).join('')}</select>` : `<span class="pill">Kelas ${esc(KL)}</span>`}
      <select style="max-width:190px" onchange="SM=+this.value;showWaliTab()">
        <option value="1" ${SM == 1 ? 'selected' : ''}>Semester 1 (Ganjil)</option>
        <option value="2" ${SM == 2 ? 'selected' : ''}>Semester 2 (Genap)</option>
      </select>
      <select style="max-width:210px" onchange="SORT_BY=this.value;renderWali()">
        <option value="nama" ${SORT_BY == 'nama' ? 'selected' : ''}>Urutkan: Nama Siswa (A-Z)</option>
        <option value="rank" ${SORT_BY == 'rank' ? 'selected' : ''}>Urutkan: Ranking (1 - terakhir)</option>
      </select>
      <button class="btn" onclick="downloadLegger()">Download Excel (.xlsx)</button>
      <button class="btn alt" onclick="downloadLeggerPDF()">Download PDF (.pdf)</button>
    </div>
    <p class="muted" style="margin:0">Legger Kelas ${esc(KL)} • Semester ${semLabel} • TA ${esc(CFG.tahun_ajaran)} • ${list.length} siswa • ${M.length} mata pelajaran. Berisi seluruh nilai rapor sekolah, jumlah, rata-rata, ranking, dan rekap ketidakhadiran.</p>
  </div>
  <div class="card" style="overflow-x:auto">
    ${list.length ? `<table class="tb" style="font-size:13px">
      <thead>
        <tr>
          <th style="text-align:center">No</th>
          <th>NISN</th>
          <th>NIS</th>
          <th>Nama Siswa</th>
          ${thMapel}
          <th style="text-align:center">Jumlah</th>
          <th style="text-align:center">Rata-rata</th>
          <th style="text-align:center">Ranking</th>
          <th style="text-align:center">Sakit</th>
          <th style="text-align:center">Izin</th>
          <th style="text-align:center">Alpa</th>
        </tr>
      </thead>
      <tbody>${bodyRows}${footRows}</tbody>
    </table>` : '<p class="muted">Belum ada data siswa pada kelas ini.</p>'}
  </div>`;
}

function downloadLegger() {
  if (!LGR || !LGR.siswa.length) { toast('Tidak ada data untuk diunduh.', 1); return; }
  const list = getSortedSiswa();
  const M = LGR.mapel;
  const semText = LGR.sem == 1 ? '1 (Ganjil)' : '2 (Genap)';

  const header = [
    'No', 'NISN', 'NIS', 'Nama Siswa',
    ...M.map(m => m.nama),
    'Jumlah Nilai', 'Rata-rata', 'Ranking',
    'Sakit', 'Izin', 'Alpa'
  ];

  const aoa = [
    ['LEGGER NILAI RAPOR SEKOLAH'],
    [`Sekolah: ${LGR.cfg.sekolah_nama || '-'} | Kelas: ${LGR.kelas} | Semester: ${semText} | Tahun Pelajaran: ${LGR.cfg.tahun_ajaran || '-'}`],
    [`Wali Kelas: ${LGR.wali || '-'}`],
    [],
    header
  ];

  list.forEach((s, i) => {
    aoa.push([
      i + 1,
      s.nisn || '',
      s.nis || '',
      s.nama,
      ...M.map(m => s.nilai[m.id] != null ? Number(s.nilai[m.id]) : ''),
      s.ada ? s.jumlah : '',
      s.rata != null ? s.rata : '',
      s.rank != null ? s.rank : '',
      s.sakit,
      s.izin,
      s.alpa
    ]);
  });

  if (M.length) {
    aoa.push([]);
    aoa.push(['', '', '', 'KKM', ...M.map(m => m.kkm != null ? Number(m.kkm) : ''), '', '', '', '', '', '']);
    aoa.push(['', '', '', 'Rata-rata Kelas', ...M.map(m => LGR.stat.rata[m.id]), LGR.stat.rataJumlah, LGR.stat.rataAll, '', '', '', '']);
    aoa.push(['', '', '', 'Nilai Tertinggi', ...M.map(m => LGR.stat.max[m.id]), LGR.stat.maxJumlah, LGR.stat.maxRata, '', '', '', '']);
    aoa.push(['', '', '', 'Nilai Terendah', ...M.map(m => LGR.stat.min[m.id]), LGR.stat.minJumlah, LGR.stat.minRata, '', '', '', '']);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 13 },
    { wch: 28 },
    ...M.map(m => ({ wch: Math.max(10, Math.min(22, m.nama.length + 2)) })),
    { wch: 12 },
    { wch: 10 },
    { wch: 9 },
    { wch: 7 },
    { wch: 7 },
    { wch: 7 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Legger ${LGR.kelas}`.slice(0, 31));
  const taClean = String(LGR.cfg.tahun_ajaran || '').replace(/[\/\s]+/g, '-');
  const fname = `Legger_Kelas_${LGR.kelas}_Sem${LGR.sem}_${taClean}.xlsx`;
  XLSX.writeFile(wb, fname);
  logit(`Download legger Excel kelas ${LGR.kelas} semester ${LGR.sem}`);
  toast('File legger Excel berhasil diunduh.');
}

function downloadLeggerPDF() {
  if (!LGR || !LGR.siswa.length) { toast('Tidak ada data untuk diunduh.', 1); return; }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    toast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 1);
    return;
  }
  openPdfModal(opt => generateLeggerPDF(opt), {
    subtitle: `Legger Wali Kelas ${LGR.kelas} • Semester ${LGR.sem == 1 ? '1 (Ganjil)' : '2 (Genap)'}`
  });
}

function generateLeggerPDF(opt) {
  const { jsPDF } = window.jspdf;
  const pink = getPinkTheme();
  const list = getSortedSiswa();
  const M = LGR.mapel;
  const semText = LGR.sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = LGR.sem == 1 ? 'ganjil' : 'genap';
  const tempat = LGR.cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(LGR.cfg['tgl_' + g]) : (LGR.cfg['tgl_' + g] || '..............');

  const head = [[
    'No', 'NISN', 'NIS', 'Nama Siswa',
    ...M.map(m => m.nama),
    'Jml', 'Rata2', 'Rank',
    'S', 'I', 'A'
  ]];
  const body = list.map((s, i) => [
    i + 1,
    s.nisn || '',
    s.nis || '',
    s.nama,
    ...M.map(m => s.nilai[m.id] != null ? String(s.nilai[m.id]) : ''),
    s.ada ? String(s.jumlah) : '',
    s.rata != null ? String(s.rata) : '',
    s.rank != null ? String(s.rank) : '',
    String(s.sakit),
    String(s.izin),
    String(s.alpa)
  ]);
  const statStartIdx = body.length;
  if (M.length) {
    body.push(['', '', '', 'KKM', ...M.map(m => m.kkm != null ? String(m.kkm) : ''), '', '', '', '', '', '']);
    body.push(['', '', '', 'Rata-rata Kelas', ...M.map(m => String(LGR.stat.rata[m.id] ?? '')), String(LGR.stat.rataJumlah ?? ''), String(LGR.stat.rataAll ?? ''), '', '', '', '']);
    body.push(['', '', '', 'Nilai Tertinggi', ...M.map(m => String(LGR.stat.max[m.id] ?? '')), String(LGR.stat.maxJumlah ?? ''), String(LGR.stat.maxRata ?? ''), '', '', '', '']);
    body.push(['', '', '', 'Nilai Terendah', ...M.map(m => String(LGR.stat.min[m.id] ?? '')), String(LGR.stat.minJumlah ?? ''), String(LGR.stat.minRata ?? ''), '', '', '', '']);
  }

  const baseFs = M.length > 12 ? 6.2 : M.length > 8 ? 7 : 8;
  const basePad = M.length > 12 ? 1.2 : 1.5;

  const doc = buildFitPdf(scale => {
    const d = new jsPDF({ orientation: 'landscape', unit: 'mm', format: opt.format });
    const pageW = d.internal.pageSize.getWidth();
    const pageH = d.internal.pageSize.getHeight();
    const mg = Math.max(6, 10 * Math.min(1, scale + 0.15));
    const fs = Math.max(4.5, +(baseFs * scale).toFixed(2));
    const pad = Math.max(0.45, +(basePad * scale).toFixed(2));
    const hdrScale = Math.max(0.72, scale);

    // Banner Kop Pink
    const topY = Math.max(5, 8 * hdrScale);
    const barH = 9.5 * hdrScale;
    d.setFillColor(...pink.primary);
    d.roundedRect(mg, topY, pageW - mg * 2, barH, 2, 2, 'F');
    d.setFont('helvetica', 'bold');
    d.setFontSize(10.5 * hdrScale);
    d.setTextColor(255, 255, 255);
    d.text('LEGGER NILAI RAPOR SEKOLAH', mg + 4, topY + barH * 0.65);
    d.text(`SEMESTER ${LGR.sem} (${LGR.sem == 1 ? 'GANJIL' : 'GENAP'})  •  ${LGR.cfg.tahun_ajaran || '-'}`, pageW - mg - 4, topY + barH * 0.65, { align: 'right' });

    const schoolY = topY + barH + 4.8 * hdrScale;
    d.setFont('helvetica', 'bold');
    d.setFontSize(10.5 * hdrScale);
    d.setTextColor(...pink.dark);
    d.text(String(LGR.cfg.sekolah_nama || 'Rapor Digital').toUpperCase(), pageW / 2, schoolY, { align: 'center' });

    const subY = schoolY + 4.3 * hdrScale;
    d.setFont('helvetica', 'normal');
    d.setFontSize(8.5 * hdrScale);
    d.setTextColor(70, 55, 65);
    d.text(`Kelas: ${LGR.kelas}   |   Semester: ${semText}   |   Tahun Pelajaran: ${LGR.cfg.tahun_ajaran || '-'}   |   Wali Kelas: ${LGR.wali || '-'}`, pageW / 2, subY, { align: 'center' });

    d.setFont('helvetica', 'normal');
    d.setFontSize(fs);
    const maxNisnW = Math.max(d.getTextWidth('NISN'), ...list.map(s => d.getTextWidth(String(s.nisn || ''))));
    const maxNisW = Math.max(d.getTextWidth('NIS'), ...list.map(s => d.getTextWidth(String(s.nis || ''))));
    const nisnColW = Math.max(12, Math.ceil(maxNisnW + pad * 2 + 2.5));
    const nisColW = Math.max(11, Math.ceil(maxNisW + pad * 2 + 2.5));

    const wRatio = pageW / 330;
    const colIdxJml = 4 + M.length;
    const colIdxRata = 4 + M.length + 1;
    const colIdxRank = 4 + M.length + 2;
    const colIdxS = 4 + M.length + 3;
    const colIdxI = 4 + M.length + 4;
    const colIdxA = 4 + M.length + 5;

    const columnStyles = {
      0: { cellWidth: Math.max(5.5, 7.5 * wRatio) },
      1: { cellWidth: nisnColW, halign: 'center' },
      2: { cellWidth: nisColW, halign: 'center' },
      3: { cellWidth: Math.max(26, (M.length > 12 ? 36 : 42) * wRatio), halign: 'left' },
      [colIdxJml]: { cellWidth: Math.max(8, 10 * wRatio) },
      [colIdxRata]: { cellWidth: Math.max(8.5, 11 * wRatio) },
      [colIdxRank]: { cellWidth: Math.max(7, 9 * wRatio) },
      [colIdxS]: { cellWidth: Math.max(5.5, 7.5 * wRatio) },
      [colIdxI]: { cellWidth: Math.max(5.5, 7.5 * wRatio) },
      [colIdxA]: { cellWidth: Math.max(5.5, 7.5 * wRatio) }
    };

    d.autoTable({
      startY: subY + 2.8 * hdrScale,
      margin: { left: mg, right: mg, bottom: opt.fitOnePage ? 8 : 14 },
      head,
      body,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: fs,
        cellPadding: pad,
        valign: 'middle',
        halign: 'center',
        lineColor: pink.border,
        lineWidth: 0.2,
        textColor: [40, 32, 38]
      },
      headStyles: {
        fillColor: pink.primary,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      alternateRowStyles: { fillColor: pink.softBg },
      columnStyles,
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
        if (c >= 4 && c < 4 + M.length) {
          const m = M[c - 4];
          const val = list[r]?.nilai?.[m.id];
          if (val != null && m.kkm != null && Number(val) < Number(m.kkm)) {
            data.cell.styles.textColor = [217, 48, 37];
            data.cell.styles.fontStyle = 'bold';
          }
        }
        if (c === colIdxJml || c === colIdxRank) {
          data.cell.styles.fontStyle = 'bold';
          if (c === colIdxRank) data.cell.styles.textColor = pink.dark;
        }
      }
    });

    let y = d.lastAutoTable.finalY + 4 * hdrScale;
    d.setFont('helvetica', 'italic');
    d.setFontSize(Math.max(6, 7.5 * hdrScale));
    d.setTextColor(115, 85, 100);
    d.text('Keterangan: S = Sakit, I = Izin, A = Tanpa Keterangan (Alpa). Nilai berwarna merah menandakan di bawah KKM.', mg, y);

    const sigGap = 6.5 * hdrScale;
    const sigBlockH = 26 * hdrScale;
    y += sigGap;

    const fits = d.getNumberOfPages() === 1 && (y + sigBlockH <= pageH - 8);
    if (!opt.fitOnePage && y + sigBlockH > pageH - 10) {
      d.addPage();
      y = 20;
    }

    const leftX = pageW * 0.2;
    const rightX = pageW * 0.8;
    d.setFont('helvetica', 'normal');
    d.setFontSize(Math.max(7, 9 * hdrScale));
    d.setTextColor(40, 32, 38);
    d.text('Mengetahui,', leftX, y, { align: 'center' });
    d.text('Kepala Sekolah', leftX, y + 4.5 * hdrScale, { align: 'center' });
    d.text(`${tempat}, ${tglText}`, rightX, y, { align: 'center' });
    d.text('Wali Kelas', rightX, y + 4.5 * hdrScale, { align: 'center' });

    d.setFont('helvetica', 'bold');
    d.setTextColor(...pink.dark);
    d.text(`( ${LGR.cfg.kepsek || '..............................'} )`, leftX, y + 22 * hdrScale, { align: 'center' });
    d.text(`( ${LGR.wali || '..............................'} )`, rightX, y + 22 * hdrScale, { align: 'center' });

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

  const taClean = String(LGR.cfg.tahun_ajaran || '').replace(/[\/\s]+/g, '-');
  const fname = `Legger_Kelas_${LGR.kelas}_Sem${LGR.sem}_${taClean}.pdf`;
  doc.save(fname);
  logit(`Download legger PDF kelas ${LGR.kelas} semester ${LGR.sem} (${opt.paper.toUpperCase()}, ${opt.fitOnePage ? '1 hal' : 'normal'})`);
  toast('File legger PDF berhasil diunduh.');
}

// ======================== TAB 2: LEGGER BIDANG STUDI ========================
async function loadLeggerMapelTab(mapelId, sem) {
  const m = MY_MAPEL.find(x => String(x.id) === String(mapelId));
  const ta = CFG.tahun_ajaran;
  const [rTp, rSs, nl] = await Promise.all([
    sb.from('tp').select('id,teks').eq('mapel_id', m.id).eq('semester', sem).order('id'),
    sb.from('siswa').select('id,nama,nisn,nis').eq('kelas', m.kelas).order('nama'),
    all(() => sb.from('nilai').select('siswa_id,nilai,tp_capai,tp_perlu').eq('mapel_id', m.id).eq('tahun', ta).eq('semester', sem))
  ]);
  const tps = chk(rTp);
  const ss = chk(rSs);

  const TP = {};
  tps.forEach(t => { TP[t.id] = t.teks; });
  const N = {};
  nl.forEach(n => { N[n.siswa_id] = n; });

  let guruNama = ME.nama || '';
  if (ME.role == 'admin' && m.guru_id) {
    const gp = chk(await sb.from('profiles').select('nama').eq('id', m.guru_id).maybeSingle());
    if (gp?.nama) guruNama = gp.nama;
  }

  const siswa = ss.map(s => {
    const n = N[s.id] || {};
    const v = n.nilai != null ? Number(n.nilai) : null;
    const jn = a => (a || []).map(i => TP[i]).filter(Boolean);
    const cp = jn(n.tp_capai), pr = jn(n.tp_perlu), d = [];
    if (cp.length) d.push('Ananda menunjukkan capaian optimal dalam ' + cp.join('; ') + '.');
    if (pr.length) d.push('Perlu peningkatan dalam ' + pr.join('; ') + '.');
    const status = v == null ? '' : (m.kkm != null && v < Number(m.kkm) ? 'Belum Tuntas' : 'Tuntas');
    return { ...s, nilai: v, status, desc: d.join(' ') };
  });

  const vs = siswa.map(s => s.nilai).filter(v => v != null);
  const stat = {
    rata: vs.length ? +(vs.reduce((a, b) => a + b, 0) / vs.length).toFixed(2) : '',
    max: vs.length ? Math.max(...vs) : '',
    min: vs.length ? Math.min(...vs) : '',
    tuntas: siswa.filter(s => s.status === 'Tuntas').length,
    belum: siswa.filter(s => s.status === 'Belum Tuntas').length,
    kosong: siswa.filter(s => s.nilai == null).length
  };

  return { cfg: CFG, m, sem, guru: guruNama, tps, siswa, stat };
}

async function showMapelTab() {
  $('#content').innerHTML = renderTabBar() + '<div class="card"><p class="muted">Memuat data legger mata pelajaran…</p></div>';
  try { LM = await loadLeggerMapelTab(SEL_MAPEL_ID, SM); } catch (e) { return fail(e); }
  renderMapelTab();
}

function renderMapelTab() {
  const { m, sem, guru, siswa, stat, cfg } = LM;
  const semLabel = sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = sem == 1 ? 'ganjil' : 'genap';
  const tempat = cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(cfg['tgl_' + g]) : (cfg['tgl_' + g] || '..............');

  const bodyRows = siswa.map((s, i) => {
    const below = s.status === 'Belum Tuntas';
    return `<tr>
      <td style="text-align:center">${i + 1}</td>
      <td style="white-space:nowrap">${esc(s.nisn || '')}</td>
      <td style="white-space:nowrap">${esc(s.nis || '')}</td>
      <td style="white-space:nowrap"><b>${esc(s.nama)}</b></td>
      <td style="text-align:center;${below ? 'color:#d93025;font-weight:700' : 'font-weight:600'}">${s.nilai ?? ''}</td>
      <td style="text-align:center;${below ? 'color:#d93025;font-weight:600' : ''}">${esc(s.status)}</td>
      ${SHOW_DESC ? `<td style="min-width:260px;font-size:12px">${esc(s.desc)}</td>` : ''}
    </tr>`;
  }).join('');

  const tailSpan = SHOW_DESC ? 2 : 1;
  const footRows = siswa.length ? `
    <tr style="background:rgba(219,39,119,.09);font-weight:600">
      <td colspan="4" style="text-align:right">Rata-rata Kelas</td>
      <td style="text-align:center">${stat.rata}</td>
      <td colspan="${tailSpan}"></td>
    </tr>
    <tr style="background:rgba(219,39,119,.04)">
      <td colspan="4" style="text-align:right">Nilai Tertinggi</td>
      <td style="text-align:center">${stat.max}</td>
      <td colspan="${tailSpan}"></td>
    </tr>
    <tr style="background:rgba(219,39,119,.04)">
      <td colspan="4" style="text-align:right">Nilai Terendah</td>
      <td style="text-align:center">${stat.min}</td>
      <td colspan="${tailSpan}"></td>
    </tr>` : '';

  $('#content').innerHTML = renderTabBar() + `
  <div class="card">
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px">
      <select style="min-width:240px;max-width:340px" onchange="SEL_MAPEL_ID=this.value;showMapelTab()">
        ${MY_MAPEL.map(x => `<option value="${x.id}" ${String(x.id) == String(SEL_MAPEL_ID) ? 'selected' : ''}>${esc(x.nama)} — Kelas ${esc(x.kelas)}</option>`).join('')}
      </select>
      <select style="max-width:190px" onchange="SM=+this.value;showMapelTab()">
        <option value="1" ${SM == 1 ? 'selected' : ''}>Semester 1 (Ganjil)</option>
        <option value="2" ${SM == 2 ? 'selected' : ''}>Semester 2 (Genap)</option>
      </select>
      <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer">
        <input type="checkbox" ${SHOW_DESC ? 'checked' : ''} onchange="SHOW_DESC=this.checked;renderMapelTab()"> Sertakan Deskripsi TP
      </label>
      <button class="btn" onclick="downloadMapelTabXLSX()">Download Excel (.xlsx)</button>
      <button class="btn alt" onclick="downloadMapelTabPDF()">Download PDF (.pdf)</button>
    </div>
    <p class="muted" style="margin:0">
      <b>${esc(m.nama)}</b> • Kelas ${esc(m.kelas)} • KKM ${esc(m.kkm)} • Semester ${semLabel} • TA ${esc(cfg.tahun_ajaran)} •
      ${siswa.length} siswa (Tuntas: ${stat.tuntas}, Belum Tuntas: ${stat.belum}, Belum Diisi: ${stat.kosong}) • Guru: ${esc(guru || '-')}
    </p>
  </div>
  <div class="card" style="overflow-x:auto">
    ${siswa.length ? `<table class="tb" style="font-size:13px">
      <thead>
        <tr>
          <th style="text-align:center">No</th>
          <th>NISN</th>
          <th>NIS</th>
          <th>Nama Siswa</th>
          <th style="text-align:center">Nilai</th>
          <th style="text-align:center">Keterangan</th>
          ${SHOW_DESC ? '<th>Deskripsi Capaian Kompetensi</th>' : ''}
        </tr>
      </thead>
      <tbody>${bodyRows}${footRows}</tbody>
    </table>
    <div style="display:flex;justify-content:space-between;gap:24px;margin-top:24px;padding:0 16px;font-size:13px;flex-wrap:wrap">
      <div style="text-align:center;min-width:220px">
        Mengetahui,<br>Kepala Sekolah<br><br><br>
        <b>( ${esc(cfg.kepsek || '..............................')} )</b>
      </div>
      <div style="text-align:center;min-width:220px">
        ${esc(tempat)}, ${esc(tglText)}<br>Guru Mata Pelajaran<br><br><br>
        <b>( ${esc(guru || '..............................')} )</b>
      </div>
    </div>` : '<p class="muted">Belum ada data siswa pada kelas ini.</p>'}
  </div>`;
}

function downloadMapelTabXLSX() {
  if (!LM || !LM.siswa.length) { toast('Tidak ada data untuk diunduh.', 1); return; }
  const { m, sem, guru, siswa, stat, cfg } = LM;
  const semText = sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = sem == 1 ? 'ganjil' : 'genap';
  const tempat = cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(cfg['tgl_' + g]) : (cfg['tgl_' + g] || '..............');

  const header = ['No', 'NISN', 'NIS', 'Nama Siswa', 'Nilai', 'Keterangan'];
  if (SHOW_DESC) header.push('Deskripsi Capaian Kompetensi');

  const aoa = [
    ['LEGGER NILAI MATA PELAJARAN'],
    [`Sekolah: ${cfg.sekolah_nama || '-'} | Mata Pelajaran: ${m.nama} | Kelas: ${m.kelas} | KKM: ${m.kkm}`],
    [`Semester: ${semText} | Tahun Pelajaran: ${cfg.tahun_ajaran || '-'} | Guru: ${guru || '-'}`],
    [],
    header
  ];

  siswa.forEach((s, i) => {
    const row = [i + 1, s.nisn || '', s.nis || '', s.nama, s.nilai != null ? s.nilai : '', s.status];
    if (SHOW_DESC) row.push(s.desc || '');
    aoa.push(row);
  });

  aoa.push([]);
  aoa.push(['', '', '', 'KKM', m.kkm != null ? Number(m.kkm) : '', '']);
  aoa.push(['', '', '', 'Rata-rata Kelas', stat.rata, '']);
  aoa.push(['', '', '', 'Nilai Tertinggi', stat.max, '']);
  aoa.push(['', '', '', 'Nilai Terendah', stat.min, '']);
  aoa.push(['', '', '', 'Tuntas / Belum Tuntas / Kosong', `${stat.tuntas} / ${stat.belum} / ${stat.kosong}`, '']);

  aoa.push([]);
  aoa.push([]);
  const sigRightCol = SHOW_DESC ? 6 : 5;
  const sigRow = (leftVal, rightVal) => {
    const r = new Array(sigRightCol + 1).fill('');
    r[1] = leftVal;
    r[sigRightCol] = rightVal;
    return r;
  };
  aoa.push(sigRow('Mengetahui,', `${tempat}, ${tglText}`));
  aoa.push(sigRow('Kepala Sekolah', 'Guru Mata Pelajaran'));
  aoa.push([]);
  aoa.push([]);
  aoa.push([]);
  aoa.push(sigRow(`( ${cfg.kepsek || '..............................'} )`, `( ${guru || '..............................'} )`));

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 5 }, { wch: 14 }, { wch: 13 }, { wch: 28 }, { wch: 10 }, { wch: 16 },
    ...(SHOW_DESC ? [{ wch: 62 }] : [])
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${m.nama} ${m.kelas}`.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  const fname = `Legger_${slugFile(m.nama)}_Kelas_${slugFile(m.kelas)}_Sem${sem}_${slugFile(cfg.tahun_ajaran)}.xlsx`;
  XLSX.writeFile(wb, fname);
  logit(`Download legger mapel Excel ${m.nama} kelas ${m.kelas} semester ${sem}`);
  toast('File legger Excel berhasil diunduh.');
}

function downloadMapelTabPDF() {
  if (!LM || !LM.siswa.length) { toast('Tidak ada data untuk diunduh.', 1); return; }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    toast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 1);
    return;
  }
  openPdfModal(opt => generateMapelTabPDF(opt), {
    subtitle: `${LM.m.nama} — Kelas ${LM.m.kelas} • Semester ${LM.sem == 1 ? '1 (Ganjil)' : '2 (Genap)'}`
  });
}

function generateMapelTabPDF(opt) {
  const { jsPDF } = window.jspdf;
  const pink = getPinkTheme();
  const { m, sem, guru, siswa, stat, cfg } = LM;
  const semText = sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = sem == 1 ? 'ganjil' : 'genap';
  const tempat = cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(cfg['tgl_' + g]) : (cfg['tgl_' + g] || '..............');

  const head = [['No', 'NISN', 'NIS', 'Nama Siswa', 'Nilai', 'Keterangan', ...(SHOW_DESC ? ['Deskripsi Capaian Kompetensi'] : [])]];
  const body = siswa.map((s, i) => [
    i + 1, s.nisn || '', s.nis || '', s.nama,
    s.nilai != null ? String(s.nilai) : '', s.status,
    ...(SHOW_DESC ? [s.desc || ''] : [])
  ]);
  const statStartIdx = body.length;
  const blankTail = SHOW_DESC ? [''] : [];
  body.push(['', '', '', 'KKM', m.kkm != null ? String(m.kkm) : '', '', ...blankTail]);
  body.push(['', '', '', 'Rata-rata Kelas', String(stat.rata ?? ''), '', ...blankTail]);
  body.push(['', '', '', 'Nilai Tertinggi', String(stat.max ?? ''), '', ...blankTail]);
  body.push(['', '', '', 'Nilai Terendah', String(stat.min ?? ''), '', ...blankTail]);

  const baseFs = SHOW_DESC ? 7.5 : 8.5;
  const basePad = SHOW_DESC ? 1.6 : 1.9;

  const doc = buildFitPdf(scale => {
    const d = new jsPDF({ orientation: SHOW_DESC ? 'landscape' : 'portrait', unit: 'mm', format: opt.format });
    const pageW = d.internal.pageSize.getWidth();
    const pageH = d.internal.pageSize.getHeight();
    const mg = Math.max(6, 10 * Math.min(1, scale + 0.15));
    const fs = Math.max(4.5, +(baseFs * scale).toFixed(2));
    const pad = Math.max(0.45, +(basePad * scale).toFixed(2));
    const hdrScale = Math.max(0.72, scale);

    const topY = Math.max(5, 8 * hdrScale);
    const barH = 9.5 * hdrScale;
    d.setFillColor(...pink.primary);
    d.roundedRect(mg, topY, pageW - mg * 2, barH, 2, 2, 'F');
    d.setFont('helvetica', 'bold');
    d.setFontSize(10.5 * hdrScale);
    d.setTextColor(255, 255, 255);
    d.text('LEGGER NILAI MATA PELAJARAN', mg + 4, topY + barH * 0.65);
    d.text(`SEMESTER ${sem} (${sem == 1 ? 'GANJIL' : 'GENAP'})  •  ${cfg.tahun_ajaran || '-'}`, pageW - mg - 4, topY + barH * 0.65, { align: 'right' });

    const schoolY = topY + barH + 4.8 * hdrScale;
    d.setFont('helvetica', 'bold');
    d.setFontSize(10.5 * hdrScale);
    d.setTextColor(...pink.dark);
    d.text(String(cfg.sekolah_nama || 'Rapor Digital').toUpperCase(), pageW / 2, schoolY, { align: 'center' });

    const sub1Y = schoolY + 4.2 * hdrScale;
    const sub2Y = sub1Y + 4 * hdrScale;
    d.setFont('helvetica', 'normal');
    d.setFontSize(8.5 * hdrScale);
    d.setTextColor(70, 55, 65);
    d.text(`Mata Pelajaran: ${m.nama}   |   Kelas: ${m.kelas}   |   KKM: ${m.kkm}`, pageW / 2, sub1Y, { align: 'center' });
    d.text(`Semester: ${semText}   |   Tahun Pelajaran: ${cfg.tahun_ajaran || '-'}   |   Guru Mapel: ${guru || '-'}`, pageW / 2, sub2Y, { align: 'center' });

    d.setFont('helvetica', 'normal');
    d.setFontSize(fs);
    const maxNisnW = Math.max(d.getTextWidth('NISN'), ...siswa.map(s => d.getTextWidth(String(s.nisn || ''))));
    const maxNisW = Math.max(d.getTextWidth('NIS'), ...siswa.map(s => d.getTextWidth(String(s.nis || ''))));
    const nisnColW = Math.max(14, Math.ceil(maxNisnW + pad * 2 + 3));
    const nisColW = Math.max(13, Math.ceil(maxNisW + pad * 2 + 3));

    const columnStyles = SHOW_DESC ? {
      0: { cellWidth: 8 },
      1: { cellWidth: nisnColW, halign: 'center' },
      2: { cellWidth: nisColW, halign: 'center' },
      3: { cellWidth: Math.max(36, 48 * (pageW / 330)), halign: 'left' },
      4: { cellWidth: 13 },
      5: { cellWidth: 22 },
      6: { halign: 'left' }
    } : {
      0: { cellWidth: 9 },
      1: { cellWidth: nisnColW, halign: 'center' },
      2: { cellWidth: nisColW, halign: 'center' },
      3: { halign: 'left' },
      4: { cellWidth: 18 },
      5: { cellWidth: 28 }
    };

    d.autoTable({
      startY: sub2Y + 3 * hdrScale,
      margin: { left: mg, right: mg, bottom: opt.fitOnePage ? 8 : 14 },
      head,
      body,
      theme: 'grid',
      styles: {
        font: 'helvetica', fontSize: fs, cellPadding: pad, valign: 'middle', halign: 'center',
        lineColor: pink.border, lineWidth: 0.2, textColor: [40, 32, 38]
      },
      headStyles: { fillColor: pink.primary, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
      alternateRowStyles: { fillColor: pink.softBg },
      columnStyles,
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
        if (siswa[r]?.status === 'Belum Tuntas' && (c === 4 || c === 5)) {
          data.cell.styles.textColor = [217, 48, 37];
          data.cell.styles.fontStyle = 'bold';
        } else if (c === 4) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
    });

    let y = d.lastAutoTable.finalY + 4 * hdrScale;
    d.setFont('helvetica', 'italic');
    d.setFontSize(Math.max(6, 7.5 * hdrScale));
    d.setTextColor(115, 85, 100);
    d.text(`Ringkasan: Tuntas ${stat.tuntas} siswa, Belum Tuntas ${stat.belum} siswa, Belum Diisi ${stat.kosong} siswa. Nilai merah = di bawah KKM (${m.kkm}).`, mg, y);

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
    d.text('Guru Mata Pelajaran', rightX, y + 4.5 * hdrScale, { align: 'center' });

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

  const fname = `Legger_${slugFile(m.nama)}_Kelas_${slugFile(m.kelas)}_Sem${sem}_${slugFile(cfg.tahun_ajaran)}.pdf`;
  doc.save(fname);
  logit(`Download legger mapel PDF ${m.nama} kelas ${m.kelas} semester ${sem} (${opt.paper.toUpperCase()}, ${opt.fitOnePage ? '1 hal' : 'normal'})`);
  toast('File legger PDF berhasil diunduh.');
}
