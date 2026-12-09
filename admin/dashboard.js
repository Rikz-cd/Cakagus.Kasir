import { db } from '../firebase-config.js';
import { collection, onSnapshot, query, orderBy, getDocs, deleteDoc, updateDoc, doc, addDoc, writeBatch } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
if (sessionStorage.getItem('isLoggedIn') !== 'true') window.location.href = '../index.html';

const adminNameSpan = document.querySelector('.hidden.sm\\:block.text-left.pr-1 p.text-xs.font-bold');
if (adminNameSpan && sessionStorage.getItem('adminName')) {
    adminNameSpan.innerText = sessionStorage.getItem('adminName');
}

document.getElementById('btnLogout').addEventListener('click', function() {
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('adminName');
    window.location.href = '../index.html';
});

const formatRupiah = (angka) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(angka);

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// "[Minuman] Es Teh" -> { kategori: "Minuman", nama: "Es Teh" }
function pecahNama(nama) {
    const m = String(nama || '').match(/^\[([^\]]+)\]\s*(.*)$/);
    return m ? { kategori: m[1], nama: m[2] || m[1] } : { kategori: null, nama: String(nama || '') };
}

const KATEGORI_STYLE = {
    'Print/Fotocopy': 'bg-violet-50 text-violet-600 border-violet-200',
    'Barang ATK': 'bg-blue-50 text-blue-600 border-blue-200',
    'Minuman': 'bg-orange-50 text-orange-600 border-orange-200'
};

const PERIODE_LABEL = {
    semua: 'Semua waktu', hari_ini: 'Hari ini', kemarin: 'Kemarin',
    minggu_ini: 'Minggu ini', bulan_ini: 'Bulan ini', custom: 'Rentang tanggal'
};

