// =========================================================
// KONFIGURASI SUPABASE V3 + PEMUTUS TOTAL GOOGLE SHEET
// =========================================================
// Ganti 2 nilai di bawah ini dari Dashboard Supabase:
// Project Settings -> API -> Project URL & anon public key

const SUPABASE_URL = 'https://oymqvhnnildxjzditspj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_cC4V71R2tZ6cTGXtplcFEw_93AwvCTz';
const SUPABASE_BUCKET_SUPERVISI = 'supervisi-pdf';

if (!window.sbClient && window.supabase) {
    window.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Helper mengambil seluruh baris tabel (>1000 rows aman dengan pagination + fallback jika id_row tidak ada)
window.sbFetchAll = async function(tableName, orderCol = 'id_row', ascending = true) {
    if (!window.sbClient) throw new Error('Supabase client belum terinisialisasi. Periksa supabase-config.js');
    const pageSize = 1000;
    let from = 0;
    let allRows = [];
    let useOrder = !!orderCol;
    while (true) {
        let query = window.sbClient.from(tableName).select('*');
        if (useOrder) query = query.order(orderCol, { ascending });
        const { data, error } = await query.range(from, from + pageSize - 1);
        if (error) {
            if (useOrder && String(error.message || '').includes('does not exist')) {
                useOrder = false;
                continue;
            }
            throw error;
        }
        if (!data || data.length === 0) break;
        allRows = allRows.concat(data);
        if (data.length < pageSize) break;
        from += pageSize;
    }
    return allRows;
};

// =========================================================
// BLOKIR 100% GOOGLE SHEET / APPS SCRIPT (fetch & XHR)
// Otomatis mengalihkan request halaman lama (beranda, widget, dll) ke Supabase
// =========================================================
(function() {
    if (window.__gsheetBlockerAktif) return;
    window.__gsheetBlockerAktif = true;

    const GSHEET_REGEX = /script\.google\.com|script\.googleusercontent\.com|docs\.google\.com\/spreadsheets/i;
    const nativeFetch = window.fetch.bind(window);
    const jsonRes = (obj, status = 200) => new Response(JSON.stringify(obj), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });

    // 1. Blokir XMLHttpRequest ke Google Sheet
    const origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
        if (typeof url === 'string' && GSHEET_REGEX.test(url)) {
            console.warn('[SUPABASE-ONLY] XHR ke Google Sheet diblokir:', url);
            throw new Error('Koneksi ke Google Sheet telah dinonaktifkan.');
        }
        return origOpen.apply(this, arguments);
    };

    // 2. Blokir & alihkan fetch() ke Supabase
    window.fetch = async function(input, init) {
        const urlStr = (typeof input === 'string') ? input : (input && input.url ? input.url : '');
        if (!GSHEET_REGEX.test(urlStr)) {
            return nativeFetch(input, init);
        }

        console.warn('[SUPABASE-ONLY] Sambungan Google Sheet diputus & dialihkan ke Supabase:', urlStr);

        try {
            const urlObj = new URL(urlStr, window.location.origin);
            const method = ((init && init.method) || 'GET').toUpperCase();

            if (method === 'GET') {
                const action = urlObj.searchParams.get('action') || '';

                if (action === 'get_agenda') {
                    const rows = await window.sbFetchAll('agenda', 'id', true);
                    return jsonRes({
                        status: 'success',
                        data: rows.map(r => ({
                            id: r.id || r.id_row,
                            tanggal: r.tanggal,
                            kegiatan: r.nama_kegiatan || r.kegiatan || '',
                            tahun_ajaran: r.tahun_ajaran || '',
                            pembuat: r.tahun_ajaran ? ('TA ' + r.tahun_ajaran) : (r.pembuat || 'Sekolah'),
                            kategori: r.keterangan || 'Kegiatan Sekolah'
                        }))
                    });
                }

                if (action === 'get_siswa') {
                    const rows = await window.sbFetchAll('portal_data_siswa');
                    return jsonRes({
                        status: 'success',
                        data: rows.map(r => ({
                            nis: r['NIS'],
                            nama: r['Nama Siswa'],
                            kelas: r['Kelas']
                        }))
                    });
                }

                if (action === 'get_kelas_siswa' || action === 'get_kelas') {
                    const rows = await window.sbFetchAll('portal_data_siswa');
                    const data = [...new Set(rows.map(r => String(r['Kelas'] || '').trim()).filter(Boolean))].sort();
                    return jsonRes({ status: 'success', data });
                }

                if (action === 'get_rekap_absensi') {
                    const rows = await window.sbFetchAll('absensi');
                    return jsonRes({
                        status: 'success',
                        data: rows.map(r => ({
                            tanggal: r.tanggal_hadir,
                            kelas: r.kelas,
                            nis: r.nis,
                            nama: r.nama_siswa,
                            status: r.keterangan
                        }))
                    });
                }

                if (action === 'get_absensi_harian') {
                    const tgl = (urlObj.searchParams.get('tanggal') || '').substring(0, 10);
                    const { data: rows, error } = await window.sbClient
                        .from('absensi')
                        .select('*')
                        .eq('tanggal_hadir', tgl);
                    if (error) throw error;
                    return jsonRes({
                        status: 'success',
                        data: (rows || []).map(r => ({
                            tanggal: r.tanggal_hadir,
                            kelas: r.kelas,
                            nis: r.nis,
                            nama: r.nama_siswa,
                            status: r.keterangan
                        }))
                    });
                }

                if (action === 'get_supervisi') {
                    const rows = await window.sbFetchAll('supervisi');
                    return jsonRes({
                        status: 'success',
                        data: rows.map(r => ({
                            tanggal: r.timestamp,
                            id_dokumen: r.id_dokumen,
                            nama: r.nama_guru,
                            role: r.role,
                            jenis: r.jenis_dokumen,
                            status: r.status,
                            url_asli: r.url_asli,
                            url_acc: r.url_acc,
                            alasan: r.keterangan || '',
                            tahun_ajaran: r.tahun_ajaran || '',
                            kelas: r.kelas || ''
                        }))
                    });
                }
            }

            return jsonRes({
                status: 'error',
                message: 'Akses ke Google Sheet telah dinonaktifkan. Seluruh data kini menggunakan Supabase.'
            }, 410);
        } catch (err) {
            console.error('[SUPABASE-ONLY] Error saat mengalihkan request:', err);
            return jsonRes({ status: 'error', message: err.message }, 500);
        }
    };
})();
