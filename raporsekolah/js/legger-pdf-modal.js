// Shared Popup Pengaturan Cetak / PDF (A4/F4 + Dipaskan 1 Halaman / Normal) & Auto-Fit Helper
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

function openPdfModal(onConfirm, opts = {}) {
  const old = document.getElementById('pdf-opt-modal');
  if (old) old.remove();

  const isPrint = opts.defaultAction === 'print';
  let pref = { paper: 'f4', fitOnePage: true };
  try {
    const saved = JSON.parse(localStorage.getItem('legger_pdf_pref'));
    if (saved) pref = { ...pref, ...saved };
  } catch (e) {}

  const actionBtns = isPrint
    ? `<button type="button" id="pdf-opt-download" class="btn alt">Download PDF</button>
       <button type="button" id="pdf-opt-print" class="btn">Cetak Langsung</button>`
    : `<button type="button" id="pdf-opt-print" class="btn alt">Cetak Langsung</button>
       <button type="button" id="pdf-opt-download" class="btn">Download PDF</button>`;

  const wrap = document.createElement('div');
  wrap.id = 'pdf-opt-modal';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.48);display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(2px)';
  wrap.innerHTML = `
    <div style="background:#fff;border-radius:14px;max-width:460px;width:100%;padding:20px 22px;box-shadow:0 20px 50px rgba(0,0,0,.22);font-family:Poppins,sans-serif">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <h3 style="margin:0;font-size:16px;color:var(--pink,#db2777)">${isPrint ? 'Pengaturan Cetak Langsung' : 'Pengaturan Download PDF'}</h3>
        <button type="button" id="pdf-opt-x" style="border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:#64748b">&times;</button>
      </div>
      ${opts.subtitle ? `<p style="margin:0 0 14px;font-size:12.5px;color:#64748b">${esc(opts.subtitle)}</p>` : ''}

      <div style="margin-bottom:14px">
        <div style="font-size:12.5px;font-weight:600;margin-bottom:6px;color:#334155">Ukuran Kertas</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <label class="pdf-opt-card" style="border:1.5px solid #e2e8f0;border-radius:10px;padding:10px;cursor:pointer;display:flex;gap:8px;align-items:flex-start">
            <input type="radio" name="pdf_paper" value="f4" ${pref.paper === 'f4' ? 'checked' : ''} style="margin-top:3px">
            <span><b style="display:block;font-size:13px">F4 / Folio</b><small style="color:#64748b;font-size:11px">215 &times; 330 mm</small></span>
          </label>
          <label class="pdf-opt-card" style="border:1.5px solid #e2e8f0;border-radius:10px;padding:10px;cursor:pointer;display:flex;gap:8px;align-items:flex-start">
            <input type="radio" name="pdf_paper" value="a4" ${pref.paper === 'a4' ? 'checked' : ''} style="margin-top:3px">
            <span><b style="display:block;font-size:13px">A4</b><small style="color:#64748b;font-size:11px">210 &times; 297 mm</small></span>
          </label>
        </div>
      </div>

      <div style="margin-bottom:18px">
        <div style="font-size:12.5px;font-weight:600;margin-bottom:6px;color:#334155">Skala Halaman</div>
        <div style="display:grid;gap:8px">
          <label class="pdf-opt-card" style="border:1.5px solid #e2e8f0;border-radius:10px;padding:10px;cursor:pointer;display:flex;gap:8px;align-items:flex-start">
            <input type="radio" name="pdf_scale" value="fit" ${pref.fitOnePage ? 'checked' : ''} style="margin-top:3px">
            <span>
              <b style="display:block;font-size:13px">Dipaskan 1 Halaman</b>
              <small style="color:#64748b;font-size:11.5px">Ukuran font &amp; spasi otomatis disesuaikan agar seluruh tabel dan tanda tangan muat dalam 1 lembar.</small>
            </span>
          </label>
          <label class="pdf-opt-card" style="border:1.5px solid #e2e8f0;border-radius:10px;padding:10px;cursor:pointer;display:flex;gap:8px;align-items:flex-start">
            <input type="radio" name="pdf_scale" value="normal" ${!pref.fitOnePage ? 'checked' : ''} style="margin-top:3px">
            <span>
              <b style="display:block;font-size:13px">Normal (Multi-Halaman)</b>
              <small style="color:#64748b;font-size:11.5px">Ukuran standar nyaman dibaca, otomatis lanjut ke halaman berikutnya bila data panjang.</small>
            </span>
          </label>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">
        <button type="button" id="pdf-opt-cancel" class="btn ghost">Batal</button>
        ${actionBtns}
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const highlight = () => {
    wrap.querySelectorAll('.pdf-opt-card').forEach(lbl => {
      const inp = lbl.querySelector('input');
      lbl.style.borderColor = inp.checked ? 'var(--pink,#db2777)' : '#e2e8f0';
      lbl.style.background = inp.checked ? 'rgba(219,39,119,.05)' : '#fff';
    });
  };
  highlight();
  wrap.querySelectorAll('input[type="radio"]').forEach(inp => inp.addEventListener('change', highlight));

  const close = () => {
    document.removeEventListener('keydown', onEsc);
    wrap.remove();
  };
  const onEsc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onEsc);

  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  wrap.querySelector('#pdf-opt-x').onclick = close;
  wrap.querySelector('#pdf-opt-cancel').onclick = close;

  const submit = action => {
    const paper = wrap.querySelector('input[name="pdf_paper"]:checked')?.value || 'f4';
    const fitOnePage = wrap.querySelector('input[name="pdf_scale"]:checked')?.value === 'fit';
    try { localStorage.setItem('legger_pdf_pref', JSON.stringify({ paper, fitOnePage })); } catch (e) {}
    close();
    onConfirm({
      paper,
      format: paper === 'a4' ? [210, 297] : [215, 330],
      fitOnePage,
      action
    });
  };
  wrap.querySelector('#pdf-opt-download').onclick = () => submit('download');
  wrap.querySelector('#pdf-opt-print').onclick = () => submit('print');
}

// Helper keluaran PDF: langsung cetak (tanpa download) atau download file .pdf
function outputLeggerPdf(doc, fname, opt, logMsg, toastMsg) {
  try {
    if (typeof doc.setProperties === 'function') {
      doc.setProperties({ title: String(fname || 'Legger').replace(/\.pdf$/i, '') });
    }
  } catch (e) {}

  if (opt && opt.action === 'print') {
    const ua = navigator.userAgent || '';
    const useNewTab = /Android|iPhone|iPad|iPod|Firefox/i.test(ua) || /^((?!chrome|android).)*safari/i.test(ua);

    if (useNewTab) {
      doc.autoPrint();
      const url = URL.createObjectURL(doc.output('blob'));
      const win = window.open(url, '_blank');
      if (!win) {
        toast('Izinkan popup di browser untuk langsung mencetak.', 1);
      } else {
        toast('Membuka pratinjau cetak di tab baru…');
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      if (logMsg && typeof logit === 'function') logit(logMsg);
      return;
    }

    // Desktop Chrome / Edge: cetak lewat iframe tersembunyi tanpa membuka tab baru & tanpa download
    const url = URL.createObjectURL(doc.output('blob'));
    let frame = document.getElementById('legger-print-frame');
    if (frame) frame.remove();
    frame = document.createElement('iframe');
    frame.id = 'legger-print-frame';
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    frame.onload = () => {
      setTimeout(() => {
        try {
          frame.contentWindow.focus();
          frame.contentWindow.print();
        } catch (e) {
          doc.autoPrint();
          const fbUrl = URL.createObjectURL(doc.output('blob'));
          const fbWin = window.open(fbUrl, '_blank');
          if (!fbWin) toast('Izinkan popup di browser untuk langsung mencetak.', 1);
          setTimeout(() => URL.revokeObjectURL(fbUrl), 120000);
        }
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      }, 300);
    };
    frame.src = url;
    document.body.appendChild(frame);
    toast('Membuka jendela cetak…');
    if (logMsg && typeof logit === 'function') logit(logMsg);
    return;
  }

  doc.save(fname);
  if (logMsg && typeof logit === 'function') logit(logMsg);
  toast(toastMsg || 'File legger PDF berhasil diunduh.');
}

// Binary search untuk mencari skala terbesar (0.38 - 1.0) yang muat tepat 1 halaman penuh
function buildFitPdf(renderFn, fitOnePage) {
  const first = renderFn(1.0);
  if (!fitOnePage || first.fits) return first.doc;

  let lo = 0.38, hi = 1.0, best = null;
  for (let i = 0; i < 7; i++) {
    const mid = +((lo + hi) / 2).toFixed(3);
    const res = renderFn(mid);
    if (res.fits) {
      best = res.doc;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return best || renderFn(0.38).doc;
}

// ============================================================================
// POPUP & GENERATOR FORMAT IMPORT NILAI RAPOR DINAS (e-Rapor SD)
// ============================================================================
function _rdColLetter(idx) {
  let n = idx + 1, s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function _rdCleanFilePart(s) {
  return String(s || '').trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function _rdSheetName(name, usedSet) {
  let base = String(name || 'Mapel').replace(/[\\/?*:\[\]]/g, ' ').trim() || 'Mapel';
  if (base.length > 31) base = base.slice(0, 31).trim();
  let candidate = base, n = 2;
  while (usedSet.has(candidate.toLowerCase())) {
    const suf = ` (${n++})`;
    candidate = base.slice(0, Math.max(1, 31 - suf.length)).trim() + suf;
  }
  usedSet.add(candidate.toLowerCase());
  return candidate;
}

function buildRaporDinasSheet(mapel, kelas, sem, siswa, tps, nilaiBySiswa) {
  const tpList = Array.isArray(tps) ? tps : [];
  const tpCount = Math.max(1, tpList.length);
  const totalCols = 10 + tpCount; // A..G (7) + TP (tpCount) + TR, OP, NILAI (3)
  const lastStudentRow = 6 + siswa.length;

  const firstTpColIdx = 7; // H
  const lastTpColIdx = 7 + tpCount - 1;
  const trColIdx = 7 + tpCount;
  const opColIdx = 8 + tpCount;
  const valColIdx = 9 + tpCount;

  const firstTpCol = _rdColLetter(firstTpColIdx);
  const lastTpCol = _rdColLetter(lastTpColIdx);
  const trCol = _rdColLetter(trColIdx);
  const opCol = _rdColLetter(opColIdx);

  const tpIds = tpList.length ? tpList.map(t => String(t.id)) : [''];
  const tpTeks = tpList.length ? tpList.map(t => String(t.teks || '')) : [''];
  const tpCodes = tpList.length ? tpList.map((_, i) => `TP.${i + 1}`) : ['TP.1'];

  const aoa = [];
  // Row 1: Judul + jumlah kolom
  const r1 = new Array(totalCols).fill(null);
  r1[0] = `FORMAT IMPORT NILAI RAPOR ${String(mapel.nama || '').toUpperCase()}, KELAS  ${kelas} `;
  r1[1] = totalCols;
  aoa.push(r1);

  // Row 2: Metadata (baris terakhir siswa, id mapel, semester)
  const r2 = new Array(totalCols).fill(null);
  r2[1] = lastStudentRow;
  r2[2] = String(mapel.id || '');
  r2[3] = +sem;
  aoa.push(r2);

  // Row 3: Header utama
  const r3 = new Array(totalCols).fill(null);
  r3[0] = 'NO';
  r3[1] = 'NILRPT';
  r3[2] = 'NILRPT';
  r3[3] = 'NILRPT';
  r3[4] = 'NISN';
  r3[5] = 'NAMA SISWA';
  r3[6] = 'NILAI RAPOR';
  r3[7] = 'TINGKAT KETERCAPAIAN TP';
  r3[trColIdx] = 'VALIDASI';
  aoa.push(r3);

  // Row 4 (hidden): ID TP
  const r4 = new Array(totalCols).fill(null);
  tpIds.forEach((id, i) => { r4[firstTpColIdx + i] = id; });
  aoa.push(r4);

  // Row 5 (hidden): Teks TP
  const r5 = new Array(totalCols).fill(null);
  tpTeks.forEach((tx, i) => { r5[firstTpColIdx + i] = tx; });
  aoa.push(r5);

  // Row 6: Kode TP + TR, OP, NILAI
  const r6 = new Array(totalCols).fill(null);
  tpCodes.forEach((cd, i) => { r6[firstTpColIdx + i] = cd; });
  r6[trColIdx] = 'TR';
  r6[opColIdx] = 'OP';
  r6[valColIdx] = 'NILAI';
  aoa.push(r6);

  // Row 7..: Data siswa
  siswa.forEach((s, idx) => {
    const rNum = 7 + idx;
    const row = new Array(totalCols).fill(null);
    const rec = nilaiBySiswa[s.id] || null;
    const capaiSet = new Set((rec?.tp_capai || []).map(String));
    const perluSet = new Set((rec?.tp_perlu || []).map(String));

    row[0] = idx + 1;
    row[1] = String(s.id || '');
    row[2] = String(s.nis || '');
    row[3] = +sem;
    row[4] = String(s.nisn || '');
    row[5] = s.nama || '';
    row[6] = rec && rec.nilai != null && rec.nilai !== '' ? Number(rec.nilai) : null;

    if (tpList.length) {
      tpList.forEach((tp, ti) => {
        const tid = String(tp.id);
        if (capaiSet.has(tid)) row[firstTpColIdx + ti] = 'T';
        else if (perluSet.has(tid)) row[firstTpColIdx + ti] = 'R';
      });
    }

    row[trColIdx] = { t: 'n', f: `COUNTIF(${firstTpCol}${rNum}:${lastTpCol}${rNum},"R")` };
    row[opColIdx] = { t: 'n', f: `COUNTIF(${firstTpCol}${rNum}:${lastTpCol}${rNum},"T")` };
    row[valColIdx] = {
      t: 's',
      f: `IF(G${rNum}="","",IF(G${rNum}=100,IF(${trCol}${rNum}>0,"Tidak Valid",IF((${trCol}${rNum}+${opCol}${rNum})>0,"Valid","Tidak Valid")),IF(${trCol}${rNum}=0,"Tidak Valid",IF((${trCol}${rNum}+${opCol}${rNum})>0,"Valid","Tidak Valid"))))`
    };
    aoa.push(row);
  });

  // Baris kosong + Keterangan TP + Catatan Validasi
  aoa.push([]);
  aoa.push(['KETERANGAN :']);
  if (tpList.length) {
    tpList.forEach((tp, i) => {
      aoa.push([` > ${tpCodes[i]} : ${tp.teks || ''}`]);
    });
  } else {
    aoa.push([' > Belum ada Tujuan Pembelajaran (TP) yang diinput untuk mata pelajaran ini.']);
  }
  aoa.push(['Catatan Validasi:']);
  aoa.push([' > Jika Nilai Rapor Siswa kurang dari 100, silahkah dipilih Tujuan Pembelajaran mana saja yang masih perlu peningkatan (minimal 1)']);
  aoa.push([' > Selain memilih Tujuan Pembelajaran yang masih perlu peningkatan, pilih juga Tujuan Pembelajaran yang mana saja sudah dicapai dengan sangat optimal (minimal 1)']);
  aoa.push([' > Tidak mesti semua Tujuan Pembelajaran yarus dipilih, minimal pilih satu yang paling optimal dan satu yang paling minimal']);
  aoa.push([' > Pahami Konsep Pembelajaran dan Asesmen sebagaimana telah dimuat pada Buku Panduan PPA agar tidak keliru dalam memahami format nilai rapor ini.']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Simpan NISN sebagai teks agar angka 0 di depan tidak hilang
  siswa.forEach((s, idx) => {
    const ref = XLSX.utils.encode_cell({ r: 6 + idx, c: 4 });
    if (ws[ref]) { ws[ref].t = 's'; ws[ref].v = String(s.nisn || ''); }
  });

  // Merge header sesuai template Rapor Dinas
  const merges = [
    { s: { r: 2, c: 0 }, e: { r: 5, c: 0 } }, // A3:A6
    { s: { r: 2, c: 1 }, e: { r: 5, c: 1 } }, // B3:B6
    { s: { r: 2, c: 2 }, e: { r: 5, c: 2 } }, // C3:C6
    { s: { r: 2, c: 3 }, e: { r: 5, c: 3 } }, // D3:D6
    { s: { r: 2, c: 4 }, e: { r: 5, c: 4 } }, // E3:E6
    { s: { r: 2, c: 5 }, e: { r: 5, c: 5 } }, // F3:F6
    { s: { r: 2, c: 6 }, e: { r: 5, c: 6 } }, // G3:G6
    { s: { r: 2, c: trColIdx }, e: { r: 2, c: valColIdx } } // VALIDASI
  ];
  if (tpCount > 1) {
    merges.push({ s: { r: 2, c: firstTpColIdx }, e: { r: 2, c: lastTpColIdx } }); // TINGKAT KETERCAPAIAN TP
  }
  ws['!merges'] = merges;

  // Lebar kolom & kolom tersembunyi sesuai template (B:D dan TR:OP disembunyikan)
  ws['!cols'] = [
    { wch: 5 },
    { hidden: true },
    { hidden: true },
    { hidden: true },
    { wch: 14 },
    { wch: 40 },
    { wch: 18 },
    ...Array.from({ length: tpCount }, () => ({ wch: 10 })),
    { hidden: true },
    { hidden: true },
    { wch: 15 }
  ];

  // Baris tersembunyi sesuai template (baris 4 & 5)
  ws['!rows'] = [
    { hpt: 18.5 },
    {},
    { hpt: 25 },
    { hidden: true },
    { hidden: true },
    {}
  ];

  return ws;
}

function openRaporDinasModal(opts) {
  const { kelas, sem, tahun, mapels, defaultIds, siswa } = opts || {};
  if (!mapels || !mapels.length) {
    toast('Belum ada mata pelajaran untuk diunduh.', 1);
    return;
  }
  const old = document.getElementById('rd-opt-modal');
  if (old) old.remove();

  const defSet = new Set((defaultIds && defaultIds.length ? defaultIds : mapels.map(m => m.id)).map(String));
  const semText = +sem == 1 ? '1 (Ganjil)' : '2 (Genap)';

  const wrap = document.createElement('div');
  wrap.id = 'rd-opt-modal';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.48);display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(2px)';
  wrap.innerHTML = `
    <div style="background:#fff;border-radius:14px;max-width:480px;width:100%;padding:20px 22px;box-shadow:0 20px 50px rgba(0,0,0,.22);font-family:Poppins,sans-serif;max-height:90vh;display:flex;flex-direction:column">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <h3 style="margin:0;font-size:16px;color:var(--pink,#db2777)">Download Format Rapor Dinas</h3>
        <button type="button" id="rd-opt-x" style="border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:#64748b">&times;</button>
      </div>
      <p style="margin:0 0 12px;font-size:12.5px;color:#64748b">
        Kelas ${esc(kelas)} &bull; Semester ${esc(semText)} &bull; TA ${esc(tahun || '')}<br>
        Pilih mata pelajaran yang ingin diunduh. Nilai rapor &amp; ketercapaian TP (<b>T</b> / <b>R</b>) otomatis diisi sesuai ceklis TP.
      </p>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px">
        <span id="rd-count" style="font-size:12.5px;font-weight:600;color:#334155"></span>
        <div style="display:flex;gap:10px">
          <button type="button" id="rd-all" style="border:0;background:transparent;color:var(--pink,#db2777);font-size:12px;font-weight:600;cursor:pointer;padding:0">Pilih Semua</button>
          <button type="button" id="rd-none" style="border:0;background:transparent;color:#64748b;font-size:12px;font-weight:600;cursor:pointer;padding:0">Kosongkan</button>
        </div>
      </div>

      <div id="rd-list" style="overflow-y:auto;max-height:250px;border:1.5px solid #e2e8f0;border-radius:10px;padding:6px;display:grid;gap:4px;margin-bottom:14px">
        ${mapels.map(m => `
          <label class="rd-item" style="display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:8px;cursor:pointer;font-size:13px;transition:background .12s">
            <input type="checkbox" class="rd-cb" value="${esc(m.id)}" ${defSet.has(String(m.id)) ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--pink,#db2777);cursor:pointer">
            <span style="flex:1;color:#1e293b">${esc(m.nama)}</span>
          </label>
        `).join('')}
      </div>

      <div id="rd-mode-box" style="margin-bottom:16px;display:none">
        <div style="font-size:12.5px;font-weight:600;margin-bottom:6px;color:#334155">Mode Unduhan (&gt;1 Mapel)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <label class="rd-mode-card" style="border:1.5px solid #e2e8f0;border-radius:10px;padding:9px;cursor:pointer;display:flex;gap:7px;align-items:flex-start">
            <input type="radio" name="rd_mode" value="separate" checked style="margin-top:3px">
            <span><b style="display:block;font-size:12.5px">Terpisah per Mapel</b><small style="color:#64748b;font-size:11px">1 file .xlsx per mapel</small></span>
          </label>
          <label class="rd-mode-card" style="border:1.5px solid #e2e8f0;border-radius:10px;padding:9px;cursor:pointer;display:flex;gap:7px;align-items:flex-start">
            <input type="radio" name="rd_mode" value="combined" style="margin-top:3px">
            <span><b style="display:block;font-size:12.5px">Gabung 1 Excel</b><small style="color:#64748b;font-size:11px">1 file berisi banyak sheet</small></span>
          </label>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:auto">
        <button type="button" id="rd-opt-cancel" class="btn ghost">Batal</button>
        <button type="button" id="rd-opt-go" class="btn">Download Format Dinas</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const cbs = [...wrap.querySelectorAll('.rd-cb')];
  const countEl = wrap.querySelector('#rd-count');
  const modeBox = wrap.querySelector('#rd-mode-box');
  const goBtn = wrap.querySelector('#rd-opt-go');

  const syncUI = () => {
    const checked = cbs.filter(c => c.checked);
    countEl.textContent = `Terpilih: ${checked.length} dari ${cbs.length} mata pelajaran`;
    modeBox.style.display = checked.length > 1 ? 'block' : 'none';
    goBtn.disabled = checked.length === 0;
    goBtn.style.opacity = checked.length === 0 ? '.55' : '1';
    cbs.forEach(c => {
      c.closest('.rd-item').style.background = c.checked ? 'rgba(219,39,119,.06)' : 'transparent';
    });
    wrap.querySelectorAll('.rd-mode-card').forEach(lbl => {
      const inp = lbl.querySelector('input');
      lbl.style.borderColor = inp.checked ? 'var(--pink,#db2777)' : '#e2e8f0';
      lbl.style.background = inp.checked ? 'rgba(219,39,119,.05)' : '#fff';
    });
  };
  syncUI();
  cbs.forEach(c => c.addEventListener('change', syncUI));
  wrap.querySelectorAll('input[name="rd_mode"]').forEach(inp => inp.addEventListener('change', syncUI));
  wrap.querySelector('#rd-all').onclick = () => { cbs.forEach(c => { c.checked = true; }); syncUI(); };
  wrap.querySelector('#rd-none').onclick = () => { cbs.forEach(c => { c.checked = false; }); syncUI(); };

  const close = () => {
    document.removeEventListener('keydown', onEsc);
    wrap.remove();
  };
  const onEsc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onEsc);
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  wrap.querySelector('#rd-opt-x').onclick = close;
  wrap.querySelector('#rd-opt-cancel').onclick = close;

  goBtn.onclick = async () => {
    const selectedIds = new Set(cbs.filter(c => c.checked).map(c => c.value));
    const chosen = mapels.filter(m => selectedIds.has(String(m.id)));
    if (!chosen.length) { toast('Pilih minimal 1 mata pelajaran.', 1); return; }
    const mode = chosen.length > 1
      ? (wrap.querySelector('input[name="rd_mode"]:checked')?.value || 'separate')
      : 'separate';

    goBtn.disabled = true;
    goBtn.textContent = 'Menyiapkan file…';
    try {
      await downloadRaporDinasFiles({ kelas, sem, tahun, mapels: chosen, siswa, mode });
      close();
    } catch (e) {
      fail(e);
      goBtn.disabled = false;
      goBtn.textContent = 'Download Format Dinas';
    }
  };
}