// Rentang [dari, sampai) menurut pilihan periode; null = tanpa batas
function getRentangTanggal() {
    const mode = document.getElementById('filterPeriode')?.value || 'semua';
    const now = new Date();
    const hari = (offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    switch (mode) {
        case 'hari_ini': return [hari(0), hari(1)];
        case 'kemarin': return [hari(-1), hari(0)];
        case 'minggu_ini': return [hari(-((now.getDay() + 6) % 7)), hari(1)];
        case 'bulan_ini': return [new Date(now.getFullYear(), now.getMonth(), 1), hari(1)];
        case 'custom': {
            const baca = (id, tambah) => {
                const v = document.getElementById(id)?.value;
                if (!v) return null;
                const [y, m, d] = v.split('-').map(Number);
                return new Date(y, m - 1, d + tambah);
            };
            return [baca('tglDari', 0), baca('tglSampai', 1)];
        }
        default: return [null, null];
    }
}

let cacheTransaksi = {};
let semuaTransaksiList = []; 

window.hapusData = async function(id) {
    if (confirm("Yakin ingin menghapus data ini?")) {
        try {
            await deleteDoc(doc(db, "transaksi", id));
        } catch (error) {
            console.error("Error hapus data:", error);
            alert("Gagal menghapus data.");
        }
    }
};

window.bukaModalEditTransaksi = function(id) {
    const item = cacheTransaksi[id];
    if(!item) return;

    document.getElementById('editIdTransaksi').value = id;
    document.getElementById('editNamaTransaksi').value = item.nama;
    document.getElementById('editJumlahTransaksi').value = item.jumlah || 1;
    document.getElementById('editHargaTransaksi').value = item.jenis === 'Pemasukan' ? item.harga : item.total;
    document.getElementById('editMetodeTransaksi').value = item.metode || 'Cash';

    document.getElementById('modalEditTransaksi').classList.remove('hidden');
};

window.tutupModalTransaksi = function() {
    document.getElementById('modalEditTransaksi').classList.add('hidden');
};

document.getElementById('formEditTransaksi').addEventListener('submit', async function(e) {
    e.preventDefault();
    const id = document.getElementById('editIdTransaksi').value;
    const itemAsal = cacheTransaksi[id];

    const namaBaru = document.getElementById('editNamaTransaksi').value;
    const hargaBaru = parseFloat(document.getElementById('editHargaTransaksi').value);
    const metodeBaru = document.getElementById('editMetodeTransaksi').value;
    let jumlahBaru = parseInt(document.getElementById('editJumlahTransaksi').value) || 1;

    let totalBaru = hargaBaru;
    if (itemAsal.jenis === 'Pemasukan' && itemAsal.jumlah !== null) {
        totalBaru = jumlahBaru * hargaBaru;
    } else {
        jumlahBaru = null;
    }

    try {
        await updateDoc(doc(db, "transaksi", id), {
            nama: namaBaru,
            harga: itemAsal.jenis === 'Pemasukan' ? hargaBaru : totalBaru,
            jumlah: jumlahBaru,
            metode: metodeBaru, 
            total: totalBaru
        });
        tutupModalTransaksi();
    } catch (error) {
        console.error("Error update data:", error);
        alert("Gagal memperbarui transaksi.");
    }
});

document.addEventListener('DOMContentLoaded', () => {

    const searchInput = document.getElementById('searchTransaksi');
    const kategoriSelect = document.getElementById('filterKategori');
    const metodeSelect = document.getElementById('filterMetode');

    if(searchInput) searchInput.addEventListener('input', terapkanFilterTransaksi);
    if(kategoriSelect) kategoriSelect.addEventListener('change', terapkanFilterTransaksi);
    if(metodeSelect) metodeSelect.addEventListener('change', terapkanFilterTransaksi);

    const periodeSelect = document.getElementById('filterPeriode');
    const barisTanggal = document.getElementById('barisTanggal');
    if (periodeSelect) {
        periodeSelect.addEventListener('change', () => {
            if (barisTanggal) barisTanggal.classList.toggle('hidden', periodeSelect.value !== 'custom');
            terapkanFilterTransaksi();
        });
    }
    ['tglDari', 'tglSampai'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', terapkanFilterTransaksi);
    });
    const btnReset = document.getElementById('btnResetFilter');
    if (btnReset) {
        btnReset.addEventListener('click', () => {
            if (searchInput) searchInput.value = '';
            if (kategoriSelect) kategoriSelect.value = 'Semua';
            if (metodeSelect) metodeSelect.value = 'Semua';
            if (periodeSelect) periodeSelect.value = 'semua';
            ['tglDari', 'tglSampai'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
            if (barisTanggal) barisTanggal.classList.add('hidden');
            terapkanFilterTransaksi();
        });
    }

    // === FITUR EXPORT EXCEL ===
    const btnExport = document.getElementById('btnExport');
    if (btnExport) {
        btnExport.addEventListener('click', async () => {
            const originalText = btnExport.innerHTML;
            
            if (semuaTransaksiList.length === 0) {
                alert("Tidak ada data untuk di-export!");
                return;
            }

            btnExport.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Memproses...`;
            btnExport.disabled = true;

            try {
                let dataPemasukan = [];
                let dataPengeluaran = [];
                const currentFilteredData = filterDataList(); 
                
                currentFilteredData.forEach((item) => {
                    const rowData = {
                        "Tanggal": new Date(item.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }),
                        "Keterangan": item.nama || '',
                        "Metode": item.metode || 'Cash',
                        "Qty": item.jumlah || '-',
                        "Harga Satuan": item.harga || 0,
                        "Total (Rp)": item.total || 0
                    };

                    if (item.jenis === 'Pemasukan') {
                        dataPemasukan.push(rowData);
                    } else {
                        dataPengeluaran.push({
                            "Tanggal": rowData["Tanggal"],
                            "Keterangan": rowData["Keterangan"],
                            "Metode Pembayaran": rowData["Metode"],
                            "Total Pengeluaran (Rp)": rowData["Total (Rp)"]
                        });
                    }
                });

                if(dataPemasukan.length === 0 && dataPengeluaran.length === 0) {
                    alert("Tidak ada data pada filter ini!");
                    btnExport.innerHTML = originalText;
                    btnExport.disabled = false;
                    return;
                }

                const workbook = XLSX.utils.book_new();

                if (dataPemasukan.length > 0) {
                    const wsPemasukan = XLSX.utils.json_to_sheet(dataPemasukan);
                    XLSX.utils.book_append_sheet(workbook, wsPemasukan, "Pemasukan");
                }

                if (dataPengeluaran.length > 0) {
                    const wsPengeluaran = XLSX.utils.json_to_sheet(dataPengeluaran);
                    XLSX.utils.book_append_sheet(workbook, wsPengeluaran, "Pengeluaran");
                }

                XLSX.writeFile(workbook, `Laporan_Keuangan_CAK_AGUS_${new Date().toISOString().slice(0,10)}.xlsx`);
                alert("Laporan Excel dengan format 2 Sheet berhasil diunduh!");

            } catch (error) {
                console.error("Gagal export:", error);
                alert("Terjadi kesalahan saat export: " + error.message);
            } finally {
                btnExport.innerHTML = originalText;
                btnExport.disabled = false;
            }
        });
    }

    const btnHapusSemua = document.getElementById('btnHapusSemua');
    if (btnHapusSemua) {
        btnHapusSemua.addEventListener('click', async () => {
            try {
                const querySnapshot = await getDocs(collection(db, "transaksi"));
                if (querySnapshot.empty) {
                    alert("Riwayat transaksi sudah kosong!");
                    return;
                }
                const ketik = prompt(`PERINGATAN: ${querySnapshot.size.toLocaleString('id-ID')} transaksi akan dihapus PERMANEN (bukan hanya yang tampil di tabel).\n\nTips: klik Export dulu untuk cadangan.\nKetik HAPUS lalu OK untuk melanjutkan.`);
                if ((ketik || '').trim() !== 'HAPUS') return;

                const originalText = btnHapusSemua.innerHTML;
                btnHapusSemua.disabled = true;

                const semuaDoc = querySnapshot.docs;
                for (let i = 0; i < semuaDoc.length; i += 400) {
                    const batch = writeBatch(db);
                    semuaDoc.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
                    await batch.commit();
                    btnHapusSemua.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> ${Math.min(i + 400, semuaDoc.length)}/${semuaDoc.length}`;
                }
                alert("Semua riwayat transaksi berhasil dihapus!");

                btnHapusSemua.innerHTML = originalText;
                btnHapusSemua.disabled = false;
            } catch (error) {
                console.error(error);
                alert("Terjadi kesalahan: " + error.message);
            }
        });
    }
});

