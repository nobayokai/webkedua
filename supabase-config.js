// =========================================================
// KONFIGURASI SUPABASE - PORTAL PEMBELAJARAN SDIT HT
// =========================================================
// Ganti 2 nilai di bawah ini dari Dashboard Supabase:
// Project Settings -> API -> Project URL & anon public key

const SUPABASE_URL = 'https://oymqvhnnildxjzditspj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_cC4V71R2tZ6cTGXtplcFEw_93AwvCTz';
const SUPABASE_BUCKET_SUPERVISI = 'supervisi-pdf';

if (!window.sbClient && window.supabase) {
    window.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Helper mengambil seluruh baris tabel (>1000 rows aman dengan pagination)
window.sbFetchAll = async function(tableName, orderCol = 'id_row', ascending = true) {
    if (!window.sbClient) throw new Error('Supabase client belum terinisialisasi. Periksa supabase-config.js');
    const pageSize = 1000;
    let from = 0;
    let allRows = [];
    while (true) {
        const { data, error } = await window.sbClient
            .from(tableName)
            .select('*')
            .order(orderCol, { ascending })
            .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allRows = allRows.concat(data);
        if (data.length < pageSize) break;
        from += pageSize;
    }
    return allRows;
};
