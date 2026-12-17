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
// POPUP & GENERATOR FORMAT IMPORT RAPOR DINAS (e-Rapor SD)
// Tab 1: Isi Template Nilai (f_nilai_*.xlsx) -> ID utuh, siap import
// Tab 2: Isi Template TP (f_tp_*.xlsx) -> ID utuh, siap import (max 100 char)
// Tab 3: Buat File Baru Nilai (untuk arsip / copy-paste manual)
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

function _rdNormText(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function _rdNormNisn(s) {
  const digits = String(s || '').replace(/\D/g, '');
  return digits.replace(/^0+/, '') || digits;
}

function _rdTingkatFromKelas(kelas) {
  const m = String(kelas || '').match(/\d+/);
  const n = m ? parseInt(m[0], 10) : 1;
  return Math.min(6, Math.max(1, Number.isFinite(n) ? n : 1));
}

function _rdFaseFromTingkat(tingkat) {
  if (tingkat <= 2) return 'A';
  if (tingkat <= 4) return 'B';
  return 'C';
}

function _rdTrimTp100(teks) {
  const clean = String(teks || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= 100) return { text: clean, trimmed: false };
  let cut = clean.slice(0, 100);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace >= 75) cut = cut.slice(0, lastSpace);
  return { text: cut.trim(), trimmed: true };
}

function _rdWordSim(a, b) {
  const na = _rdNormText(a), nb = _rdNormText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.85;
  const sa = new Set(na.split(' ').filter(w => w.length > 1));
  const sb = new Set(nb.split(' ').filter(w => w.length > 1));
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  sa.forEach(w => { if (sb.has(w)) inter++; });
  const union = new Set([...sa, ...sb]).size;
  return union ? inter / union : 0;
}

function _rdGuessMapelId(titleA1, fileName, mapels) {
  const rawTitle = String(titleA1 || '')
    .replace(/format\s+import\s+(nilai\s+rapor|tp)/i, '')
    .replace(/,\s*(kelas|jenjang).*$/i, '')
    .trim();
  const rawFile = String(fileName || '')
    .replace(/\.xlsx$/i, '')
    .replace(/\(\d+\)\s*$/g, '')
    .replace(/^f_nilai_\s*[^_]+_/i, '')
    .replace(/^f_tp_\s*/i, '')
    .replace(/_/g, ' ')
    .trim();

  let bestId = '', bestScore = 0;
  mapels.forEach(m => {
    const sc = Math.max(_rdWordSim(rawTitle, m.nama), _rdWordSim(rawFile, m.nama));
    if (sc > bestScore) { bestScore = sc; bestId = String(m.id); }
  });
  return bestScore >= 0.35 ? bestId : (mapels.length === 1 ? String(mapels[0].id) : '');
}

// ---------- PARSER & FILLER TEMPLATE NILAI (f_nilai_*.xlsx) ----------
function _rdParseTemplate(fileName, arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellFormula: true, cellStyles: true });
  const sheetName = wb.SheetNames.includes('Worksheet') ? 'Worksheet' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error(`File "${fileName}" tidak memiliki sheet yang valid.`);

  const getVal = (r, c) => {
    const cell = ws[XLSX.utils.encode_cell({ r, c })];
    return cell ? cell.v : null;
  };

  const titleA1 = String(getVal(0, 0) || '');
  const totalColsRaw = Number(getVal(0, 1));
  const lastRowRaw = Number(getVal(1, 1));
  const rombelId = String(getVal(1, 2) || '');
  const mapelDinasId = getVal(1, 3);

  let trColIdx = -1;
  if (Number.isFinite(totalColsRaw) && totalColsRaw >= 11) {
    trColIdx = totalColsRaw - 3;
  } else {
    for (let c = 7; c < 60; c++) {
      if (String(getVal(5, c) || '').trim().toUpperCase() === 'TR') { trColIdx = c; break; }
    }
  }
  if (trColIdx < 8) {
    throw new Error(`Format "${fileName}" tidak dikenali sebagai template Nilai e-Rapor Dinas (kolom TP/TR tidak ditemukan).`);
  }
  const firstTpColIdx = 7;
  const lastTpColIdx = trColIdx - 1;
  const opColIdx = trColIdx + 1;
  const valColIdx = trColIdx + 2;

  let lastRow1 = Number.isFinite(lastRowRaw) && lastRowRaw >= 7 ? lastRowRaw : 6;
  if (lastRow1 < 7) {
    for (let r = 6; r < 200; r++) {
      const no = getVal(r, 0), nama = getVal(r, 5);
      if (no == null && !nama) break;
      lastRow1 = r + 1;
    }
  }

  const tpCols = [];
  for (let c = firstTpColIdx; c <= lastTpColIdx; c++) {
    tpCols.push({
      colIdx: c,
      id: String(getVal(3, c) || ''),
      teks: String(getVal(4, c) || ''),
      kode: String(getVal(5, c) || `TP.${c - firstTpColIdx + 1}`)
    });
  }

  return {
    fileName, wb, sheetName, ws, titleA1, rombelId, mapelDinasId,
    firstTpColIdx, lastTpColIdx, trColIdx, opColIdx, valColIdx,
    lastRow1, studentCount: Math.max(0, lastRow1 - 6), tpCols
  };
}