function filterDataList(rentang) {
    const keyword = document.getElementById('searchTransaksi').value.toLowerCase().trim();
    const filterKategori = document.getElementById('filterKategori').value;
    const filterMetode = document.getElementById('filterMetode').value;
    const [dari, sampai] = rentang || getRentangTanggal();

    return semuaTransaksiList.filter(item => {
        const matchKeyword = String(item.nama || '').toLowerCase().includes(keyword)
            || String(item.jenis || '').toLowerCase().includes(keyword)
            || String(item.admin || '').toLowerCase().includes(keyword);

        let matchTanggal = true;
        if (dari || sampai) {
            const t = new Date(item.tanggal);
            matchTanggal = !isNaN(t) && (!dari || t >= dari) && (!sampai || t < sampai);
        }
        
        let matchKategori = true;
        if (filterKategori !== 'Semua') {
            if (filterKategori === 'Pengeluaran') {
                matchKategori = item.jenis === 'Pengeluaran';
            } else {
                matchKategori = item.jenis === 'Pemasukan' && item.nama.includes(filterKategori);
            }
        }

        let matchMetode = true;
        if (filterMetode !== 'Semua') {
            const itemMetode = item.metode || 'Cash';
            matchMetode = itemMetode === filterMetode;
        }

        return matchKeyword && matchKategori && matchMetode && matchTanggal;
    });
}

const BARIS_PER_HALAMAN = 100;
let batasTampil = BARIS_PER_HALAMAN;

function terapkanFilterTransaksi(e) {
    // Filter diubah pengguna -> mulai lagi dari 100 baris pertama
    if (e && e.type) batasTampil = BARIS_PER_HALAMAN;
    const filteredData = filterDataList();
    renderTabelTransaksi(filteredData);
    renderAnalisis(filteredData);
}

window.muatLebihBanyak = function() {
    batasTampil += BARIS_PER_HALAMAN;
    terapkanFilterTransaksi();
};

// ====================================================
// ANALISIS: perbandingan periode, tren, produk terlaris, komposisi
// ====================================================
const hitungRingkas = (list) => {
    let masuk = 0, keluar = 0;
    list.forEach((i) => { const t = Number(i.total) || 0; if (i.jenis === 'Pemasukan') masuk += t; else keluar += t; });
    return { masuk, keluar, laba: masuk - keluar };
};

// Rentang pembanding (periode sebelumnya dengan panjang sama)
function rentangSebelumnya([dari, sampai]) {
    if (!dari || !sampai) return null;
    const panjang = sampai - dari;
    const mode = document.getElementById('filterPeriode')?.value;
    if (mode === 'bulan_ini') {
        const s = new Date(dari.getFullYear(), dari.getMonth() - 1, 1);
        return [s, new Date(s.getFullYear(), s.getMonth(), 1 + Math.round(panjang / 86400000))];
    }
    return [new Date(dari.getTime() - panjang), dari];
}

function badgeDelta(sekarang, sebelum, naikBaik = true) {
    if (sebelum === null) return '';
    if (sebelum === 0 && sekarang === 0) return '<span class="text-slate-400">sama seperti periode lalu</span>';
    if (sebelum === 0) return '<span class="text-indigo-500 font-semibold">baru, periode lalu kosong</span>';
    const persen = ((sekarang - sebelum) / Math.abs(sebelum)) * 100;
    if (Math.abs(persen) < 0.5) return '<span class="text-slate-400">sama seperti periode lalu</span>';
    const naik = persen > 0;
    const baik = naik === naikBaik;
    return `<span class="font-semibold ${baik ? 'text-emerald-600' : 'text-rose-600'}"><i class="fa-solid ${naik ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'} mr-0.5"></i>${Math.abs(persen).toFixed(0)}%</span> <span class="text-slate-400">vs periode lalu</span>`;
}

