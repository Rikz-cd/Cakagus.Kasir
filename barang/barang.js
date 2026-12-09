import { db } from '../firebase-config.js';
import { collection, addDoc, onSnapshot, query, orderBy, deleteDoc, updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

// Proteksi halaman admin
if (sessionStorage.getItem('isLoggedIn') !== 'true') window.location.href = '../index.html';

const formatRupiah = (angka) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(angka);

let cacheBarang = {};
let listBarangArray = [];

window.hapusBarang = async function(id) {
    if(confirm("Yakin ingin menghapus item ini?")) {
        try {
            await deleteDoc(doc(db, "daftar_barang", id));
        } catch (error) {
            console.error("Gagal hapus barang:", error);
            alert("Gagal menghapus barang.");
        }
    }
};

window.bukaModalBarang = function(id) {
    const item = cacheBarang[id];
    if(!item) return;
    document.getElementById('editIdBarang').value = id;
    
    // Default fallback ke Barang ATK jika tidak ada kategori di database lama, 
    // jika data lama adalah "Minuman / Makanan", sesuaikan ke "Minuman"
    let cat = item.kategori || 'Barang ATK';
    if(cat === 'Minuman / Makanan') cat = 'Minuman';

    document.getElementById('editKategoriBarang').value = cat; 
    document.getElementById('editNamaBarang').value = item.nama;
    document.getElementById('editHargaBarang').value = item.harga;
    document.getElementById('modalEditBarang').classList.remove('hidden');
};

window.tutupModalBarang = function() {
    document.getElementById('modalEditBarang').classList.add('hidden');
};

document.getElementById('formEditBarang').addEventListener('submit', async function(e) {
    e.preventDefault();
    const id = document.getElementById('editIdBarang').value;
    const kategori = document.getElementById('editKategoriBarang').value;
    const nama = document.getElementById('editNamaBarang').value;
    const harga = parseFloat(document.getElementById('editHargaBarang').value);

    try {
        await updateDoc(doc(db, "daftar_barang", id), { kategori, nama, harga });
        tutupModalBarang();
    } catch (error) {
        console.error("Gagal update barang:", error);
        alert("Gagal memperbarui data barang.");
    }
});

document.getElementById('formBarang').addEventListener('submit', async function(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...`;
    btn.disabled = true;

    try {
        await addDoc(collection(db, "daftar_barang"), {
            kategori: document.getElementById('kategoriBarang').value,
            nama: document.getElementById('namaBarang').value,
            harga: parseFloat(document.getElementById('hargaBarang').value)
        });
        document.getElementById('formBarang').reset();
    } catch (error) {
        console.error("Gagal simpan barang:", error);
        alert("Gagal menyimpan barang.");
    } finally {
        btn.innerHTML = `<i class="fa-solid fa-plus mr-1"></i> Simpan`;
        btn.disabled = false;
    }
});

// Fungsi untuk merender tabel barang
function renderTabelBarang(dataArray) {
    const tbody = document.getElementById('tableBarangBody');
    const listMobile = document.getElementById('listBarangMobile');
    if (dataArray.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="p-8 text-center text-slate-400"><i class="fa-solid fa-box-open text-3xl mb-2 block"></i>Belum ada data barang.</td></tr>';
        if (listMobile) listMobile.innerHTML = '<div class="p-8 text-center text-slate-400"><i class="fa-solid fa-box-open text-3xl mb-2 block"></i>Belum ada data barang.</div>';
        return;
    }

    const htmlRows = [];
    const htmlCards = [];
    dataArray.forEach(({ id, kategori, nama, harga }) => {
        // Tentukan warna badge berdasarkan Kategori
        let namaKategori = kategori || 'Barang ATK'; 
        // Jika ada data lama dengan nama panjang, kita render labelnya tetap singkat
        if(namaKategori === 'Minuman / Makanan') namaKategori = 'Minuman';

        let badgeColor = 'bg-slate-100 text-slate-700 border-slate-200'; // Default / Lainnya
        
        if (namaKategori === 'Barang ATK') {
            badgeColor = 'bg-blue-50 text-blue-600 border-blue-200';
        } else if (namaKategori === 'Minuman') {
            badgeColor = 'bg-orange-50 text-orange-600 border-orange-200';
        }

        htmlCards.push(`
            <div class="px-4 py-3.5 flex items-center gap-3">
                <div class="min-w-0 flex-1">
                    <p class="font-semibold text-slate-800 text-sm leading-snug break-words">${nama}</p>
                    <div class="mt-1.5 flex items-center gap-2">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeColor} inline-block">${namaKategori}</span>
                        <span class="text-emerald-600 font-bold text-sm">${formatRupiah(harga)}</span>
                    </div>
                </div>
                <button onclick="bukaModalBarang('${id}')" class="w-10 h-10 shrink-0 bg-indigo-50 text-indigo-600 active:bg-indigo-600 active:text-white rounded-xl transition-all" title="Edit Item" aria-label="Edit"><i class="fa-solid fa-pen text-xs"></i></button>
                <button onclick="hapusBarang('${id}')" class="w-10 h-10 shrink-0 bg-rose-50 text-rose-600 active:bg-rose-600 active:text-white rounded-xl transition-all" title="Hapus Item" aria-label="Hapus"><i class="fa-solid fa-trash-can text-xs"></i></button>
            </div>`);

        htmlRows.push(`
            <tr class="border-b border-slate-100 hover:bg-slate-50/80 transition-colors">
                <td class="p-3.5 sm:p-4">
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeColor} inline-block">${namaKategori}</span>
                </td>
                <td class="p-3.5 sm:p-4 font-medium text-slate-800">${nama}</td>
                <td class="p-3.5 sm:p-4 text-emerald-600 font-bold">${formatRupiah(harga)}</td>
                <td class="p-3.5 sm:p-4 text-center space-x-1 whitespace-nowrap">
                    <button onclick="bukaModalBarang('${id}')" class="bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white px-3 py-2 rounded-xl transition-all shadow-sm" title="Edit Item"><i class="fa-solid fa-pen text-xs"></i></button>
                    <button onclick="hapusBarang('${id}')" class="bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white px-3 py-2 rounded-xl transition-all shadow-sm" title="Hapus Item"><i class="fa-solid fa-trash-can text-xs"></i></button>
                </td>
            </tr>
        `);
    });

    tbody.innerHTML = htmlRows.join('');
    if (listMobile) listMobile.innerHTML = htmlCards.join('');
}

// === LOGIKA FILTER & PENCARIAN GABUNGAN ===
const searchInput = document.getElementById('searchMasterBarang');
const filterKategori = document.getElementById('filterKategoriBarang');

function terapkanFilterBarang() {
    const keyword = searchInput ? searchInput.value.toLowerCase().trim() : '';
    const kategoriValue = filterKategori ? filterKategori.value : 'Semua';

    const filtered = listBarangArray.filter(item => {
        // 1. Cek Keyword Nama Barang
        const matchKeyword = item.nama.toLowerCase().includes(keyword);
        
        // 2. Cek Kategori
        let matchKategori = true;
        if (kategoriValue !== 'Semua') {
            let itemCat = item.kategori || 'Barang ATK';
            // Normalisasi data lama agar cocok dengan filter baru
            if(itemCat === 'Minuman / Makanan') itemCat = 'Minuman';
            matchKategori = itemCat === kategoriValue;
        }

        // Return hanya jika cocok KEDUANYA
        return matchKeyword && matchKategori;
    });

    renderTabelBarang(filtered);
}

// Pasang Event Listener
if(searchInput) searchInput.addEventListener('input', terapkanFilterBarang);
if(filterKategori) filterKategori.addEventListener('change', terapkanFilterBarang);


// Ambil Data Realtime dari koleksi 'daftar_barang'
const q = query(collection(db, "daftar_barang"), orderBy("nama", "asc"));
onSnapshot(q, (snapshot) => {
    listBarangArray = [];
    cacheBarang = {};

    snapshot.forEach((docSnap) => {
        const item = docSnap.data();
        const id = docSnap.id;
        cacheBarang[id] = item;
        listBarangArray.push({ id, kategori: item.kategori, nama: item.nama, harga: item.harga });
    });

    // Panggil fungsi filter agar setiap ada data baru (atau data terhapus), tabel dirender ulang sesuai filter yang sedang aktif
    terapkanFilterBarang();
});