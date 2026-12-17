// Cetak rapor sekolah (tanpa baris peringkat + pengaturan margin cetak)
let R, KL = '';
// "1" -> "1 (Satu)", "3A" -> "3 (Tiga) A"
const ANGKA = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas', 'Dua Belas'];
function kelasTeks(k) {
  const m = String(k || '').trim().match(/^(\d+)\s*(.*)$/); if (!m) return k || '';
  const n = +m[1]; return `${n} (${ANGKA[n] || n})${m[2] ? ' ' + m[2] : ''}`;
}
const kelas6 = k => parseInt(k) == 6;
const BLANK = '<span class="bl"></span>';

// Pengaturan margin & ukuran kertas cetak (disimpan otomatis di browser)
const MARGIN_KEY = 'rapor_print_margin_v1';
const KERTAS = {
  F4: { nama: 'F4 (215 x 330 mm)', w: 215, h: 330 },
  A4: { nama: 'A4 (210 x 297 mm)', w: 210, h: 297 }
};
const MARGIN_DEF = { kertas: 'F4', top: 10, right: 10, bottom: 10, left: 10 };

function loadMargin() {
  try {
    const raw = JSON.parse(localStorage.getItem(MARGIN_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const clamp = (v, def) => {
        const n = parseFloat(v);
        return Number.isFinite(n) ? Math.min(50, Math.max(0, n)) : def;
      };
      return {
        kertas: KERTAS[raw.kertas] ? raw.kertas : MARGIN_DEF.kertas,
        top: clamp(raw.top, MARGIN_DEF.top),
        right: clamp(raw.right, MARGIN_DEF.right),
        bottom: clamp(raw.bottom, MARGIN_DEF.bottom),
        left: clamp(raw.left, MARGIN_DEF.left)
      };
    }
  } catch (e) {}
  return { ...MARGIN_DEF };
}
let MG = loadMargin();

function saveMargin() {
  try { localStorage.setItem(MARGIN_KEY, JSON.stringify(MG)); } catch (e) {}
}

function setMargin(key, val) {
  if (key === 'kertas') {
    MG.kertas = KERTAS[val] ? val : 'F4';
  } else {
    const n = parseFloat(val);
    MG[key] = Number.isFinite(n) ? Math.min(50, Math.max(0, n)) : 0;
  }
  saveMargin();
}

function resetMargin() {
  MG = { ...MARGIN_DEF };
  saveMargin();
  const el = id => document.getElementById(id);
  if (el('mg-kertas')) el('mg-kertas').value = MG.kertas;
  if (el('mg-top')) el('mg-top').value = MG.top;
  if (el('mg-bottom')) el('mg-bottom').value = MG.bottom;
  if (el('mg-left')) el('mg-left').value = MG.left;
  if (el('mg-right')) el('mg-right').value = MG.right;
  toast('Margin dikembalikan ke pengaturan default (10 mm, F4).');
}

function applyPageMargin() {
  const k = KERTAS[MG.kertas] || KERTAS.F4;
  let st = document.getElementById('rapor-page-margin');
  if (!st) {
    st = document.createElement('style');
    st.id = 'rapor-page-margin';
    document.head.appendChild(st);
  }
  st.textContent = `@media print { @page { size: ${k.w}mm ${k.h}mm; margin: ${MG.top}mm ${MG.right}mm ${MG.bottom}mm ${MG.left}mm; } }`;
  const usableW = Math.max(100, k.w - MG.left - MG.right);
  const usableH = Math.max(140, k.h - MG.top - MG.bottom - 4);
  return { usableW, usableH };
}

(async () => {
  if (!await init()) return;
  try {
    if (ME.role == 'admin') {
      const L = [...new Set((await all(() => sb.from('siswa').select('kelas'))).map(x => x.kelas))].sort();
      if (!L.length) { $('#content').innerHTML = '<div class="card muted">Belum ada data siswa.</div>'; return; }
      KL = L[0]; window.KLS = L;
    } else KL = ME.wali;
    show();
  } catch (e) { fail(e); }
})();

async function loadRapor(kelas) {
  const ta = CFG.tahun_ajaran;
  const M = chk(await sb.from('mapel').select('id,nama,kkm').eq('kelas', kelas).order('urutan').order('id'));
  const S = chk(await sb.from('siswa').select('id,nama,nisn,nis').eq('kelas', kelas).order('nama'));
  const ids = M.map(m => m.id), sids = S.map(s => s.id), TP = {}, N = {}, A = {};
  if (ids.length) {
    (await all(() => sb.from('tp').select('id,teks').in('mapel_id', ids))).forEach(t => TP[t.id] = t.teks);
    (await all(() => sb.from('nilai').select('*').eq('tahun', ta).in('mapel_id', ids))).forEach(n => { ((N[n.semester] ??= {})[n.siswa_id] ??= {})[n.mapel_id] = n; });
  }
  if (sids.length) (await all(() => sb.from('absen').select('*').eq('tahun', ta).in('siswa_id', sids))).forEach(a => { (A[a.semester] ??= {})[a.siswa_id] = a; });
  const W = chk(await sb.from('profiles').select('nama,kelas,jabatan')).find(p => /wali/i.test(p.jabatan || '') && (p.kelas || '').split(',')[0].trim() == kelas);
  const res = S.map(s => ({ ...s, sem: {} }));
  for (const sm of [+CFG.semester]) {
    const rata = {};
    M.forEach(m => { const v = S.map(s => N[sm]?.[s.id]?.[m.id]?.nilai).filter(x => x != null); rata[m.id] = v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; });
    res.forEach(s => {
      let j = 0, c = 0;
      const rows = M.map(m => {
        const n = N[sm]?.[s.id]?.[m.id], nv = n?.nilai ?? null; if (nv != null) { j += nv; c++; }
        const jn = a => (a || []).map(i => TP[i]).filter(Boolean), cp = jn(n?.tp_capai), pr = jn(n?.tp_perlu), d = [];
        if (cp.length) d.push('Ananda menunjukkan capaian optimal dalam ' + cp.join('; ') + '.');
        if (pr.length) d.push('Perlu peningkatan dalam ' + pr.join('; ') + '.');
        return { nama: m.nama, kkm: m.kkm, nilai: nv, desc: d.join(' '), rata: rata[m.id] };
      });
      const a = A[sm]?.[s.id] || {};
      s.sem[sm] = { rows, jumlah: j, rata: c ? Math.round(j / c) : null, sakit: a.sakit || 0, izin: a.izin || 0, alpa: a.alpa || 0, catatan: a.catatan || '', keputusan: a.keputusan || '', ada: c > 0 };
    });
  }
  const logo = (chk(await sb.from('setting').select('v').eq('k', 'logo').maybeSingle()))?.v || '';
  return { cfg: CFG, kelas, wali: W?.nama || '', logo, siswa: res };
}

async function show() {
  try { R = await loadRapor(KL); } catch (e) { return fail(e); }
  $('#content').innerHTML = `<div class="card">${ME.role == 'admin' ? `<select style="max-width:220px;margin-bottom:10px" onchange="KL=this.value;show()">${KLS.map(k => `<option ${k == KL ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>` : ''}
  <p class="muted" style="margin-top:0">Rapor yang dicetak: Semester ${CFG.semester == 1 ? 'Ganjil' : 'Genap'} (semester aktif), TA ${esc(CFG.tahun_ajaran)}, satu halaman per siswa. Aktifkan "Background graphics" dan pilih <b>Margins: Default</b> pada jendela cetak browser agar pengaturan margin di bawah diterapkan.</p>
  <div style="background:rgba(219,39,119,.05);border:1px solid rgba(219,39,119,.2);border-radius:10px;padding:12px 14px;margin:12px 0">
    <div style="font-weight:600;font-size:13px;margin-bottom:8px">Pengaturan Margin &amp; Kertas Cetak (mm)</div>
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end">
      <div><label class="muted" style="display:block;font-size:11px;margin-bottom:3px">Ukuran Kertas</label>
        <select id="mg-kertas" style="min-width:155px" onchange="setMargin('kertas',this.value)">
          ${Object.entries(KERTAS).map(([k, v]) => `<option value="${k}" ${MG.kertas == k ? 'selected' : ''}>${v.nama}</option>`).join('')}
        </select></div>
      <div><label class="muted" style="display:block;font-size:11px;margin-bottom:3px">Atas (mm)</label>
        <input id="mg-top" type="number" min="0" max="50" step="1" value="${MG.top}" style="width:74px" onchange="setMargin('top',this.value)"></div>
      <div><label class="muted" style="display:block;font-size:11px;margin-bottom:3px">Bawah (mm)</label>
        <input id="mg-bottom" type="number" min="0" max="50" step="1" value="${MG.bottom}" style="width:74px" onchange="setMargin('bottom',this.value)"></div>
      <div><label class="muted" style="display:block;font-size:11px;margin-bottom:3px">Kiri (mm)</label>
        <input id="mg-left" type="number" min="0" max="50" step="1" value="${MG.left}" style="width:74px" onchange="setMargin('left',this.value)"></div>
      <div><label class="muted" style="display:block;font-size:11px;margin-bottom:3px">Kanan (mm)</label>
        <input id="mg-right" type="number" min="0" max="50" step="1" value="${MG.right}" style="width:74px" onchange="setMargin('right',this.value)"></div>
      <div><button type="button" class="btn ghost sm" onclick="resetMargin()">Reset Default</button></div>
    </div>
  </div>
  <button class="btn" onclick="cetak(R.siswa)">Cetak Semua (${R.siswa.length} siswa)</button></div>
  <div class="card"><table class="tb"><tr><th>No</th><th>Nama</th><th>NIS</th><th></th></tr>${R.siswa.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.nama)}</td><td>${esc(s.nis)}</td><td><button class="btn sm" onclick="cetak([R.siswa[${i}]])">Cetak</button></td></tr>`).join('')}</table></div>`;
}

async function cetak(list) {
  const { usableW, usableH } = applyPageMargin();
  $('#print').innerHTML = list.map(s => `<div class="sheet">${half(s, +CFG.semester, R)}</div>`).join('');
  await document.fonts?.ready;
  fitSheets(usableW, usableH);
  setTimeout(() => window.print(), 150);
}

function half(s,sm,d){
  const c=d.cfg,x=s.sem[sm],g=sm==1?'ganjil':'genap';
  const rows=x.rows.map((r,i)=>`<tr><td class="c">${i+1}</td><td>${esc(r.nama)}</td><td class="c">${r.kkm}</td><td class="c"><b>${r.nilai??''}</b></td><td class="d">${esc(r.desc)}</td><td class="c">${r.rata??''}</td></tr>`).join('');
  return `<div class="half">${d.logo ? `<img class="wm" src="${d.logo}" alt="">` : ''}
  <div class="rb"><span>LAPORAN HASIL BELAJAR</span><span>SEMESTER ${sm} • ${esc(c.tahun_ajaran)}</span></div>
  <table class="idt"><tr><td>Nama Murid</td><td>: ${esc(s.nama)}</td><td>Kelas</td><td>: ${esc(kelasTeks(d.kelas))}</td></tr>
  <tr><td>NISN / NIS</td><td>: ${esc(s.nisn)} / ${esc(s.nis)}</td><td>Semester</td><td>: ${sm} (${sm == 1 ? 'Ganjil' : 'Genap'})</td></tr>
  <tr><td>Nama Sekolah</td><td>: ${esc(c.sekolah_nama)}</td><td>Tahun Pelajaran</td><td>: ${esc(c.tahun_ajaran)}</td></tr>
  <tr><td>Alamat</td><td colspan="3">: ${esc(c.alamat)} </td></tr></table>
  <table class="nl"><tr><th style="width:4%">No</th><th style="width:20%">Mata Pelajaran</th><th style="width:6%">KKM</th><th style="width:7%">Nilai</th><th>Deskripsi Capaian Kompetensi</th><th style="width:8%">Rata-rata Kelas</th></tr>${rows}
  <tr class="tot"><td colspan="3">Jumlah Nilai</td><td class="c">${x.ada?x.jumlah:''}</td><td colspan="2"></td></tr>
  <tr class="tot"><td colspan="3">Rata-rata Nilai</td><td class="c">${x.rata??''}</td><td colspan="2"></td></tr></table>
  <div class="box"><h6>CATATAN</h6><p>${esc(x.catatan)}</p></div>
  <table class="ab" style="margin-top:4px;width:60%"><tr><th colspan="3">KETIDAKHADIRAN</th></tr><tr><td>1</td><td>Sakit</td><td>${x.sakit} hari</td></tr><tr><td>2</td><td>Izin</td><td>${x.izin} hari</td></tr><tr><td>3</td><td>Tanpa Keterangan</td><td>${x.alpa} hari</td></tr></table>
  ${sm==2?`<div class="box" style="margin-top:6px"><p><b>Keputusan:</b> Berdasarkan hasil belajar semester 1 dan 2, ${kelas6(d.kelas)?'siswa dinyatakan':'siswa ditetapkan'}: ${x.keputusan?`<b>${esc(x.keputusan)}</b>`:BLANK}</p></div>`:''}
  <p style="margin:4px 0 0">Diberikan di: ${esc(c['tempat_'+g])||'..............'} &nbsp; Tanggal: ${tgl(c['tgl_'+g])}</p>
  <div class="sg">
    <div><span class="lb">Mengetahui,<br>Orang Tua/Wali</span><span class="ln"></span><span class="nm">( ${BLANK} )</span></div>
    <div><span class="lb">&nbsp;<br>Wali Kelas</span><span class="ln"></span><span class="nm">( ${esc(d.wali) || BLANK} )</span></div>
    <div><span class="lb">&nbsp;<br>Kepala Sekolah</span><span class="ln"></span><span class="nm">( ${esc(c.kepsek) || BLANK} )</span></div></div></div>`;
}