const kunciTanggal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function renderTren(list) {
    const wadah = document.getElementById('chartTren');
    const judul = document.getElementById('judulTren');
    if (!wadah) return;
    const data = list.filter((i) => !isNaN(new Date(i.tanggal)));
    if (data.length === 0) { wadah.innerHTML = '<p class="text-xs text-slate-400 py-10 text-center">Belum ada data untuk digrafikkan.</p>'; return; }

    const tgl = data.map((i) => new Date(i.tanggal));
    const min = new Date(Math.min(...tgl)), max = new Date(Math.max(...tgl));
    const hariSpan = Math.round((new Date(max.getFullYear(), max.getMonth(), max.getDate()) - new Date(min.getFullYear(), min.getMonth(), min.getDate())) / 86400000) + 1;
    const perBulan = hariSpan > 62;
    if (judul) judul.textContent = perBulan ? 'Tren per bulan' : 'Tren per hari';

    const ember = new Map();
    const kunci = (d) => perBulan ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : kunciTanggal(d);
    // isi semua slot supaya hari/bulan kosong tetap tampil
    if (perBulan) {
        for (let d = new Date(min.getFullYear(), min.getMonth(), 1); d <= max; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) ember.set(kunci(d), { d: new Date(d), masuk: 0, keluar: 0 });
    } else {
        for (let d = new Date(min.getFullYear(), min.getMonth(), min.getDate()); d <= max; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) ember.set(kunci(d), { d: new Date(d), masuk: 0, keluar: 0 });
    }
    data.forEach((i) => {
        const b = ember.get(kunci(new Date(i.tanggal)));
        if (!b) return;
        const t = Number(i.total) || 0;
        if (i.jenis === 'Pemasukan') b.masuk += t; else b.keluar += t;
    });
    const batang = [...ember.values()];
    const puncak = Math.max(1, ...batang.map((b) => Math.max(b.masuk, b.keluar)));
    const ringkasUang = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(Math.round(n));

    const W = Math.max(320, batang.length * (perBulan ? 56 : 22)), H = 170, padB = 22, padT = 8, padL = 34;
    const lebarSlot = (W - padL) / batang.length, lebarBar = Math.max(3, Math.min(14, lebarSlot / 2.6));
    const y = (v) => padT + (H - padT - padB) * (1 - v / puncak);
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Grafik pemasukan dan pengeluaran">`;
    [0, 0.5, 1].forEach((f) => {
        const yy = y(puncak * f);
        svg += `<line x1="${padL}" x2="${W}" y1="${yy}" y2="${yy}" stroke="#e2e8f0" stroke-width="1"/><text x="${padL - 4}" y="${yy + 3}" text-anchor="end" font-size="9" fill="#94a3b8">${ringkasUang(puncak * f)}</text>`;
    });
    const langkahLabel = Math.max(1, Math.ceil(batang.length / (perBulan ? 12 : 10)));
    batang.forEach((b, idx) => {
        const cx = padL + lebarSlot * idx + lebarSlot / 2;
        const tip = `${perBulan ? b.d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : b.d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}\nMasuk ${formatRupiah(b.masuk)}\nKeluar ${formatRupiah(b.keluar)}`;
        svg += `<g><title>${tip}</title>`;
        svg += `<rect x="${cx - lebarBar - 0.5}" y="${y(b.masuk)}" width="${lebarBar}" height="${H - padB - y(b.masuk)}" rx="2" fill="#10b981"/>`;
        svg += `<rect x="${cx + 0.5}" y="${y(b.keluar)}" width="${lebarBar}" height="${H - padB - y(b.keluar)}" rx="2" fill="#f43f5e"/>`;
        svg += `<rect x="${cx - lebarSlot / 2}" y="${padT}" width="${lebarSlot}" height="${H - padT - padB}" fill="transparent"/></g>`;
        if (idx % langkahLabel === 0) {
            const lbl = perBulan ? b.d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }) : b.d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
            svg += `<text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="9" fill="#64748b">${lbl}</text>`;
        }
    });
    svg += '</svg>';
    wadah.innerHTML = `<div class="overflow-x-auto"><div style="min-width:${W}px">${svg}</div></div>`;
}

function renderTerlaris(list) {
    const wadah = document.getElementById('listTerlaris');
    if (!wadah) return;
    const peta = new Map();
    list.filter((i) => i.jenis === 'Pemasukan').forEach((i) => {
        const { nama } = pecahNama(i.nama);
        const k = nama.trim().toLowerCase();
        if (!k) return;
        const e = peta.get(k) || { nama: nama.trim(), qty: 0, total: 0 };
        e.qty += Number(i.jumlah) || 1;
        e.total += Number(i.total) || 0;
        peta.set(k, e);
    });
    const top = [...peta.values()].sort((a, b) => b.total - a.total).slice(0, 5);
    if (top.length === 0) { wadah.innerHTML = '<p class="text-xs text-slate-400 py-6 text-center">Belum ada penjualan.</p>'; return; }
    const maks = top[0].total || 1;
    wadah.innerHTML = top.map((t, n) => `
        <div>
            <div class="flex items-baseline justify-between gap-2 text-xs">
                <span class="font-semibold text-slate-700 truncate"><span class="text-slate-400 mr-1">${n + 1}.</span>${escapeHtml(t.nama)}</span>
                <span class="font-bold text-slate-800 whitespace-nowrap">${formatRupiah(t.total)}</span>
            </div>
            <div class="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full bg-indigo-500" style="width:${Math.max(3, t.total / maks * 100)}%"></div></div>
            <p class="text-[10px] text-slate-400 mt-0.5">${t.qty.toLocaleString('id-ID')} terjual</p>
        </div>`).join('');
}

