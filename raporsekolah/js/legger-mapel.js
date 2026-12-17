// Download Legger Nilai Mata Pelajaran (Guru Bidang Studi) — Excel & PDF + Popup A4/F4 & 1 Halaman
let MM = [], SEL_ID = '', SM = 1, SHOW_DESC = true, LM = null;
const slugFile = s => String(s || '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

(async () => {
  if (!await init()) return;
  try {
    SM = +CFG.semester || 1;
    const q = ME.role == 'guru'
      ? sb.from('mapel').select('id,nama,kelas,kkm,guru_id').eq('guru_id', ME.id)
      : sb.from('mapel').select('id,nama,kelas,kkm,guru_id');
    MM = chk(await q.order('kelas').order('urutan').order('id'));
    if (!MM.length) {
      $('#content').innerHTML = '<div class="card muted">Belum ada mata pelajaran yang ditugaskan ke akun Anda. Hubungi admin.</div>';
      return;
    }
    SEL_ID = String(MM[0].id);
    showMapel();
  } catch (e) { fail(e); }
})();

async function loadLeggerMapel(mapelId, sem) {
  const m = MM.find(x => String(x.id) === String(mapelId));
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

async function showMapel() {
  $('#content').innerHTML = '<div class="card"><p class="muted">Memuat data legger mata pelajaran…</p></div>';
  try { LM = await loadLeggerMapel(SEL_ID, SM); } catch (e) { return fail(e); }
  renderMapel();
}

function renderMapel() {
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

  $('#content').innerHTML = `
  <div class="card">
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px">
      <select style="min-width:240px;max-width:340px" onchange="SEL_ID=this.value;showMapel()">
        ${MM.map(x => `<option value="${x.id}" ${String(x.id) == String(SEL_ID) ? 'selected' : ''}>${esc(x.nama)} — Kelas ${esc(x.kelas)}</option>`).join('')}
      </select>
      <select style="max-width:190px" onchange="SM=+this.value;showMapel()">
        <option value="1" ${SM == 1 ? 'selected' : ''}>Semester 1 (Ganjil)</option>
        <option value="2" ${SM == 2 ? 'selected' : ''}>Semester 2 (Genap)</option>
      </select>
      <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer">
        <input type="checkbox" ${SHOW_DESC ? 'checked' : ''} onchange="SHOW_DESC=this.checked;renderMapel()"> Sertakan Deskripsi TP
      </label>
      <button class="btn" onclick="downloadMapelXLSX()">Download Excel (.xlsx)</button>
      <button class="btn alt" onclick="downloadMapelPDF()">Download PDF (.pdf)</button>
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

function downloadMapelXLSX() {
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

function downloadMapelPDF() {
  if (!LM || !LM.siswa.length) { toast('Tidak ada data untuk diunduh.', 1); return; }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    toast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 1);
    return;
  }
  openPdfModal(opt => generateMapelPDF(opt), {
    subtitle: `${LM.m.nama} — Kelas ${LM.m.kelas} • Semester ${LM.sem == 1 ? '1 (Ganjil)' : '2 (Genap)'}`
  });
}

function generateMapelPDF(opt) {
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
