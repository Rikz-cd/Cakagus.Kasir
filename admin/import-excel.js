
const BULAN = {
    januari: 1, jan: 1, februari: 2, pebruari: 2, feb: 2, maret: 3, mar: 3, april: 4, apr: 4, mei: 5,
    juni: 6, jun: 6, juli: 7, jul: 7, agustus: 8, agu: 8, agt: 8, ags: 8, september: 9, sep: 9, sept: 9,
    oktober: 10, okt: 10, november: 11, nov: 11, nop: 11, desember: 12, des: 12
};

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

// Urutan penting: yang lebih spesifik dulu
const PERAN = [
    ['cash', /^(masuk|keluar)\b|\bsisa\b|\bcair\b/],
    ['abaikan', /^(column\d*|u?hutang|utang|total harian)$/],
    ['no', /^(no|nomor)\.?$/],
    ['tanggal', /tanggal|^tgl|^date/],
    ['hargaSatuan', /harga\s*satuan|\bsatuan\b/],
    ['total', /total/],
    ['harga', /harga/],
    ['jumlah', /jumlah|jmlh|^qty|banyak/],
    ['metode', /metode|pembayaran|status/],
    ['ket', /keterangan|catatan|^ket\b/],
    ['nama', /nama|barang|item|uraian|produk/]
];

function peranHeader(v) {
    if (typeof v !== 'string') return null;
    const t = norm(v);
    if (!t || t.length > 32) return null;
    for (const [peran, re] of PERAN) if (re.test(t)) return peran;
    return null;
}

// ---------- angka ----------
function keAngka(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v !== 'string') return null;
    let s = v.replace(/rp\.?/gi, '').replace(/[^\d.,-]/g, '');
    if (!/\d/.test(s)) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '.');
    const n = parseFloat(s);
    return isNaN(n) ? null : n;
}

function keJumlah(v) {
    if (typeof v === 'number') return v > 0 ? Math.round(v) : 1;
    if (typeof v === 'string') {
        const m = v.match(/\d+([.,]\d+)?/);
        if (m) { const n = Math.round(parseFloat(m[0].replace(',', '.'))); return n > 0 ? n : 1; }
    }
    return 1;
}

// ---------- tanggal ----------
const tglValid = (y, m, d) => {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return null;
    const t = new Date(y, m - 1, d);
    return t.getMonth() === m - 1 ? t : null;
};

function kandidatTanggal(v, serialToYMD) {
    const c = [];
    if (typeof v === 'number' && v > 20000) {
        const p = serialToYMD(v);
        if (p) {
            c.push([p.y, p.m, p.d]);
            // Excel kadang menukar hari dan bulan saat tanggal diketik dd/mm
            if (p.d <= 12 && p.d !== p.m) c.push([p.y, p.d, p.m]);
        }
    } else if (typeof v === 'string') {
        const m = v.trim().match(/^(\d{1,2})\s*[\/\-\\.]\s*(\d{1,2})\s*[\/\-\\.]\s*(\d{2,4})$/);
        if (m) {
            let y = +m[3];
            if (y < 100) y += 2000;
            c.push([y, +m[2], +m[1]]);
        }
    }
    return c;
}

// Memilih tanggal yang paling masuk akal. Buku kas ditulis berurutan, jadi tanggal
// harus berada dalam rentang sheet dan tidak mundur jauh dari tanggal sebelumnya.
// Mengembalikan null bila sel tidak bisa dipercaya (baris tetap memakai tanggal sebelumnya).
function bacaTanggal(v, ctx, sebelumnya) {
    const kand = kandidatTanggal(v, ctx.serialToYMD);
    if (!kand.length) return null;
    const HARI = 86400000;
    const batasBawah = sebelumnya ? new Date(sebelumnya.getTime() - 5 * HARI) : null;
    const layak = (t) => t
        && (!ctx.win || (t >= ctx.win[0] && t < ctx.win[1]))
        && (!batasBawah || t >= batasBawah);

    // 1) tanggal apa adanya, atau hari/bulan tertukar
    for (const [y, m, d] of kand) { const t = tglValid(y, m, d); if (layak(t)) return t; }

    // 2) salah ketik tahun (mis. 24/1/2025 di sheet Januari 2026)
    if (ctx.tahun) {
        for (const [, m, d] of kand) {
            for (const y of [ctx.tahun, ctx.tahun + 1, ctx.tahun - 1]) {
                const t = tglValid(y, m, d);
                if (layak(t)) return t;
            }
        }
    }

    // 3) salah ketik bulan (mis. 17/10/2025 di antara 16/11 dan 18/11): pakai bulan berjalan
    const acuan = sebelumnya || ctx.mulai;
    if (acuan) {
        for (const [, , d] of kand) {
            for (const k of [0, 1, -1]) {
                const t = new Date(acuan.getFullYear(), acuan.getMonth() + k, d);
                if (t.getDate() === d && layak(t)) return t;
            }
        }
    }

    // 4) tanpa konteks sheet: terima tanggal pertama yang valid
    if (!ctx.win && !sebelumnya) {
        for (const [y, m, d] of kand) { const t = tglValid(y, m, d); if (t) return t; }
    }
    return null;
}