function renderKomposisi(list) {
    const wadah = document.getElementById('listKomposisi');
    if (!wadah) return;
    const kat = new Map();
    let cash = 0, qris = 0, total = 0;
    list.filter((i) => i.jenis === 'Pemasukan').forEach((i) => {
        const t = Number(i.total) || 0;
        total += t;
        if ((i.metode || 'Cash') === 'QRIS') qris += t; else cash += t;
        const k = pecahNama(i.nama).kategori || 'Lainnya';
        kat.set(k, (kat.get(k) || 0) + t);
    });
    if (total === 0) { wadah.innerHTML = '<p class="text-xs text-slate-400 py-6 text-center">Belum ada pemasukan.</p>'; return; }
    const baris = (label, nilai, warna) => `
        <div>
            <div class="flex justify-between text-xs"><span class="font-semibold text-slate-700">${escapeHtml(label)}</span><span class="text-slate-500">${(nilai / total * 100).toFixed(0)}% • ${formatRupiah(nilai)}</span></div>
            <div class="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full ${warna}" style="width:${Math.max(2, nilai / total * 100)}%"></div></div>
        </div>`;
    const warnaKat = ['bg-violet-500', 'bg-blue-500', 'bg-orange-500', 'bg-teal-500', 'bg-slate-400'];
    const urut = [...kat.entries()].sort((a, b) => b[1] - a[1]);
    wadah.innerHTML = `
        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Per kategori</p>
        ${urut.map(([k, v], n) => baris(k, v, warnaKat[n % warnaKat.length])).join('')}
        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">Cara bayar</p>
        ${baris('Tunai', cash, 'bg-emerald-500')}${baris('QRIS', qris, 'bg-cyan-500')}`;
}

function renderStatistikCepat(list) {
    const wadah = document.getElementById('statCepat');
    if (!wadah) return;
    const perHari = new Map();
    const perAdmin = new Map();
    let trx = 0;
    list.forEach((i) => {
        const d = new Date(i.tanggal);
        if (i.jenis !== 'Pemasukan' || isNaN(d)) return;
        trx++;
        const t = Number(i.total) || 0;
        perHari.set(kunciTanggal(d), (perHari.get(kunciTanggal(d)) || 0) + t);
        const a = (i.admin || '').trim();
        if (a) perAdmin.set(a, (perAdmin.get(a) || 0) + 1);
    });
    if (perHari.size === 0) { wadah.innerHTML = ''; return; }
    const hari = [...perHari.entries()];
    const rata = hari.reduce((s, [, v]) => s + v, 0) / hari.length;
    const [tglTerbaik, nilaiTerbaik] = hari.sort((a, b) => b[1] - a[1])[0];
    const [y, m, d] = tglTerbaik.split('-').map(Number);
    const teks = new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    const adminTeratas = [...perAdmin.entries()].sort((a, b) => b[1] - a[1])[0];
    const kotak = (ikon, label, nilai, sub) => `
        <div class="bg-white border border-slate-200/80 rounded-2xl p-3">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400"><i class="fa-solid ${ikon} mr-1"></i>${label}</p>
            <p class="text-sm sm:text-base font-black text-slate-900 mt-0.5">${nilai}</p>
            <p class="text-[10px] text-slate-400">${sub}</p>
        </div>`;
    wadah.innerHTML =
        kotak('fa-calendar-day', 'Rata-rata / hari', formatRupiah(rata), `${hari.length} hari ada penjualan`) +
        kotak('fa-trophy', 'Hari terbaik', formatRupiah(nilaiTerbaik), teks) +
        kotak('fa-receipt', 'Jumlah transaksi', trx.toLocaleString('id-ID'), `rata-rata ${formatRupiah(trx ? hari.reduce((s, [, v]) => s + v, 0) / trx : 0)} / transaksi`) +
        kotak('fa-user-check', 'Admin tersibuk', adminTeratas ? escapeHtml(adminTeratas[0]) : '-', adminTeratas ? `${adminTeratas[1].toLocaleString('id-ID')} transaksi dicatat` : 'belum ada data admin');
}

