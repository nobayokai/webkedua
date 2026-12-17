// Download Legger Nilai Rapor Sekolah + Rekap Absensi + Ranking (Wali Kelas)
let LGR = null, KL = '', SM = 1, SORT_BY = 'nama';

(async () => {
  if (!await init()) return;
  try {
    SM = +CFG.semester || 1;
    if (ME.role == 'admin') {
      const L = [...new Set((await all(() => sb.from('siswa').select('kelas'))).map(x => x.kelas))].sort();
      if (!L.length) { $('#content').innerHTML = '<div class="card muted">Belum ada data siswa.</div>'; return; }
      KL = L[0]; window.KLS = L;
    } else {
      KL = ME.wali;
      if (!KL) { $('#content').innerHTML = '<div class="card muted">Kelas wali belum diatur pada profil Anda.</div>'; return; }
    }
    show();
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

async function show() {
  $('#content').innerHTML = '<div class="card"><p class="muted">Memuat data legger…</p></div>';
  try { LGR = await loadLegger(KL, SM); } catch (e) { return fail(e); }
  render();
}

function render() {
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

  $('#content').innerHTML = `
  <div class="card">
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px">
      ${ME.role == 'admin' ? `<select style="max-width:160px" onchange="KL=this.value;show()">${KLS.map(k => `<option value="${esc(k)}" ${k == KL ? 'selected' : ''}>Kelas ${esc(k)}</option>`).join('')}</select>` : `<span class="pill">Kelas ${esc(KL)}</span>`}
      <select style="max-width:190px" onchange="SM=+this.value;show()">
        <option value="1" ${SM == 1 ? 'selected' : ''}>Semester 1 (Ganjil)</option>
        <option value="2" ${SM == 2 ? 'selected' : ''}>Semester 2 (Genap)</option>
      </select>
      <select style="max-width:210px" onchange="SORT_BY=this.value;render()">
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
    { wch: 5 },   // No
    { wch: 14 },  // NISN
    { wch: 13 },  // NIS
    { wch: 28 },  // Nama Siswa
    ...M.map(m => ({ wch: Math.max(10, Math.min(22, m.nama.length + 2)) })),
    { wch: 12 },  // Jumlah
    { wch: 10 },  // Rata-rata
    { wch: 9 },   // Ranking
    { wch: 7 },   // Sakit
    { wch: 7 },   // Izin
    { wch: 7 }    // Alpa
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

  const { jsPDF } = window.jspdf;
  const pink = getPinkTheme();
  // Kertas F4 Landscape (330 x 215 mm) agar muat seluruh mapel & absensi dengan lega
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [215, 330] });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const list = getSortedSiswa();
  const M = LGR.mapel;
  const semText = LGR.sem == 1 ? '1 (Ganjil)' : '2 (Genap)';
  const g = LGR.sem == 1 ? 'ganjil' : 'genap';

  // Banner Kop Pink bergaya Rapor Sekolah
  doc.setFillColor(...pink.primary);
  doc.roundedRect(10, 8, pageW - 20, 9.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('LEGGER NILAI RAPOR SEKOLAH', 14, 14);
  doc.text(`SEMESTER ${LGR.sem} (${LGR.sem == 1 ? 'GANJIL' : 'GENAP'})  •  ${LGR.cfg.tahun_ajaran || '-'}`, pageW - 14, 14, { align: 'right' });

  // Nama Sekolah & Identitas Kelas
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...pink.dark);
  doc.text(String(LGR.cfg.sekolah_nama || 'Rapor Digital').toUpperCase(), pageW / 2, 22.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(70, 55, 65);
  const sub = `Kelas: ${LGR.kelas}   |   Semester: ${semText}   |   Tahun Pelajaran: ${LGR.cfg.tahun_ajaran || '-'}   |   Wali Kelas: ${LGR.wali || '-'}`;
  doc.text(sub, pageW / 2, 27, { align: 'center' });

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

  const fontSize = M.length > 12 ? 6.2 : M.length > 8 ? 7 : 8;
  const pad = M.length > 12 ? 1.2 : 1.5;

  // Hitung lebar akurat NISN & NIS agar PASTI muat 1 baris tanpa terpotong
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);
  const maxNisnW = Math.max(doc.getTextWidth('NISN'), ...list.map(s => doc.getTextWidth(String(s.nisn || ''))));
  const maxNisW = Math.max(doc.getTextWidth('NIS'), ...list.map(s => doc.getTextWidth(String(s.nis || ''))));
  const nisnColW = Math.max(18, Math.ceil(maxNisnW + pad * 2 + 2.5));
  const nisColW = Math.max(17, Math.ceil(maxNisW + pad * 2 + 2.5));

  const colIdxJml = 4 + M.length;
  const colIdxRata = 4 + M.length + 1;
  const colIdxRank = 4 + M.length + 2;
  const colIdxS = 4 + M.length + 3;
  const colIdxI = 4 + M.length + 4;
  const colIdxA = 4 + M.length + 5;

  const columnStyles = {
    0: { cellWidth: 7.5 },
    1: { cellWidth: nisnColW, halign: 'center' },
    2: { cellWidth: nisColW, halign: 'center' },
    3: { cellWidth: M.length > 12 ? 36 : 42, halign: 'left' },
    [colIdxJml]: { cellWidth: 10 },
    [colIdxRata]: { cellWidth: 11 },
    [colIdxRank]: { cellWidth: 9 },
    [colIdxS]: { cellWidth: 7.5 },
    [colIdxI]: { cellWidth: 7.5 },
    [colIdxA]: { cellWidth: 7.5 }
  };

  doc.autoTable({
    startY: 30,
    margin: { left: 10, right: 10, bottom: 14 },
    head,
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize,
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
    alternateRowStyles: {
      fillColor: pink.softBg
    },
    columnStyles,
    didParseCell: function (data) {
      if (data.section !== 'body') return;
      const r = data.row.index;
      const c = data.column.index;

      // Baris statistik di bagian bawah dengan nuansa pink lembut
      if (r >= statStartIdx) {
        data.cell.styles.fillColor = r === statStartIdx ? pink.statBg : pink.statBg2;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = pink.dark;
        if (c === 3) data.cell.styles.halign = 'right';
        return;
      }

      // Highlight nilai di bawah KKM dengan warna merah
      if (c >= 4 && c < 4 + M.length) {
        const m = M[c - 4];
        const val = list[r]?.nilai?.[m.id];
        if (val != null && m.kkm != null && Number(val) < Number(m.kkm)) {
          data.cell.styles.textColor = [217, 48, 37];
          data.cell.styles.fontStyle = 'bold';
        }
      }

      // Tebalkan kolom Jumlah & Ranking
      if (c === colIdxJml || c === colIdxRank) {
        data.cell.styles.fontStyle = 'bold';
        if (c === colIdxRank) data.cell.styles.textColor = pink.dark;
      }
    }
  });

  let y = doc.lastAutoTable.finalY + 5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(115, 85, 100);
  doc.text('Keterangan: S = Sakit, I = Izin, A = Tanpa Keterangan (Alpa). Nilai berwarna merah menandakan di bawah KKM.', 10, y);

  // Blok Tanda Tangan (pindah halaman baru jika ruang bawah tidak cukup)
  y += 8;
  if (y + 30 > pageH - 10) {
    doc.addPage();
    y = 20;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(40, 32, 38);

  const tempat = LGR.cfg['tempat_' + g] || '..............';
  const tglText = typeof tgl === 'function' ? tgl(LGR.cfg['tgl_' + g]) : (LGR.cfg['tgl_' + g] || '..............');

  const leftX = 35;
  const rightX = pageW - 85;

  doc.text('Mengetahui,', leftX, y);
  doc.text('Kepala Sekolah', leftX, y + 5);
  doc.text(`${tempat}, ${tglText}`, rightX, y);
  doc.text('Wali Kelas', rightX, y + 5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...pink.dark);
  doc.text(`( ${LGR.cfg.kepsek || '..............................'} )`, leftX, y + 25);
  doc.text(`( ${LGR.wali || '..............................'} )`, rightX, y + 25);

  // Nomor halaman di setiap lembar
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(140, 105, 120);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageW - 10, pageH - 6, { align: 'right' });
  }

  const taClean = String(LGR.cfg.tahun_ajaran || '').replace(/[\/\s]+/g, '-');
  const fname = `Legger_Kelas_${LGR.kelas}_Sem${LGR.sem}_${taClean}.pdf`;
  doc.save(fname);
  logit(`Download legger PDF kelas ${LGR.kelas} semester ${LGR.sem}`);
  toast('File legger PDF berhasil diunduh.');
}