// "24 AGUSTUS" -> { hari: 24, bulan: 8 }
function bacaNamaSheet(nama) {
    const m = norm(nama).match(/(\d{1,2})\s*([a-z]+)/);
    if (!m) return null;
    const bln = BULAN[m[2]] || BULAN[m[2].slice(0, 3)];
    return bln ? { hari: +m[1], bulan: bln } : null;
}

// ---------- kategori ----------
const RE_PRINT = /foto\s*copy|fotoo+copy|fotokopi|print|cetak|laminat|lminat|scan|jilid|\bfoto\b|\b4r\b|3x4|4x6|2x3/;
const RE_MINUM = /\bteh\b|the pucuk|mizone|sprite|aqua|indomilk|susu|golda|pucuk|coca|fanta|kopi|mineral|pocari|yakult|cimory|good day|nutrisari|minum|\bjus\b|\bes\b|frutang|isoplus|ultra/;
const RE_ATK = /pulpen|bolpoint|bulpoint|bolpen|pensil|spidol|penghapus|penggaris|busur|tipe-?x|stabil+o|hvs|kertas|folio|\bf4\b|\ba4\b|\bmap\b|\blem\b|lakban|isolasi|solasi|tape|steples|staples|paku|amplop|buku|materai|binder|clip|gunting|cutter|silet|post ?it|pos it|krayon|crayon|water ?color|sampul|notes|orotan|rautan|serutan|jangka|kalkulator|tinta|toner|stempel|sticker|stiker|label|id card|kado|glukol|club|stick/;

const HURUF_BESAR = new Set(['lpg', 'hvs', 'a4', 'f4', 'a5', 'a6', 'usb', 'id', 'cv', 'led', 'atk', 'qris', 'tf', 'ktp', 'kk']);

function rapikanNama(s) {
    let t = String(s).replace(/\s+/g, ' ').trim().toLowerCase();
    t = t.replace(/fotoo*copy|fotokopi/g, 'fotocopy').replace(/lami?nan?ting|lminating/g, 'laminating');
    return t.replace(/(^|[\s(\/-])([a-z0-9]+)/g, (_, pre, w) => pre + (HURUF_BESAR.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)));
}

function tentukanKategori(namaAsli, katalog) {
    const t = norm(namaAsli).replace(/fotoo*copy|fotokopi/g, 'fotocopy');
    // 1) cocokkan dengan daftar barang yang sudah dikelola
    for (const k of katalog || []) {
        const kn = norm(k.nama);
        if (kn.length >= 3 && (t === kn || (kn.length >= 4 && (t.includes(kn) || kn.includes(t))))) return k.kategori || 'Barang ATK';
    }
    // 2) kata kunci
    if (RE_PRINT.test(t)) return 'Print/Fotocopy';
    if (RE_MINUM.test(t)) return 'Minuman';
    if (RE_ATK.test(t)) return 'Barang ATK';
    return 'Lainnya';
}

function namaLayanan(namaAsli) {
    const t = norm(namaAsli);
    if (/foto\s*copy|fotoo+copy|fotokopi/.test(t)) return 'Fotocopy';
    if (/laminat|lminat/.test(t)) return rapikanNama(namaAsli).replace(/Laminating.*/i, (m) => m);
    if (/print|cetak/.test(t) && !/\bfoto\b|\b4r\b|3x4|4x6|2x3/.test(t)) return 'Print';
    if (/\bfoto\b|\b4r\b|3x4|4x6|2x3/.test(t)) return 'Jasa Foto';
    return rapikanNama(namaAsli);
}