function renderAnalisis(list) {
    const panel = document.getElementById('panelAnalisis');
    if (!panel || panel.classList.contains('hidden')) return;

    // Perbandingan dengan periode sebelumnya (filter lain tetap berlaku)
    const rentang = getRentangTanggal();
    const rb = rentangSebelumnya(rentang);
    const sebelum = rb ? hitungRingkas(filterDataList(rb)) : null;
    const kini = hitungRingkas(list);
    const isi = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    isi('deltaMasuk', badgeDelta(kini.masuk, sebelum && sebelum.masuk, true));
    isi('deltaKeluar', badgeDelta(kini.keluar, sebelum && sebelum.keluar, false));
    isi('deltaLaba', badgeDelta(kini.laba, sebelum && sebelum.laba, true));

    renderStatistikCepat(list);
    renderTren(list);
    renderTerlaris(list);
    renderKomposisi(list);
}

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btnToggleAnalisis');
    const panel = document.getElementById('panelAnalisis');
    if (!btn || !panel) return;
    let buka = true;
    try { buka = localStorage.getItem('analisisBuka') !== '0'; } catch {}
    const terapkan = () => {
        panel.classList.toggle('hidden', !buka);
        btn.setAttribute('aria-expanded', String(buka));
        btn.querySelector('span').textContent = buka ? 'Sembunyikan analisis' : 'Tampilkan analisis';
        btn.querySelector('i').className = `fa-solid ${buka ? 'fa-chevron-up' : 'fa-chevron-down'} text-[10px]`;
    };
    terapkan();
    btn.addEventListener('click', () => {
        buka = !buka;
        try { localStorage.setItem('analisisBuka', buka ? '1' : '0'); } catch {}
        terapkan();
        if (buka) renderAnalisis(filterDataList());
    });
});