function _rdFillTemplateWorkbook(parsed, siswaList, appTps, nilaiBySiswa, fallbackByOrder) {
  const { ws, firstTpColIdx, lastTpColIdx, trColIdx, opColIdx, valColIdx, lastRow1, tpCols } = parsed;

  const byNisnExact = new Map();
  const byNisnNorm = new Map();
  const byNama = new Map();
  siswaList.forEach(s => {
    const rawNisn = String(s.nisn || '').trim();
    if (rawNisn) {
      byNisnExact.set(rawNisn, s);
      const nn = _rdNormNisn(rawNisn);
      if (nn) byNisnNorm.set(nn, s);
    }
    const nm = _rdNormText(s.nama);
    if (nm) byNama.set(nm, s);
  });

  const tpColToAppId = new Array(tpCols.length).fill(null);
  const usedAppIdx = new Set();

  tpCols.forEach((tc, colPos) => {
    if (!tc.teks || !appTps.length) return;
    let bestIdx = -1, bestScore = 0;
    appTps.forEach((atp, idx) => {
      if (usedAppIdx.has(idx)) return;
      const sc = _rdWordSim(tc.teks, atp.teks);
      if (sc > bestScore) { bestScore = sc; bestIdx = idx; }
    });
    if (bestIdx !== -1 && bestScore >= 0.45) {
      tpColToAppId[colPos] = String(appTps[bestIdx].id);
      usedAppIdx.add(bestIdx);
    }
  });

  if (fallbackByOrder && appTps.length) {
    tpCols.forEach((_, colPos) => {
      if (tpColToAppId[colPos] != null) return;
      if (colPos < appTps.length && !usedAppIdx.has(colPos)) {
        tpColToAppId[colPos] = String(appTps[colPos].id);
        usedAppIdx.add(colPos);
      } else {
        const nextFree = appTps.findIndex((_, idx) => !usedAppIdx.has(idx));
        if (nextFree !== -1) {
          tpColToAppId[colPos] = String(appTps[nextFree].id);
          usedAppIdx.add(nextFree);
        }
      }
    });
  }

  const firstTpCol = _rdColLetter(firstTpColIdx);
  const lastTpCol = _rdColLetter(lastTpColIdx);
  const trCol = _rdColLetter(trColIdx);
  const opCol = _rdColLetter(opColIdx);

  let matched = 0, unmatched = 0;

  for (let r = 6; r < lastRow1; r++) {
    const rNum = r + 1;
    const nisnCell = ws[XLSX.utils.encode_cell({ r, c: 4 })];
    const namaCell = ws[XLSX.utils.encode_cell({ r, c: 5 })];
    const tplNisn = String(nisnCell ? nisnCell.v : '').trim();
    const tplNama = String(namaCell ? namaCell.v : '').trim();
    if (!tplNisn && !tplNama) continue;

    const student =
      (tplNisn && byNisnExact.get(tplNisn)) ||
      (tplNisn && byNisnNorm.get(_rdNormNisn(tplNisn))) ||
      (tplNama && byNama.get(_rdNormText(tplNama))) ||
      null;

    if (!student) { unmatched++; continue; }
    matched++;

    const rec = nilaiBySiswa[student.id] || null;
    const gRef = XLSX.utils.encode_cell({ r, c: 6 });
    const nilaiNum = rec && rec.nilai != null && rec.nilai !== '' ? Number(rec.nilai) : null;
    if (nilaiNum != null && !Number.isNaN(nilaiNum)) {
      ws[gRef] = { ...(ws[gRef] || {}), t: 'n', v: nilaiNum };
    } else {
      delete ws[gRef];
    }

    const capaiSet = new Set((rec?.tp_capai || []).map(String));
    const perluSet = new Set((rec?.tp_perlu || []).map(String));

    let countR = 0, countT = 0;
    tpCols.forEach((tc, colPos) => {
      const ref = XLSX.utils.encode_cell({ r, c: tc.colIdx });
      const appTpId = tpColToAppId[colPos];
      if (appTpId && capaiSet.has(appTpId)) {
        ws[ref] = { ...(ws[ref] || {}), t: 's', v: 'T' };
        countT++;
      } else if (appTpId && perluSet.has(appTpId)) {
        ws[ref] = { ...(ws[ref] || {}), t: 's', v: 'R' };
        countR++;
      } else {
        delete ws[ref];
      }
    });

    const trRef = XLSX.utils.encode_cell({ r, c: trColIdx });
    const opRef = XLSX.utils.encode_cell({ r, c: opColIdx });
    const valRef = XLSX.utils.encode_cell({ r, c: valColIdx });

    ws[trRef] = { ...(ws[trRef] || {}), t: 'n', f: `COUNTIF(${firstTpCol}${rNum}:${lastTpCol}${rNum},"R")`, v: countR };
    ws[opRef] = { ...(ws[opRef] || {}), t: 'n', f: `COUNTIF(${firstTpCol}${rNum}:${lastTpCol}${rNum},"T")`, v: countT };

    let statusVal = '';
    if (nilaiNum != null && !Number.isNaN(nilaiNum)) {
      if (nilaiNum === 100) {
        statusVal = countR > 0 ? 'Tidak Valid' : ((countR + countT) > 0 ? 'Valid' : 'Tidak Valid');
      } else {
        statusVal = countR === 0 ? 'Tidak Valid' : ((countR + countT) > 0 ? 'Valid' : 'Tidak Valid');
      }
    }
    ws[valRef] = {
      ...(ws[valRef] || {}),
      t: 's',
      f: `IF(G${rNum}="","",IF(G${rNum}=100,IF(${trCol}${rNum}>0,"Tidak Valid",IF((${trCol}${rNum}+${opCol}${rNum})>0,"Valid","Tidak Valid")),IF(${trCol}${rNum}=0,"Tidak Valid",IF((${trCol}${rNum}+${opCol}${rNum})>0,"Valid","Tidak Valid"))))`,
      v: statusVal
    };
  }

  return { matched, unmatched };
}