// ---------- membaca satu sheet ----------
function cariBlok(rows) {
    const bloks = [];
    const batas = Math.min(rows.length, 15);
    for (let r = 0; r < batas; r++) {
        const row = rows[r] || [];
        const sel = [];
        for (let c = 0; c < row.length; c++) {
            const p = peranHeader(row[c]);
            if (p) sel.push({ c, p, teks: norm(row[c]) });
        }
        // kelompokkan kolom yang berdekatan (jarak antar kolom <= 2)
        const grup = [];
        for (const s of sel) {
            const g = grup[grup.length - 1];
            if (g && s.c - g[g.length - 1].c <= 2) g.push(s); else grup.push([s]);
        }
        for (const g of grup) {
            const peran = {};
            for (const s of g) if (peran[s.p] === undefined) peran[s.p] = s.c;
            const adaNama = peran.nama !== undefined || peran.ket !== undefined;
            const adaAngka = ['harga', 'total', 'hargaSatuan', 'jumlah'].some((k) => peran[k] !== undefined)
                || (peran.nama !== undefined && peran.ket !== undefined);
            if (!adaNama || !adaAngka) continue;
            const minC = g[0].c, maxC = g[g.length - 1].c;
            if (bloks.some((b) => !(maxC < b.minC || minC > b.maxC))) continue; // kolom sudah dipakai blok lain
            bloks.push({ hdr: r, minC, maxC, peran, teks: g.map((s) => s.teks).join(' | ') });
        }
    }
    return bloks.sort((a, b) => a.minC - b.minC);
}

function bacaSheet(sheet, idx, ctxSheet, opts, hasil) {
    const rows = sheet.rows || [];
    const bloks = cariBlok(rows);
    const info = { nama: sheet.name, pemasukan: 0, pengeluaran: 0, dilewati: 0 };
    const catat = (alasan, row, namaRaw, total) => {
        info.dilewati++;
        if (hasil.contohDilewati.length < 25) hasil.contohDilewati.push({ sheet: sheet.name, baris: row, nama: String(namaRaw ?? ''), total, alasan });
    };
    const namaSheet = norm(sheet.name);

    bloks.forEach((b, bi) => {
        const peran = b.peran;
        const keluar = /\bbeli\b|dibeli|pengeluaran|\bkeluar\b/.test(b.teks) || /pengeluaran/.test(namaSheet)
            || (bi > 0 && !/pemasukan/.test(namaSheet));
        const jenis = keluar ? 'Pengeluaran' : 'Pemasukan';
        const kolNama = peran.nama !== undefined ? peran.nama : peran.ket;
        const kolMetode = peran.metode !== undefined ? peran.metode : (peran.nama !== undefined ? peran.ket : undefined);

        let tglNow = ctxSheet.mulai || new Date();
        let tglSudahDiisi = false;
        const urutanHari = {};

        for (let r = b.hdr + 1; r < rows.length; r++) {
            const row = rows[r] || [];
            const dRaw = peran.tanggal !== undefined ? row[peran.tanggal] : null;
            if (dRaw !== null && dRaw !== undefined && dRaw !== '') {
                const t = bacaTanggal(dRaw, ctxSheet, tglSudahDiisi ? tglNow : null);
                if (t) { tglNow = t; tglSudahDiisi = true; }
            }

            const namaRaw = row[kolNama];
            const namaOk = typeof namaRaw === 'string' && /[a-zA-Z]/.test(namaRaw);
            const bacaAngka = (k) => (peran[k] !== undefined ? keAngka(row[peran[k]]) : null);

            let jumlah = 1, harga = 0, total = 0;
            if (jenis === 'Pengeluaran') {
                total = bacaAngka('total') || bacaAngka('harga')
                    || (peran.nama !== undefined && peran.ket !== undefined ? keAngka(row[peran.ket]) : 0) || 0;
                harga = total;
            } else {
                jumlah = peran.jumlah !== undefined ? keJumlah(row[peran.jumlah]) : 1;
                const satuan = bacaAngka('hargaSatuan');
                total = bacaAngka('total') || (peran.hargaSatuan === undefined ? bacaAngka('harga') : 0) || 0;
                if (!total && satuan) total = satuan * jumlah;
                if (!total && peran.hargaSatuan !== undefined) total = bacaAngka('harga') || 0;
                harga = satuan || (jumlah ? total / jumlah : total);
            }

            if (!namaOk) {
                if (total > 0) catat('tanpa nama', r + 1, namaRaw, total);
                continue;
            }
            if (!(total > 0) || total > 50000000) { catat('tanpa harga', r + 1, namaRaw, total); continue; }

            const kunciHari = `${tglNow.getFullYear()}-${tglNow.getMonth()}-${tglNow.getDate()}`;
            const n = urutanHari[kunciHari] = (urutanHari[kunciHari] || 0) + 1;
            const tanggal = new Date(tglNow.getFullYear(), tglNow.getMonth(), tglNow.getDate(), 12, 0, n);

            let metode = 'Cash';
            if (kolMetode !== undefined && /qris|\btf\b|transfer/i.test(String(row[kolMetode] ?? ''))) metode = 'QRIS';

            let nama;
            if (jenis === 'Pemasukan') {
                const kat = tentukanKategori(namaRaw, opts.katalog);
                nama = `[${kat}] ${kat === 'Print/Fotocopy' ? namaLayanan(namaRaw) : rapikanNama(namaRaw)}`;
            } else {
                nama = rapikanNama(namaRaw);
            }

            hasil.rows.push({
                id: `imp_${idx}_${jenis === 'Pemasukan' ? 'm' : 'k'}_${r}_${b.minC}`,
                sheet: sheet.name,
                tanggal: tanggal.toISOString(),
                jenis,
                nama,
                jumlah: jenis === 'Pemasukan' ? jumlah : null,
                harga: Math.round(jenis === 'Pemasukan' ? harga : total),
                metode,
                total: Math.round(total)
            });
            if (jenis === 'Pemasukan') info.pemasukan++; else info.pengeluaran++;
        }
    });

    if (!bloks.length) info.tidakDikenali = true;
    hasil.sheets.push(info);
}

