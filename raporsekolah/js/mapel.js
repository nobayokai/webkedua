// Admin: mata pelajaran per kelas + urutan
let G = [], M = [], K = [], MK = '';
(async () => { if (await init()) load(); })();
async function load() {
  try {
    G = chk(await sb.from('profiles').select('id,nama,username,kelas').eq('role', 'guru').order('nama'));
    M = chk(await sb.from('mapel').select('*,profiles(nama)').order('kelas').order('urutan').order('id'));
  } catch (e) { return fail(e); }
  K = [...new Set([...G.flatMap(g => g.kelas.split(',').map(x => x.trim())), ...M.map(m => m.kelas)].filter(Boolean))].sort();
  if (!K.includes(MK)) MK = K[0] || '';
  draw();
}
function draw() {
  const L = M.filter(m => m.kelas == MK);
  let gs = G.filter(g => g.kelas.split(',').map(x => x.trim()).includes(MK)); if (!gs.length) gs = G;
  $('#content').innerHTML = `<div class="card"><h4>Kelas</h4><select id="mk" onchange="MK=this.value;draw()">${K.map(k => `<option ${k == MK ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
  ${K.length ? '' : '<p class="muted">Isi dulu kolom "kelas" pada akun guru.</p>'}</div>
  <div class="card"><h4>Tambah Mata Pelajaran untuk Kelas ${esc(MK)}</h4><div class="grid">
  <select id="mg">${gs.map(g => `<option value="${g.id}">${esc(g.nama)}</option>`).join('')}</select><input id="mn" placeholder="Nama mata pelajaran (mis. Matematika)"></div>
  <button class="btn" onclick="addMapel()">Tambah</button></div>
  <div class="card"><h4>Import Mata Pelajaran dari Excel</h4>
  <p class="muted" style="margin-top:0">Kolom: <b>kelas</b>, <b>urutan</b> (opsional), <b>mapel</b>, <b>username guru</b> (atau nama guru). Satu file bisa memuat banyak kelas sekaligus. Jika kolom kelas tidak ada, semua baris masuk ke kelas yang sedang dipilih (${esc(MK) || '-'}). Mapel yang sudah ada di kelas yang sama diperbarui (guru & urutan), bukan digandakan.</p>
  <button class="btn alt" onclick="importMapel()">Import Excel</button><button class="btn ghost" onclick="tplMapel()">Unduh Template</button></div>
  <div id="imp"></div>
  <div class="card"><h4>Urutan di Rapor (atur dengan tombol ▲ ▼)</h4>
  ${L.map((m, i) => `<div class="mrow"><b>${i + 1}.</b><span>${esc(m.nama)} <small class="muted">— ${esc(m.profiles?.nama)}</small></span><button class="btn sm ghost" onclick="moveM(${i},-1)">▲</button><button class="btn sm ghost" onclick="moveM(${i},1)">▼</button><button class="btn sm del" onclick="delMapel(${m.id})">Hapus</button></div>`).join('') || '<p class="muted">Belum ada mata pelajaran.</p>'}</div>`;
}
async function addMapel() {
  const nama = mn.value.trim(); if (!nama || !MK) return toast('Nama mapel dan kelas wajib diisi', 1);
  try { const urut = Math.max(0, ...M.filter(m => m.kelas == MK).map(m => m.urutan)) + 1;
    chk(await sb.from('mapel').insert({ kelas: MK, guru_id: mg.value, nama, urutan: urut })); load(); } catch (e) { fail(e); }
}
async function delMapel(id) { if (!confirm('Hapus mata pelajaran ini beserta nilai & TP-nya?')) return; try { chk(await sb.from('mapel').delete().eq('id', id)); load(); } catch (e) { fail(e); } }
async function moveM(i, d) {
  const L = M.filter(m => m.kelas == MK), j = i + d; if (j < 0 || j >= L.length) return;
  [L[i], L[j]] = [L[j], L[i]];
  try { for (let k = 0; k < L.length; k++) chk(await sb.from('mapel').update({ urutan: k + 1 }).eq('id', L[k].id)); load(); } catch (e) { fail(e); }
}

// ---------- Import mata pelajaran dari Excel ----------
let IMP = [], IMPSKIP = [];
const pick = (r, ...k) => { for (const x of k) if (r[x]) return r[x]; return ''; };
function tplMapel() {
  // berisi mapel yang sudah ada; bila belum ada, satu baris contoh untuk tiap kelas yang terdaftar
  tpl('template_mapel', ['kelas', 'urutan', 'mapel', 'username guru'],
    M.length ? M.map(m => [m.kelas, m.urutan, m.nama, G.find(g => g.id == m.guru_id)?.username || '']) : K.map(k => [k, 1, 'Matematika', G[0]?.username || '']));
}
function importMapel() {
  pickX(rows => {
    IMP = []; IMPSKIP = []; const next = {}, seen = new Set();
    M.forEach(m => { const k = m.kelas.toUpperCase(); next[k] = Math.max(next[k] || 0, m.urutan); });
    rows.forEach((r, i) => {
      const nama = pick(r, 'mapel', 'mata pelajaran', 'nama mapel'), g = pick(r, 'username guru', 'username', 'guru', 'nama guru'), kelas = (pick(r, 'kelas') || MK).toUpperCase().trim();
      if (!nama && !g) return;
      const bad = a => IMPSKIP.push({ baris: i + 2, kelas, nama, alasan: a });
      if (!nama || !kelas) return bad('Mapel atau kelas kosong');
      const gu = G.find(x => x.username == g.toLowerCase()) || G.find(x => x.nama.toLowerCase() == g.toLowerCase());
      if (!gu) return bad(`Guru "${g}" tidak ditemukan`);
      const key = kelas + '|' + nama.toLowerCase(); if (seen.has(key)) return bad('Ganda di file'); seen.add(key);
      const ex = M.find(m => m.kelas.toUpperCase() == kelas && m.nama.toLowerCase() == nama.toLowerCase());
      let urut = parseInt(pick(r, 'urutan')); if (!urut) urut = ex ? ex.urutan : (next[kelas] = (next[kelas] || 0) + 1);
      IMP.push({ kelas, nama, guru: gu, urut, ex });
    });
    showImp();
  });
}
function showImp() {
  const baru = IMP.filter(x => !x.ex).length, ubah = IMP.length - baru, per = {}; IMP.forEach(x => per[x.kelas] = (per[x.kelas] || 0) + 1);
  $('#imp').innerHTML = `<div class="card"><h4>Hasil Pembacaan File</h4>
    <p><span class="chip selesai">${baru} baru</span> <span class="chip proses">${ubah} diperbarui</span> <span class="chip" style="background:#fde2e2;color:#c0392b">${IMPSKIP.length} dilewati</span></p>
    <p class="muted">Per kelas: ${Object.keys(per).sort().map(k => `<b>${esc(k)}</b> (${per[k]})`).join(', ') || '-'}</p>
    ${IMPSKIP.length ? `<table class="tb"><tr><th>Baris</th><th>Kelas</th><th>Mapel</th><th>Alasan</th></tr>${IMPSKIP.slice(0, 30).map(r => `<tr><td>${r.baris}</td><td>${esc(r.kelas)}</td><td>${esc(r.nama)}</td><td>${esc(r.alasan)}</td></tr>`).join('')}</table>` : ''}
    <table class="tb" style="margin-top:10px"><tr><th>Kelas</th><th>Urutan</th><th>Mata Pelajaran</th><th>Guru</th><th>Status</th></tr>
    ${IMP.slice(0, 150).map(x => `<tr><td>${esc(x.kelas)}</td><td>${x.urut}</td><td>${esc(x.nama)}</td><td>${esc(x.guru.nama)}</td><td><span class="chip ${x.ex ? 'proses' : 'selesai'}">${x.ex ? 'Diperbarui' : 'Baru'}</span></td></tr>`).join('')}</table>
    <button class="btn" id="goImp" onclick="jalankanImp()" ${IMP.length ? '' : 'disabled'}>Import ${IMP.length} mata pelajaran</button></div>`;
  $('#imp').scrollIntoView({ behavior: 'smooth' });
}
async function jalankanImp() {
  const b = $('#goImp'); b.disabled = true; b.textContent = 'Menyimpan…';
  try {
    const baru = IMP.filter(x => !x.ex).map(x => ({ kelas: x.kelas, guru_id: x.guru.id, nama: x.nama, urutan: x.urut }));
    for (let i = 0; i < baru.length; i += 200) chk(await sb.from('mapel').insert(baru.slice(i, i + 200)));
    for (const x of IMP.filter(x => x.ex)) chk(await sb.from('mapel').update({ guru_id: x.guru.id, urutan: x.urut }).eq('id', x.ex.id));
    logit(`Import mapel: ${baru.length} baru, ${IMP.length - baru.length} diperbarui`); toast('Import mata pelajaran selesai'); IMP = []; load();
  } catch (e) { fail(e); b.disabled = false; b.textContent = 'Coba lagi'; }
}