// ---------- PARSER & FILLER TEMPLATE TP (f_tp_*.xlsx) ----------
function _rdParseTpTemplate(fileName, arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellFormula: true, cellStyles: true });
  const sheetName = wb.SheetNames.includes('Worksheet') ? 'Worksheet' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error(`File "${fileName}" tidak memiliki sheet yang valid.`);

  const getVal = (r, c) => {
    const cell = ws[XLSX.utils.encode_cell({ r, c })];
    return cell ? cell.v : null;
  };

  const titleA1 = String(getVal(0, 0) || '');
  const mapelDinasId = getVal(1, 2); // C2
  const jenjang = String(getVal(1, 3) || 'SD'); // D2
  const hNo = String(getVal(2, 0) || '').trim().toUpperCase();
  const hTingkat = String(getVal(2, 1) || '').trim().toUpperCase();
  const hTp = String(getVal(2, 4) || '').trim().toUpperCase();

  if (!(hNo === 'NO' && (hTingkat === 'TINGKAT' || hTp.includes('TUJUAN PEMBELAJARAN') || /FORMAT\s+IMPORT\s+TP/i.test(titleA1)))) {
    throw new Error(`Format "${fileName}" tidak dikenali sebagai template TP e-Rapor Dinas (harus file f_tp_*.xlsx).`);
  }

  // Hitung kapasitas baris template (default 100 baris: row 4..103)
  let maxSlots = 100;
  for (let r = 3; r < 500; r++) {
    const no = getVal(r, 0);
    if (no == null || no === '') {
      if (r > 3) maxSlots = r - 3;
      break;
    }
    maxSlots = r - 2;
  }

  return { fileName, wb, sheetName, ws, titleA1, mapelDinasId, jenjang, maxSlots: Math.max(100, maxSlots) };
}

function _rdFillTpWorkbook(parsed, tpRows, autoTrim100) {
  const { ws, maxSlots } = parsed;
  let filled = 0, trimmedCount = 0, skippedOverflow = 0;

  const usable = tpRows.slice(0, maxSlots);
  if (tpRows.length > maxSlots) skippedOverflow = tpRows.length - maxSlots;

  for (let i = 0; i < maxSlots; i++) {
    const r = 3 + i; // Row 4 (0-indexed r=3)
    const aRef = XLSX.utils.encode_cell({ r, c: 0 });
    const bRef = XLSX.utils.encode_cell({ r, c: 1 });
    const cRef = XLSX.utils.encode_cell({ r, c: 2 });
    const dRef = XLSX.utils.encode_cell({ r, c: 3 });
    const eRef = XLSX.utils.encode_cell({ r, c: 4 });

    if (!ws[aRef]) ws[aRef] = { t: 'n', v: i + 1 };

    if (i < usable.length) {
      const item = usable[i];
      const tingkat = _rdTingkatFromKelas(item.kelas);
      const fase = _rdFaseFromTingkat(tingkat);
      const semNum = +item.semester || 1;
      let teks = String(item.teks || '').replace(/\s+/g, ' ').trim();
      if (autoTrim100) {
        const res = _rdTrimTp100(teks);
        teks = res.text;
        if (res.trimmed) trimmedCount++;
      }

      ws[bRef] = { ...(ws[bRef] || {}), t: 'n', v: tingkat };
      ws[cRef] = { ...(ws[cRef] || {}), t: 's', v: fase };
      ws[dRef] = { ...(ws[dRef] || {}), t: 'n', v: semNum };
      ws[eRef] = { ...(ws[eRef] || {}), t: 's', v: teks };
      filled++;
    } else {
      delete ws[bRef];
      delete ws[cRef];
      delete ws[dRef];
      delete ws[eRef];
    }
  }

  return { filled, trimmedCount, skippedOverflow };
}