// ---------- pintu masuk ----------
// sheets: [{ name, rows: [[...], ...] }]  (rows = sheet_to_json dengan header:1)
// opts: { serialToYMD(serial) -> {y,m,d}, katalog: [{nama, kategori}] }
export function bacaBukuKas(sheets, opts = {}) {
    const serialToYMD = opts.serialToYMD || ((s) => {
        const t = new Date(Date.UTC(1899, 11, 30) + s * 86400000);
        return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
    });
    const o = { ...opts, serialToYMD };

    // Tentukan tahun tiap sheet bila semua nama sheet berbentuk "<tanggal> <bulan>"
    const namaInfo = sheets.map((s) => bacaNamaSheet(s.name));
    const urut = namaInfo.length > 0 && namaInfo.every(Boolean);
    const tahunSheet = [];
    if (urut) {
        const hit = {};
        (sheets[0].rows || []).forEach((row) => (row || []).forEach((v) => {
            const k = kandidatTanggal(v, serialToYMD);
            if (k.length) hit[k[0][0]] = (hit[k[0][0]] || 0) + 1;
        }));
        const modus = Object.entries(hit).sort((a, b) => b[1] - a[1])[0];
        let tahun = modus ? +modus[0] : new Date().getFullYear();
        let prev = namaInfo[0].bulan;
        namaInfo.forEach((n, i) => {
            if (i > 0 && n.bulan < prev) tahun++;
            prev = n.bulan;
            tahunSheet[i] = tahun;
        });
    }

    const hasil = { rows: [], sheets: [], dilewati: 0, contohDilewati: [] };
    sheets.forEach((s, i) => {
        const ctx = { serialToYMD, win: null, tahun: null, mulai: null };
        if (urut) {
            const mulai = new Date(tahunSheet[i], namaInfo[i].bulan - 1, namaInfo[i].hari);
            ctx.mulai = mulai;
            ctx.tahun = tahunSheet[i];
            ctx.win = [new Date(mulai.getTime() - 4 * 86400000), new Date(mulai.getTime() + 36 * 86400000)];
        }
        bacaSheet(s, i, ctx, o, hasil);
    });

    hasil.dilewati = hasil.sheets.reduce((a, s) => a + s.dilewati, 0);
    const pm = hasil.rows.filter((r) => r.jenis === 'Pemasukan');
    const pk = hasil.rows.filter((r) => r.jenis === 'Pengeluaran');
    hasil.ringkas = {
        pemasukan: { baris: pm.length, total: pm.reduce((a, r) => a + r.total, 0) },
        pengeluaran: { baris: pk.length, total: pk.reduce((a, r) => a + r.total, 0) }
    };
    const tgl = hasil.rows.map((r) => r.tanggal).sort();
    hasil.dari = tgl[0] || null;
    hasil.sampai = tgl[tgl.length - 1] || null;
    return hasil;
}
