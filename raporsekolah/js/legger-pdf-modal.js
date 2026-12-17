// Shared Popup Pengaturan PDF (A4/F4 + Dipaskan 1 Halaman / Normal) & Auto-Fit Helper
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

  let pref = { paper: 'f4', fitOnePage: true };
  try {
    const saved = JSON.parse(localStorage.getItem('legger_pdf_pref'));
    if (saved) pref = { ...pref, ...saved };
  } catch (e) {}

  const wrap = document.createElement('div');
  wrap.id = 'pdf-opt-modal';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.48);display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(2px)';
  wrap.innerHTML = `
    <div style="background:#fff;border-radius:14px;max-width:440px;width:100%;padding:20px 22px;box-shadow:0 20px 50px rgba(0,0,0,.22);font-family:Poppins,sans-serif">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <h3 style="margin:0;font-size:16px;color:var(--pink,#db2777)">Pengaturan Download PDF</h3>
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

      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" id="pdf-opt-cancel" class="btn ghost">Batal</button>
        <button type="button" id="pdf-opt-go" class="btn">Download PDF</button>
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
  wrap.querySelector('#pdf-opt-go').onclick = () => {
    const paper = wrap.querySelector('input[name="pdf_paper"]:checked')?.value || 'f4';
    const fitOnePage = wrap.querySelector('input[name="pdf_scale"]:checked')?.value === 'fit';
    try { localStorage.setItem('legger_pdf_pref', JSON.stringify({ paper, fitOnePage })); } catch (e) {}
    close();
    onConfirm({
      paper,
      format: paper === 'a4' ? [210, 297] : [215, 330],
      fitOnePage
    });
  };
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