// ---------- HELPER BUAT FILE BARU NILAI (COPY-PASTE) ----------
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
  const totalCols = 10 + tpCount;
  const lastStudentRow = 6 + siswa.length;

  const firstTpColIdx = 7;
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
  const r1 = new Array(totalCols).fill(null);
  r1[0] = `FORMAT IMPORT NILAI RAPOR ${String(mapel.nama || '').toUpperCase()}, KELAS  ${kelas} `;
  r1[1] = totalCols;
  aoa.push(r1);

  const r2 = new Array(totalCols).fill(null);
  r2[1] = lastStudentRow;
  r2[2] = String(mapel.id || '');
  r2[3] = +sem;
  aoa.push(r2);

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

  const r4 = new Array(totalCols).fill(null);
  tpIds.forEach((id, i) => { r4[firstTpColIdx + i] = id; });
  aoa.push(r4);

  const r5 = new Array(totalCols).fill(null);
  tpTeks.forEach((tx, i) => { r5[firstTpColIdx + i] = tx; });
  aoa.push(r5);

  const r6 = new Array(totalCols).fill(null);
  tpCodes.forEach((cd, i) => { r6[firstTpColIdx + i] = cd; });
  r6[trColIdx] = 'TR';
  r6[opColIdx] = 'OP';
  r6[valColIdx] = 'NILAI';
  aoa.push(r6);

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

  aoa.push([]);
  aoa.push(['KETERANGAN :']);
  if (tpList.length) {
    tpList.forEach((tp, i) => { aoa.push([` > ${tpCodes[i]} : ${tp.teks || ''}`]); });
  } else {
    aoa.push([' > Belum ada Tujuan Pembelajaran (TP) yang diinput untuk mata pelajaran ini.']);
  }
  aoa.push(['Catatan Validasi:']);
  aoa.push([' > Jika Nilai Rapor Siswa kurang dari 100, silahkah dipilih Tujuan Pembelajaran mana saja yang masih perlu peningkatan (minimal 1)']);
  aoa.push([' > Selain memilih Tujuan Pembelajaran yang masih perlu peningkatan, pilih juga Tujuan Pembelajaran yang mana saja sudah dicapai dengan sangat optimal (minimal 1)']);
  aoa.push([' > Tidak mesti semua Tujuan Pembelajaran yarus dipilih, minimal pilih satu yang paling optimal dan satu yang paling minimal']);
  aoa.push([' > Pahami Konsep Pembelajaran dan Asesmen sebagaimana telah dimuat pada Buku Panduan PPA agar tidak keliru dalam memahami format nilai rapor ini.']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  siswa.forEach((s, idx) => {
    const ref = XLSX.utils.encode_cell({ r: 6 + idx, c: 4 });
    if (ws[ref]) { ws[ref].t = 's'; ws[ref].v = String(s.nisn || ''); }
  });

  const merges = [
    { s: { r: 2, c: 0 }, e: { r: 5, c: 0 } },
    { s: { r: 2, c: 1 }, e: { r: 5, c: 1 } },
    { s: { r: 2, c: 2 }, e: { r: 5, c: 2 } },
    { s: { r: 2, c: 3 }, e: { r: 5, c: 3 } },
    { s: { r: 2, c: 4 }, e: { r: 5, c: 4 } },
    { s: { r: 2, c: 5 }, e: { r: 5, c: 5 } },
    { s: { r: 2, c: 6 }, e: { r: 5, c: 6 } },
    { s: { r: 2, c: trColIdx }, e: { r: 2, c: valColIdx } }
  ];
  if (tpCount > 1) merges.push({ s: { r: 2, c: firstTpColIdx }, e: { r: 2, c: lastTpColIdx } });
  ws['!merges'] = merges;

  ws['!cols'] = [
    { wch: 5 }, { hidden: true }, { hidden: true }, { hidden: true },
    { wch: 14 }, { wch: 40 }, { wch: 18 },
    ...Array.from({ length: tpCount }, () => ({ wch: 10 })),
    { hidden: true }, { hidden: true }, { wch: 15 }
  ];
  ws['!rows'] = [{ hpt: 18.5 }, {}, { hpt: 25 }, { hidden: true }, { hidden: true }, {}];
  return ws;
}