// Fungsi Bantuan untuk Cek Tanggal "Hari Ini" atau "Kemarin"
function getRelativeDateString(dateObj) {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const isToday = dateObj.getDate() === today.getDate() && dateObj.getMonth() === today.getMonth() && dateObj.getFullYear() === today.getFullYear();
    const isYesterday = dateObj.getDate() === yesterday.getDate() && dateObj.getMonth() === yesterday.getMonth() && dateObj.getFullYear() === yesterday.getFullYear();

    if (isToday) return "Hari Ini";
    if (isYesterday) return "Kemarin";
    
    return dateObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function renderTabelTransaksi(dataArray) {
    const tbody = document.getElementById('tableBody');
    const listMobile = document.getElementById('listMobile');
    if (!tbody) return;

    const set = (id, teks) => { const el = document.getElementById(id); if (el) el.innerText = teks; };

    // Ringkasan total (mengikuti filter) + subtotal per hari
    let totalTunai = 0, totalQris = 0, totalPengeluaran = 0;
    const perHari = {};
    const kunciHari = (item) => new Date(item.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

    dataArray.forEach((item) => {
        const total = Number(item.total) || 0;
        const hari = (perHari[kunciHari(item)] ||= { masuk: 0, keluar: 0 });
        if (item.jenis === 'Pemasukan') {
            hari.masuk += total;
            if ((item.metode || 'Cash') === 'QRIS') totalQris += total; else totalTunai += total;
        } else {
            hari.keluar += total;
            totalPengeluaran += total;
        }
    });

    const laba = totalTunai + totalQris - totalPengeluaran;
    set('totalTunai', formatRupiah(totalTunai));
    set('totalQris', formatRupiah(totalQris));
    set('totalPengeluaran', formatRupiah(totalPengeluaran));
    set('totalLaba', formatRupiah(laba));
    set('labaLabel', laba < 0 ? 'Rugi' : 'Laba Bersih');
    const elLaba = document.getElementById('totalLaba');
    if (elLaba) {
        elLaba.classList.toggle('text-rose-600', laba < 0);
        elLaba.classList.toggle('text-slate-900', laba >= 0);
    }
    const periode = PERIODE_LABEL[document.getElementById('filterPeriode')?.value || 'semua'];
    set('infoFilter', `Ringkasan di atas mengikuti filter: ${periode} • ${dataArray.length} transaksi`);

    if (dataArray.length === 0) {
        const kosong = `<i class="fa-solid fa-folder-open text-4xl mb-3 block"></i>Tidak ada transaksi yang cocok dengan filter.<br><span class="text-xs">Coba ubah periode atau klik tombol reset filter.</span>`;
        tbody.innerHTML = `<tr><td colspan="9" class="p-8 text-center text-slate-400">${kosong}</td></tr>`;
        if (listMobile) listMobile.innerHTML = `<div class="p-8 text-center text-slate-400">${kosong}</div>`;
        return;
    }

    let lastDateStr = '';
    const html = [];
    const htmlMobile = [];
    const tampil = dataArray.slice(0, batasTampil);

    tampil.forEach((item) => {
        const isIncome = item.jenis === 'Pemasukan';
        const metode = item.metode || 'Cash';
        const itemDate = new Date(item.tanggal);
        const itemDateStr = kunciHari(item);

        // Pemisah tanggal + subtotal hari itu
        if (itemDateStr !== lastDateStr) {
            const h = perHari[itemDateStr];
            html.push(`
                <tr class="bg-indigo-50/50 border-y border-indigo-100">
                    <td colspan="9" class="px-4 py-2 text-xs font-bold text-indigo-700 tracking-wider">
                        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                            <span><i class="fa-regular fa-calendar mr-1.5"></i> ${getRelativeDateString(itemDate)}</span>
                            <span class="font-semibold text-[11px] normal-case tracking-normal">
                                <span class="text-emerald-600">Masuk ${formatRupiah(h.masuk)}</span>
                                <span class="text-slate-300 mx-1">•</span>
                                <span class="text-rose-600">Keluar ${formatRupiah(h.keluar)}</span>
                            </span>
                        </div>
                    </td>
                </tr>`);
            htmlMobile.push(`
                <div class="bg-indigo-50/70 px-4 py-2 text-xs font-bold text-indigo-700">
                    <div><i class="fa-regular fa-calendar mr-1.5"></i> ${getRelativeDateString(itemDate)}</div>
                    <div class="mt-0.5 font-semibold text-[11px]"><span class="text-emerald-600">Masuk ${formatRupiah(h.masuk)}</span><span class="text-slate-300 mx-1">•</span><span class="text-rose-600">Keluar ${formatRupiah(h.keluar)}</span></div>
                </div>`);
            lastDateStr = itemDateStr;
        }

        const badgeClass = isIncome ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200';
        const iconClass = isIncome ? 'fa-arrow-down' : 'fa-arrow-up';
        const { kategori, nama } = pecahNama(item.nama);
        const kategoriChip = kategori
            ? `<span class="inline-block mr-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold border ${KATEGORI_STYLE[kategori] || 'bg-slate-100 text-slate-600 border-slate-200'}">${escapeHtml(kategori)}</span>`
            : '';
        const metodeChip = metode === 'QRIS'
            ? `<span class="px-2 py-0.5 rounded-md text-[11px] font-bold bg-cyan-50 text-cyan-600 border border-cyan-200"><i class="fa-solid fa-qrcode mr-1"></i>QRIS</span>`
            : `<span class="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200"><i class="fa-solid fa-money-bill-wave mr-1"></i>Tunai</span>`;
        const waktu = isNaN(itemDate) ? '-' : itemDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

        html.push(`
            <tr class="hover:bg-slate-50/80 transition-colors border-b border-slate-100 last:border-0">
                <td class="p-3.5 sm:p-4 text-slate-500 whitespace-nowrap text-xs">${waktu}</td>
                <td class="p-3.5 sm:p-4 whitespace-nowrap">
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeClass} inline-flex items-center"><i class="fa-solid ${iconClass} mr-1"></i> ${escapeHtml(item.jenis)}</span>
                </td>
                <td class="p-3.5 sm:p-4 font-medium text-slate-800">${kategoriChip}${escapeHtml(nama)}</td>
                <td class="p-3.5 sm:p-4 text-slate-500">${isIncome && item.jumlah ? `<span class="bg-slate-100 px-2 py-0.5 rounded text-xs">${escapeHtml(item.jumlah)}x</span>` : '-'}</td>
                <td class="p-3.5 sm:p-4 text-slate-500">${isIncome ? formatRupiah(item.harga) : '-'}</td>
                <td class="p-3.5 sm:p-4 whitespace-nowrap">${metodeChip}</td>
                <td class="p-3.5 sm:p-4 text-slate-500 text-xs whitespace-nowrap">${item.admin ? `<i class="fa-regular fa-user mr-1"></i>${escapeHtml(item.admin)}` : '-'}</td>
                <td class="p-3.5 sm:p-4 font-bold text-right whitespace-nowrap ${isIncome ? 'text-emerald-600' : 'text-rose-600'}">${isIncome ? '+' : '−'} ${formatRupiah(item.total)}</td>
                <td class="p-3.5 sm:p-4 text-center space-x-1 whitespace-nowrap">
                    <button onclick="bukaModalEditTransaksi('${item.id}')" class="bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white px-2.5 py-2 rounded-xl transition-all shadow-sm" title="Edit"><i class="fa-solid fa-pen text-xs"></i></button>
                    <button onclick="hapusData('${item.id}')" class="bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white px-2.5 py-2 rounded-xl transition-all shadow-sm" title="Hapus"><i class="fa-solid fa-trash-can text-xs"></i></button>
                </td>
            </tr>`);

        // Kartu untuk layar kecil
        const qtyTeks = isIncome && item.jumlah ? `<span>${escapeHtml(item.jumlah)} × ${formatRupiah(item.harga)}</span>` : '';
        htmlMobile.push(`
            <div class="px-4 py-3.5 flex gap-3 items-start">
                <div class="mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isIncome ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}"><i class="fa-solid ${iconClass} text-sm"></i></div>
                <div class="min-w-0 flex-1">
                    <div class="flex items-start justify-between gap-3">
                        <p class="font-semibold text-slate-800 text-sm leading-snug break-words min-w-0">${kategoriChip}${escapeHtml(nama)}</p>
                        <p class="font-bold text-sm whitespace-nowrap ${isIncome ? 'text-emerald-600' : 'text-rose-600'}">${isIncome ? '+' : '−'} ${formatRupiah(item.total)}</p>
                    </div>
                    <div class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                        <span>${waktu}</span>${metodeChip}${qtyTeks}${item.admin ? `<span><i class="fa-regular fa-user mr-1"></i>${escapeHtml(item.admin)}</span>` : ''}
                    </div>
                </div>
                <div class="flex flex-col gap-1.5 shrink-0">
                    <button onclick="bukaModalEditTransaksi('${item.id}')" class="w-9 h-9 bg-indigo-50 text-indigo-600 active:bg-indigo-600 active:text-white rounded-xl transition-all" title="Edit" aria-label="Edit"><i class="fa-solid fa-pen text-xs"></i></button>
                    <button onclick="hapusData('${item.id}')" class="w-9 h-9 bg-rose-50 text-rose-600 active:bg-rose-600 active:text-white rounded-xl transition-all" title="Hapus" aria-label="Hapus"><i class="fa-solid fa-trash-can text-xs"></i></button>
                </div>
            </div>`);
    });

    tbody.innerHTML = html.join('');
    if (listMobile) listMobile.innerHTML = htmlMobile.join('');

    const footer = document.getElementById('footerTabel');
    if (footer) {
        const sisa = dataArray.length - tampil.length;
        footer.innerHTML = sisa > 0
            ? `<p class="text-[11px] text-slate-400 mb-2">Menampilkan ${tampil.length.toLocaleString('id-ID')} dari ${dataArray.length.toLocaleString('id-ID')} transaksi (total di atas tetap dihitung dari semuanya)</p>
               <button type="button" onclick="muatLebihBanyak()" class="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 text-xs font-bold rounded-xl border border-indigo-200 cursor-pointer">Tampilkan ${Math.min(BARIS_PER_HALAMAN, sisa)} berikutnya</button>`
            : '';
    }
}

const q = query(collection(db, "transaksi"), orderBy("tanggal", "desc"));
onSnapshot(q, (querySnapshot) => {
    semuaTransaksiList = [];
    cacheTransaksi = {};
    
    querySnapshot.forEach((docSnap) => {
        const item = docSnap.data();
        const docId = docSnap.id;
        cacheTransaksi[docId] = item;
        semuaTransaksiList.push({ id: docId, ...item });
    });

    terapkanFilterTransaksi();
});
// ====================================================
// FITUR MODAL BACKDATE (INPUT DATA MASA LALU DI DASHBOARD)
// ====================================================

window.bukaModalBackdate = function() {
    const modal = document.getElementById('modalBackdate');
    if(modal) {
        // Set default waktu ke kemarin (H-1) saat modal dibuka agar user tidak lupa
        const inputWaktu = document.getElementById('bdWaktu');
        const kemarin = new Date();
        kemarin.setDate(kemarin.getDate() - 1);
        kemarin.setMinutes(kemarin.getMinutes() - kemarin.getTimezoneOffset());
        inputWaktu.value = kemarin.toISOString().slice(0, 16);
        
        modal.classList.remove('hidden');
    }
};

window.tutupModalBackdate = function() {
    const modal = document.getElementById('modalBackdate');
    if(modal) {
        modal.classList.add('hidden');
        document.getElementById('formBackdate').reset();
    }
};

const formBackdate = document.getElementById('formBackdate');
if(formBackdate) {
    formBackdate.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const waktuManual = document.getElementById('bdWaktu').value;
        const jenis = document.getElementById('bdJenis').value;
        const metode = document.getElementById('bdMetode').value;
        const nama = document.getElementById('bdNama').value.trim();
        const qtyRaw = document.getElementById('bdQty').value;
        const total = parseFloat(document.getElementById('bdTotal').value);
        
        // Logika Qty & Harga Satuan
        let jumlahQty = parseInt(qtyRaw);
        if (isNaN(jumlahQty) || jumlahQty < 1 || jenis === 'Pengeluaran') {
            jumlahQty = null;
        }
        
        let hargaSatuan = total;
        if (jumlahQty !== null && jumlahQty > 0) {
            hargaSatuan = total / jumlahQty;
        }
        
        const tanggalFix = waktuManual ? new Date(waktuManual).toISOString() : new Date().toISOString();
        
        const btnSubmit = document.getElementById('btnSubmitBackdate');
        const originalText = btnSubmit.innerHTML;
        btnSubmit.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> MENYIMPAN...';
        btnSubmit.disabled = true;

        try {
            await addDoc(collection(db, "transaksi"), {
                tanggal: tanggalFix,
                jenis: jenis,
                nama: nama,
                jumlah: jumlahQty,
                harga: hargaSatuan,
                metode: metode,
                total: total,
                admin: sessionStorage.getItem('adminName') || 'Admin'
            });
            
            tutupModalBackdate();
            // Alert opsional
            alert("Data berhasil ditambahkan ke riwayat masa lalu.");
            
        } catch (error) {
            console.error("Gagal simpan backdate:", error);
            alert("Gagal menyimpan data!");
        } finally {
            btnSubmit.innerHTML = originalText;
            btnSubmit.disabled = false;
        }
    });
}