async function downloadRaporDinasFiles({ kelas, sem, tahun, mapels, siswa, mode }) {
  const ta = tahun || CFG.tahun_ajaran;
  const ids = mapels.map(m => m.id);

  const [siswaRes, nilaiList, tpRes] = await Promise.all([
    siswa && siswa.length
      ? Promise.resolve({ data: siswa, error: null })
      : sb.from('siswa').select('id,nama,nisn,nis').eq('kelas', kelas).order('nama'),
    all(() => sb.from('nilai').select('siswa_id,mapel_id,nilai,tp_capai,tp_perlu').in('mapel_id', ids).eq('tahun', ta).eq('semester', sem)),
    sb.from('tp').select('id,mapel_id,teks').in('mapel_id', ids).eq('semester', sem).order('id')
  ]);

  const S = [...chk(siswaRes)].sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id'));
  if (!S.length) { toast('Tidak ada data siswa pada kelas ini.', 1); return; }

  const tpByMapel = {};
  chk(tpRes).forEach(t => { (tpByMapel[t.mapel_id] ??= []).push(t); });

  const nilaiByMapel = {};
  nilaiList.forEach(n => { (nilaiByMapel[n.mapel_id] ??= {})[n.siswa_id] = n; });

  if (mode === 'combined' && mapels.length > 1) {
    const wb = XLSX.utils.book_new();
    const used = new Set();
    mapels.forEach(m => {
      const ws = buildRaporDinasSheet(m, kelas, sem, S, tpByMapel[m.id] || [], nilaiByMapel[m.id] || {});
      XLSX.utils.book_append_sheet(wb, ws, _rdSheetName(m.nama, used));
    });
    const fname = `f_nilai_ ${kelas} _Gabungan_${mapels.length}_Mapel.xlsx`;
    XLSX.writeFile(wb, fname);
    if (typeof logit === 'function') {
      logit(`Download Format Rapor Dinas (gabungan ${mapels.length} mapel) kelas ${kelas} semester ${sem}`);
    }
    toast(`Format Rapor Dinas (${mapels.length} mapel) berhasil diunduh.`);
    return;
  }

  for (let i = 0; i < mapels.length; i++) {
    const m = mapels[i];
    const wb = XLSX.utils.book_new();
    const ws = buildRaporDinasSheet(m, kelas, sem, S, tpByMapel[m.id] || [], nilaiByMapel[m.id] || {});
    XLSX.utils.book_append_sheet(wb, ws, 'Worksheet');
    const fname = `f_nilai_ ${kelas} _${_rdCleanFilePart(m.nama)}.xlsx`;
    XLSX.writeFile(wb, fname);
    if (i < mapels.length - 1) {
      await new Promise(r => setTimeout(r, 260));
    }
  }

  const mapelNames = mapels.map(m => m.nama).join(', ');
  if (typeof logit === 'function') {
    logit(`Download Format Rapor Dinas (${mapelNames}) kelas ${kelas} semester ${sem}`);
  }
  toast(mapels.length === 1
    ? `Format Rapor Dinas (${mapels[0].nama}) berhasil diunduh.`
    : `${mapels.length} file Format Rapor Dinas berhasil diunduh.`);
}