// ---------- MODAL UTAMA FORMAT RAPOR DINAS (3 TAB) ----------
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
    <div style="background:#fff;border-radius:14px;max-width:560px;width:100%;padding:20px 22px;box-shadow:0 20px 50px rgba(0,0,0,.22);font-family:Poppins,sans-serif;max-height:92vh;display:flex;flex-direction:column">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <h3 style="margin:0;font-size:16px;color:var(--pink,#db2777)">Format Import Rapor Dinas</h3>
        <button type="button" id="rd-opt-x" style="border:0;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:#64748b">&times;</button>
      </div>
      <p style="margin:0 0 12px;font-size:12px;color:#64748b">
        Kelas ${esc(kelas)} &bull; Semester ${esc(semText)} &bull; TA ${esc(tahun || '')}
      </p>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;margin-bottom:14px;background:#f8fafc;padding:4px;border-radius:10px;border:1px solid #e2e8f0">
        <button type="button" id="rd-tab-tpl" style="border:0;border-radius:8px;padding:8px 6px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Isi Template Nilai</button>
        <button type="button" id="rd-tab-tp" style="border:0;border-radius:8px;padding:8px 6px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Isi Template TP</button>
        <button type="button" id="rd-tab-raw" style="border:0;border-radius:8px;padding:8px 6px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">File Baru (Arsip)</button>
      </div>

      <!-- PANEL 1: ISI TEMPLATE NILAI E-RAPOR -->
      <div id="rd-panel-tpl" style="display:flex;flex-direction:column;min-height:0;flex:1">
        <div style="background:#fdf2f8;border:1px solid #fbcfe8;border-radius:10px;padding:10px 12px;font-size:12px;color:#831843;margin-bottom:12px;line-height:1.45">
          <b>Siap Import Nilai:</b> Unggah template kosong <code>f_nilai_*.xlsx</code> dari e-Rapor Dinas. ID Kelas, Mapel, Siswa, dan TP tetap utuh; nilai &amp; ceklis TP (<b>T</b>/<b>R</b>) terisi otomatis.
        </div>

        <label style="display:block;border:1.5px dashed var(--pink,#db2777);border-radius:10px;padding:14px;text-align:center;cursor:pointer;background:rgba(219,39,119,.03);margin-bottom:12px">
          <input type="file" id="rd-tpl-input" accept=".xlsx" multiple style="display:none">
          <b style="display:block;font-size:13px;color:var(--pink,#db2777)">Pilih File Template Nilai (f_nilai_*.xlsx)</b>
          <small style="color:#64748b;font-size:11.5px">Bisa pilih 1 file atau banyak mata pelajaran sekaligus</small>
        </label>

        <div id="rd-tpl-list" style="overflow-y:auto;max-height:210px;display:grid;gap:8px;margin-bottom:12px"></div>

        <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#334155;margin-bottom:14px;cursor:pointer">
          <input type="checkbox" id="rd-tpl-fallback" checked style="margin-top:2px;accent-color:var(--pink,#db2777)">
          <span>Jika redaksi TP di template sedikit berbeda dengan aplikasi, cocokkan sisanya berdasarkan urutan TP (TP ke-1, ke-2, dst.).</span>
        </label>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:auto">
          <button type="button" class="btn ghost rd-cancel">Batal</button>
          <button type="button" id="rd-tpl-go" class="btn" disabled style="opacity:.55">Isi &amp; Download Nilai</button>
        </div>
      </div>

      <!-- PANEL 2: ISI TEMPLATE TP E-RAPOR -->
      <div id="rd-panel-tp" style="display:none;flex-direction:column;min-height:0;flex:1">
        <div style="background:#fdf2f8;border:1px solid #fbcfe8;border-radius:10px;padding:10px 12px;font-size:12px;color:#831843;margin-bottom:12px;line-height:1.45">
          <b>Siap Import TP:</b> Unggah template kosong <code>f_tp_*.xlsx</code> dari e-Rapor Dinas. ID Mapel Dinas (<code>C2</code>) &amp; Jenjang (<code>D2</code>) tetap utuh; kolom <b>TINGKAT</b>, <b>FASE</b> (A/B/C), <b>SEMESTER</b>, dan <b>TUJUAN PEMBELAJARAN</b> terisi otomatis.
        </div>

        <label style="display:block;border:1.5px dashed var(--pink,#db2777);border-radius:10px;padding:14px;text-align:center;cursor:pointer;background:rgba(219,39,119,.03);margin-bottom:12px">
          <input type="file" id="rd-tp-input" accept=".xlsx" multiple style="display:none">
          <b style="display:block;font-size:13px;color:var(--pink,#db2777)">Pilih File Template TP (f_tp_*.xlsx)</b>
          <small style="color:#64748b;font-size:11.5px">Bisa pilih 1 file atau banyak mata pelajaran sekaligus</small>
        </label>

        <div id="rd-tp-list" style="overflow-y:auto;max-height:175px;display:grid;gap:8px;margin-bottom:10px"></div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
          <div style="border:1px solid #e2e8f0;border-radius:9px;padding:8px 10px;font-size:12px">
            <div style="font-weight:600;color:#334155;margin-bottom:5px">Cakupan Kelas</div>
            <label style="display:flex;align-items:center;gap:6px;margin-bottom:4px;cursor:pointer">
              <input type="radio" name="rd_tp_kls" value="current" checked style="accent-color:var(--pink,#db2777)">
              <span>Kelas ${esc(kelas)} saja</span>
            </label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
              <input type="radio" name="rd_tp_kls" value="all" style="accent-color:var(--pink,#db2777)">
              <span>Semua Kelas (1–6)</span>
            </label>
          </div>
          <div style="border:1px solid #e2e8f0;border-radius:9px;padding:8px 10px;font-size:12px">
            <div style="font-weight:600;color:#334155;margin-bottom:5px">Cakupan Semester</div>
            <label style="display:flex;align-items:center;gap:6px;margin-bottom:4px;cursor:pointer">
              <input type="radio" name="rd_tp_sem" value="current" checked style="accent-color:var(--pink,#db2777)">
              <span>Semester ${esc(sem)} saja</span>
            </label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
              <input type="radio" name="rd_tp_sem" value="all" style="accent-color:var(--pink,#db2777)">
              <span>Semester 1 &amp; 2</span>
            </label>
          </div>
        </div>

        <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#334155;margin-bottom:14px;cursor:pointer">
          <input type="checkbox" id="rd-tp-trim" checked style="margin-top:2px;accent-color:var(--pink,#db2777)">
          <span>Otomatis potong TP yang melebihi 100 karakter agar lolos validasi e-Rapor Dinas.</span>
        </label>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:auto">
          <button type="button" class="btn ghost rd-cancel">Batal</button>
          <button type="button" id="rd-tp-go" class="btn" disabled style="opacity:.55">Isi &amp; Download TP</button>
        </div>
      </div>

      <!-- PANEL 3: BUAT FILE BARU (ARSIP / COPY-PASTE) -->
      <div id="rd-panel-raw" style="display:none;flex-direction:column;min-height:0;flex:1">
        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:9px 11px;font-size:11.5px;color:#92400e;margin-bottom:10px;line-height:1.45">
          <b>Catatan:</b> File baru tidak memiliki ID internal e-Rapor Dinas sehingga digunakan untuk arsip atau copy-paste manual. Untuk langsung import, gunakan tab <b>Isi Template Nilai</b> atau <b>Isi Template TP</b>.
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px">
          <span id="rd-count" style="font-size:12.5px;font-weight:600;color:#334155"></span>
          <div style="display:flex;gap:10px">
            <button type="button" id="rd-all" style="border:0;background:transparent;color:var(--pink,#db2777);font-size:12px;font-weight:600;cursor:pointer;padding:0">Pilih Semua</button>
            <button type="button" id="rd-none" style="border:0;background:transparent;color:#64748b;font-size:12px;font-weight:600;cursor:pointer;padding:0">Kosongkan</button>
          </div>
        </div>

        <div id="rd-list" style="overflow-y:auto;max-height:190px;border:1.5px solid #e2e8f0;border-radius:10px;padding:6px;display:grid;gap:4px;margin-bottom:12px">
          ${mapels.map(m => `
            <label class="rd-item" style="display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:8px;cursor:pointer;font-size:13px">
              <input type="checkbox" class="rd-cb" value="${esc(m.id)}" ${defSet.has(String(m.id)) ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--pink,#db2777);cursor:pointer">
              <span style="flex:1;color:#1e293b">${esc(m.nama)}</span>
            </label>
          `).join('')}
        </div>

        <div id="rd-mode-box" style="margin-bottom:14px;display:none">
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
          <button type="button" class="btn ghost rd-cancel">Batal</button>
          <button type="button" id="rd-opt-go" class="btn">Download File Baru</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  // Tab switching
  const tabs = {
    tpl: { btn: wrap.querySelector('#rd-tab-tpl'), panel: wrap.querySelector('#rd-panel-tpl') },
    tp:  { btn: wrap.querySelector('#rd-tab-tp'),  panel: wrap.querySelector('#rd-panel-tp') },
    raw: { btn: wrap.querySelector('#rd-tab-raw'), panel: wrap.querySelector('#rd-panel-raw') }
  };
  const setTab = active => {
    Object.entries(tabs).forEach(([k, obj]) => {
      const on = k === active;
      obj.panel.style.display = on ? 'flex' : 'none';
      obj.btn.style.background = on ? 'var(--pink,#db2777)' : 'transparent';
      obj.btn.style.color = on ? '#fff' : '#475569';
    });
  };
  setTab('tpl');
  Object.keys(tabs).forEach(k => { tabs[k].btn.onclick = () => setTab(k); });

  const close = () => {
    document.removeEventListener('keydown', onEsc);
    wrap.remove();
  };
  const onEsc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onEsc);
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  wrap.querySelector('#rd-opt-x').onclick = close;
  wrap.querySelectorAll('.rd-cancel').forEach(b => { b.onclick = close; });

  // ===== PANEL 1 LOGIC: ISI TEMPLATE NILAI =====
  const tplInput = wrap.querySelector('#rd-tpl-input');
  const tplListEl = wrap.querySelector('#rd-tpl-list');
  const tplGoBtn = wrap.querySelector('#rd-tpl-go');
  let parsedItems = [];

  const syncTplBtn = () => {
    const ready = parsedItems.length > 0 && parsedItems.every(it => !!it.mapelId);
    tplGoBtn.disabled = !ready;
    tplGoBtn.style.opacity = ready ? '1' : '.55';
  };

  const renderTplList = () => {
    if (!parsedItems.length) { tplListEl.innerHTML = ''; syncTplBtn(); return; }
    tplListEl.innerHTML = parsedItems.map((it, idx) => `
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:9px 11px;background:#f8fafc">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
          <div style="min-width:0">
            <div style="font-size:12.5px;font-weight:600;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(it.parsed.fileName)}">${esc(it.parsed.fileName)}</div>
            <div style="font-size:11px;color:#64748b">${it.parsed.studentCount} siswa &bull; ${it.parsed.tpCols.length} kolom TP &bull; ID Mapel: ${esc(it.parsed.mapelDinasId ?? '-')}</div>
          </div>
          <button type="button" data-rm="${idx}" style="border:0;background:transparent;color:#ef4444;font-size:16px;cursor:pointer;line-height:1" title="Hapus">&times;</button>
        </div>
        <select data-idx="${idx}" class="rd-tpl-mapel" style="width:100%;font-size:12.5px;padding:6px 8px;border:1px solid ${it.mapelId ? '#cbd5e1' : '#f59e0b'};border-radius:7px;background:#fff">
          <option value="">-- Pilih Mata Pelajaran Aplikasi --</option>
          ${mapels.map(m => `<option value="${esc(m.id)}" ${String(m.id) === String(it.mapelId) ? 'selected' : ''}>${esc(m.nama)}</option>`).join('')}
        </select>
      </div>
    `).join('');

    tplListEl.querySelectorAll('.rd-tpl-mapel').forEach(sel => {
      sel.onchange = () => {
        parsedItems[+sel.dataset.idx].mapelId = sel.value;
        sel.style.borderColor = sel.value ? '#cbd5e1' : '#f59e0b';
        syncTplBtn();
      };
    });
    tplListEl.querySelectorAll('[data-rm]').forEach(btn => {
      btn.onclick = () => { parsedItems.splice(+btn.dataset.rm, 1); renderTplList(); };
    });
    syncTplBtn();
  };

  tplInput.onchange = async () => {
    const files = [...(tplInput.files || [])];
    if (!files.length) return;
    for (const f of files) {
      try {
        const buf = await f.arrayBuffer();
        const parsed = _rdParseTemplate(f.name, buf);
        const guessed = _rdGuessMapelId(parsed.titleA1, f.name, mapels);
        parsedItems.push({ parsed, mapelId: guessed });
      } catch (e) {
        toast(e.message || `Gagal membaca ${f.name}`, 1);
      }
    }
    tplInput.value = '';
    renderTplList();
  };

  tplGoBtn.onclick = async () => {
    if (!parsedItems.length || !parsedItems.every(it => it.mapelId)) {
      toast('Pastikan setiap template sudah dipasangkan dengan Mata Pelajaran.', 1);
      return;
    }
    const fallbackByOrder = !!wrap.querySelector('#rd-tpl-fallback')?.checked;
    tplGoBtn.disabled = true;
    tplGoBtn.textContent = 'Mengisi template…';
    try {
      const ta = tahun || CFG.tahun_ajaran;
      const chosenIds = [...new Set(parsedItems.map(it => it.mapelId))];
      const [siswaRes, nilaiList, tpRes] = await Promise.all([
        siswa && siswa.length
          ? Promise.resolve({ data: siswa, error: null })
          : sb.from('siswa').select('id,nama,nisn,nis').eq('kelas', kelas).order('nama'),
        all(() => sb.from('nilai').select('siswa_id,mapel_id,nilai,tp_capai,tp_perlu').in('mapel_id', chosenIds).eq('tahun', ta).eq('semester', sem)),
        sb.from('tp').select('id,mapel_id,teks').in('mapel_id', chosenIds).eq('semester', sem).order('id')
      ]);

      const S = chk(siswaRes);
      const tpByMapel = {};
      chk(tpRes).forEach(t => { (tpByMapel[String(t.mapel_id)] ??= []).push(t); });
      const nilaiByMapel = {};
      nilaiList.forEach(n => { (nilaiByMapel[String(n.mapel_id)] ??= {})[n.siswa_id] = n; });

      let totalMatched = 0, totalUnmatched = 0;
      for (let i = 0; i < parsedItems.length; i++) {
        const { parsed, mapelId } = parsedItems[i];
        const res = _rdFillTemplateWorkbook(parsed, S, tpByMapel[String(mapelId)] || [], nilaiByMapel[String(mapelId)] || {}, fallbackByOrder);
        totalMatched += res.matched;
        totalUnmatched += res.unmatched;
        const outName = parsed.fileName.replace(/\.xlsx$/i, '') + '_siap_import.xlsx';
        XLSX.writeFile(parsed.wb, outName);
        if (i < parsedItems.length - 1) await new Promise(r => setTimeout(r, 260));
      }

      if (typeof logit === 'function') logit(`Isi Template Nilai Rapor Dinas (${parsedItems.length} file) kelas ${kelas} semester ${sem}`);
      toast(totalUnmatched > 0
        ? `Selesai! ${totalMatched} siswa terisi (${totalUnmatched} tidak cocok NISN/nama).`
        : `Berhasil! ${parsedItems.length} file nilai siap import (${totalMatched} siswa terisi).`);
      close();
    } catch (e) {
      fail(e);
      tplGoBtn.disabled = false;
      tplGoBtn.textContent = 'Isi & Download Nilai';
    }
  };

  // ===== PANEL 2 LOGIC: ISI TEMPLATE TP =====
  const tpInput = wrap.querySelector('#rd-tp-input');
  const tpListEl = wrap.querySelector('#rd-tp-list');
  const tpGoBtn = wrap.querySelector('#rd-tp-go');
  let parsedTpItems = [];

  const syncTpBtn = () => {
    const ready = parsedTpItems.length > 0 && parsedTpItems.every(it => !!it.mapelId);
    tpGoBtn.disabled = !ready;
    tpGoBtn.style.opacity = ready ? '1' : '.55';
  };

  const renderTpList = () => {
    if (!parsedTpItems.length) { tpListEl.innerHTML = ''; syncTpBtn(); return; }
    tpListEl.innerHTML = parsedTpItems.map((it, idx) => `
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:9px 11px;background:#f8fafc">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
          <div style="min-width:0">
            <div style="font-size:12.5px;font-weight:600;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(it.parsed.fileName)}">${esc(it.parsed.fileName)}</div>
            <div style="font-size:11px;color:#64748b">ID Mapel Dinas: ${esc(it.parsed.mapelDinasId ?? '-')} &bull; Jenjang: ${esc(it.parsed.jenjang)} &bull; Kapasitas: ${it.parsed.maxSlots} TP</div>
          </div>
          <button type="button" data-tprm="${idx}" style="border:0;background:transparent;color:#ef4444;font-size:16px;cursor:pointer;line-height:1" title="Hapus">&times;</button>
        </div>
        <select data-tpidx="${idx}" class="rd-tp-mapel" style="width:100%;font-size:12.5px;padding:6px 8px;border:1px solid ${it.mapelId ? '#cbd5e1' : '#f59e0b'};border-radius:7px;background:#fff">
          <option value="">-- Pilih Mata Pelajaran Aplikasi --</option>
          ${mapels.map(m => `<option value="${esc(m.id)}" ${String(m.id) === String(it.mapelId) ? 'selected' : ''}>${esc(m.nama)}</option>`).join('')}
        </select>
      </div>
    `).join('');

    tpListEl.querySelectorAll('.rd-tp-mapel').forEach(sel => {
      sel.onchange = () => {
        parsedTpItems[+sel.dataset.tpidx].mapelId = sel.value;
        sel.style.borderColor = sel.value ? '#cbd5e1' : '#f59e0b';
        syncTpBtn();
      };
    });
    tpListEl.querySelectorAll('[data-tprm]').forEach(btn => {
      btn.onclick = () => { parsedTpItems.splice(+btn.dataset.tprm, 1); renderTpList(); };
    });
    syncTpBtn();
  };

  tpInput.onchange = async () => {
    const files = [...(tpInput.files || [])];
    if (!files.length) return;
    for (const f of files) {
      try {
        const buf = await f.arrayBuffer();
        const parsed = _rdParseTpTemplate(f.name, buf);
        const guessed = _rdGuessMapelId(parsed.titleA1, f.name, mapels);
        parsedTpItems.push({ parsed, mapelId: guessed });
      } catch (e) {
        toast(e.message || `Gagal membaca ${f.name}`, 1);
      }
    }
    tpInput.value = '';
    renderTpList();
  };

  tpGoBtn.onclick = async () => {
    if (!parsedTpItems.length || !parsedTpItems.every(it => it.mapelId)) {
      toast('Pastikan setiap template TP sudah dipasangkan dengan Mata Pelajaran.', 1);
      return;
    }
    const klsScope = wrap.querySelector('input[name="rd_tp_kls"]:checked')?.value || 'current';
    const semScope = wrap.querySelector('input[name="rd_tp_sem"]:checked')?.value || 'current';
    const autoTrim = !!wrap.querySelector('#rd-tp-trim')?.checked;

    tpGoBtn.disabled = true;
    tpGoBtn.textContent = 'Mengisi template TP…';
    try {
      const mapelById = new Map(mapels.map(m => [String(m.id), m]));
      let allMapelRows = mapels.map(m => ({ ...m, kelas: m.kelas ?? kelas }));

      if (klsScope === 'all') {
        const q = (typeof ME !== 'undefined' && ME && ME.role !== 'admin')
          ? sb.from('mapel').select('id,nama,kelas,guru_id').eq('guru_id', ME.id)
          : sb.from('mapel').select('id,nama,kelas,guru_id');
        const fetched = chk(await q);
        if (fetched && fetched.length) allMapelRows = fetched;
      }

      // Kumpulkan semua mapel_id target untuk seluruh template yang diunggah
      const targetMapelsByItem = parsedTpItems.map(it => {
        const chosen = mapelById.get(String(it.mapelId));
        if (klsScope === 'all' && chosen) {
          const normTarget = _rdNormText(chosen.nama);
          const sameName = allMapelRows.filter(m => _rdNormText(m.nama) === normTarget);
          if (sameName.length) return sameName;
        }
        return chosen ? [{ ...chosen, kelas: chosen.kelas ?? kelas }] : [];
      });

      const allTargetIds = [...new Set(targetMapelsByItem.flat().map(m => m.id))];
      if (!allTargetIds.length) {
        toast('Mata pelajaran tidak ditemukan.', 1);
        tpGoBtn.disabled = false;
        tpGoBtn.textContent = 'Isi & Download TP';
        return;
      }

      let tpQuery = sb.from('tp').select('id,mapel_id,semester,teks').in('mapel_id', allTargetIds);
      if (semScope === 'current') tpQuery = tpQuery.eq('semester', sem);
      const tpRowsAll = chk(await tpQuery.order('semester').order('id'));

      const tpByMapelId = {};
      tpRowsAll.forEach(t => { (tpByMapelId[String(t.mapel_id)] ??= []).push(t); });

      let totalFilled = 0, totalTrimmed = 0, totalOverflow = 0;
      for (let i = 0; i < parsedTpItems.length; i++) {
        const { parsed } = parsedTpItems[i];
        const mList = [...targetMapelsByItem[i]].sort((a, b) => _rdTingkatFromKelas(a.kelas) - _rdTingkatFromKelas(b.kelas));

        const seen = new Set();
        const combinedTps = [];
        mList.forEach(m => {
          const klsVal = m.kelas ?? kelas;
          const tingkat = _rdTingkatFromKelas(klsVal);
          const list = tpByMapelId[String(m.id)] || [];
          list.forEach(t => {
            const key = `${tingkat}|${t.semester}|${_rdNormText(t.teks)}`;
            if (!t.teks || seen.has(key)) return;
            seen.add(key);
            combinedTps.push({ kelas: klsVal, semester: t.semester, teks: t.teks });
          });
        });

        combinedTps.sort((a, b) =>
          (_rdTingkatFromKelas(a.kelas) - _rdTingkatFromKelas(b.kelas)) ||
          ((+a.semester || 1) - (+b.semester || 1))
        );

        const res = _rdFillTpWorkbook(parsed, combinedTps, autoTrim);
        totalFilled += res.filled;
        totalTrimmed += res.trimmedCount;
        totalOverflow += res.skippedOverflow;

        const outName = parsed.fileName.replace(/\.xlsx$/i, '') + '_siap_import.xlsx';
        XLSX.writeFile(parsed.wb, outName);
        if (i < parsedTpItems.length - 1) await new Promise(r => setTimeout(r, 260));
      }

      if (typeof logit === 'function') logit(`Isi Template TP Rapor Dinas (${parsedTpItems.length} file, ${totalFilled} TP)`);
      const extra = [];
      if (totalTrimmed > 0) extra.push(`${totalTrimmed} TP dipotong ke maks 100 karakter`);
      if (totalOverflow > 0) extra.push(`${totalOverflow} TP melewati batas 100 baris`);
      toast(totalFilled === 0
        ? 'File diunduh, tetapi belum ada data TP yang ditemukan untuk cakupan yang dipilih.'
        : `Berhasil! ${parsedTpItems.length} file TP siap import (${totalFilled} TP terisi${extra.length ? '; ' + extra.join(', ') : ''}).`,
        totalFilled === 0 ? 1 : 0);
      close();
    } catch (e) {
      fail(e);
      tpGoBtn.disabled = false;
      tpGoBtn.textContent = 'Isi & Download TP';
    }
  };

  // ===== PANEL 3 LOGIC: BUAT FILE BARU =====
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
      goBtn.textContent = 'Download File Baru';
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
    if (typeof logit === 'function') logit(`Download Format Rapor Dinas (gabungan ${mapels.length} mapel) kelas ${kelas} semester ${sem}`);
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
    if (i < mapels.length - 1) await new Promise(r => setTimeout(r, 260));
  }

  const mapelNames = mapels.map(m => m.nama).join(', ');
  if (typeof logit === 'function') logit(`Download Format Rapor Dinas (${mapelNames}) kelas ${kelas} semester ${sem}`);
  toast(mapels.length === 1
    ? `Format Rapor Dinas (${mapels[0].nama}) berhasil diunduh.`
    : `${mapels.length} file Format Rapor Dinas berhasil diunduh.`);
}
