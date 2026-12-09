import { db } from '../firebase-config.js';
import { collection, getDocs, addDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

if (sessionStorage.getItem('isLoggedIn') !== 'true') window.location.href = '../index.html';

// Variabel Global
let daftarBarangList = [];
let selectedBarangHarga = 0;   
let selectedMinumanHarga = 0;  
let selectedLainnyaHarga = 0;  

// 1. Ambil Data Semua Barang dari Database
async function muatDaftarBarang() {
    try {
        const querySnapshot = await getDocs(collection(db, "daftar_barang"));
        querySnapshot.forEach((doc) => {
            daftarBarangList.push(doc.data());
        });
    } catch (error) {
        console.error("Gagal memuat barang:", error);
    }
}
muatDaftarBarang();

// 2. Logika Mengganti Tampilan Form Sesuai Kategori
const kategoriSelect = document.getElementById('kategoriPemasukan');
const sectionPrint = document.getElementById('sectionPrint');
const sectionAtk = document.getElementById('sectionAtk');
const sectionMinuman = document.getElementById('sectionMinuman');
const sectionLainnya = document.getElementById('sectionLainnya');

kategoriSelect.addEventListener('change', function() {
    const nilai = this.value;
    
    // Sembunyikan semua input dulu
    sectionPrint.classList.add('hidden');
    sectionAtk.classList.add('hidden');
    sectionMinuman.classList.add('hidden');
    sectionLainnya.classList.add('hidden');

    // Reset nilai form pencarian
    document.getElementById('searchBarang').value = "";
    document.getElementById('displayHarga').value = "Rp 0";
    selectedBarangHarga = 0;

    document.getElementById('searchMinuman').value = "";
    document.getElementById('displayHargaMinuman').value = "Rp 0";
    selectedMinumanHarga = 0;

    document.getElementById('searchLainnya').value = "";
    document.getElementById('displayHargaLainnya').value = "Rp 0";
    selectedLainnyaHarga = 0;

    // Tampilkan form yang sesuai
    if (nilai === 'Print/Fotocopy') {
        sectionPrint.classList.remove('hidden');
    } else if (nilai === 'Barang ATK') {
        sectionAtk.classList.remove('hidden');
    } else if (nilai === 'Minuman') {
        sectionMinuman.classList.remove('hidden');
    } else if (nilai === 'Lainnya') {
        sectionLainnya.classList.remove('hidden');
    }
});

// 3. Logika Tombol Metode Pembayaran (Cash / QRIS)
const btnCash = document.getElementById('btnCash');
const btnQris = document.getElementById('btnQris');
const inputMetodePembayaran = document.getElementById('metodePembayaranValue');

function setActivePayment(selectedMethod) {
    inputMetodePembayaran.value = selectedMethod;
    
    if (selectedMethod === 'Cash') {
        btnCash.className = "payment-btn flex-1 bg-white text-emerald-700 font-bold py-3 rounded-xl shadow-sm text-sm border border-emerald-200";
        btnQris.className = "payment-btn flex-1 text-slate-500 hover:text-slate-700 font-medium py-3 rounded-xl text-sm border border-transparent";
    } else {
        btnQris.className = "payment-btn flex-1 bg-white text-indigo-700 font-bold py-3 rounded-xl shadow-sm text-sm border border-indigo-200";
        btnCash.className = "payment-btn flex-1 text-slate-500 hover:text-slate-700 font-medium py-3 rounded-xl text-sm border border-transparent";
    }
}

btnCash.addEventListener('click', () => setActivePayment('Cash'));
btnQris.addEventListener('click', () => setActivePayment('QRIS'));


// 4. Fitur Filter Ketik Khusus BARANG ATK
const searchInput = document.getElementById('searchBarang');
const suggestionsBox = document.getElementById('suggestionsBox');
const displayHarga = document.getElementById('displayHarga');

searchInput.addEventListener('input', function() {
    const keyword = this.value.toLowerCase().trim();
    suggestionsBox.innerHTML = '';
    selectedBarangHarga = 0;
    displayHarga.value = 'Rp 0';

    if (keyword === '') {
        suggestionsBox.classList.add('hidden');
        return;
    }

    const filtered = daftarBarangList.filter(item => {
        let cat = item.kategori || 'Barang ATK';
        return item.nama.toLowerCase().includes(keyword) && cat === 'Barang ATK';
    });

    if (filtered.length === 0) {
        suggestionsBox.innerHTML = '<div class="p-3 text-slate-400 text-sm text-center">Barang ATK tidak ditemukan</div>';
        suggestionsBox.classList.remove('hidden');
        return;
    }

    filtered.forEach(item => {
        const div = document.createElement('div');
        div.className = 'p-3 hover:bg-slate-100 cursor-pointer text-sm text-slate-700 border-b border-slate-50 flex justify-between items-center transition-colors';
        div.innerHTML = `<span>${item.nama}</span> <span class="font-bold text-emerald-600">Rp ${item.harga.toLocaleString('id-ID')}</span>`;
        
        div.addEventListener('click', function() {
            searchInput.value = item.nama;
            selectedBarangHarga = item.harga;
            displayHarga.value = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(item.harga);
            suggestionsBox.classList.add('hidden');
        });

        suggestionsBox.appendChild(div);
    });

    suggestionsBox.classList.remove('hidden');
});

// 5. Fitur Filter Ketik Khusus MINUMAN
const searchMinuman = document.getElementById('searchMinuman');
const suggestionsMinuman = document.getElementById('suggestionsMinuman');
const displayHargaMinuman = document.getElementById('displayHargaMinuman');

searchMinuman.addEventListener('input', function() {
    const keyword = this.value.toLowerCase().trim();
    suggestionsMinuman.innerHTML = '';
    selectedMinumanHarga = 0;
    displayHargaMinuman.value = 'Rp 0';

    if (keyword === '') {
        suggestionsMinuman.classList.add('hidden');
        return;
    }

    const filtered = daftarBarangList.filter(item => {
        let cat = item.kategori || 'Barang ATK';
        if (cat === 'Minuman / Makanan') cat = 'Minuman'; // Penyelamat data lama
        
        return item.nama.toLowerCase().includes(keyword) && cat === 'Minuman';
    });

    if (filtered.length === 0) {
        suggestionsMinuman.innerHTML = '<div class="p-3 text-slate-400 text-sm text-center">Menu tidak ditemukan</div>';
        suggestionsMinuman.classList.remove('hidden');
        return;
    }

    filtered.forEach(item => {
        const div = document.createElement('div');
        div.className = 'p-3 hover:bg-slate-100 cursor-pointer text-sm text-slate-700 border-b border-slate-50 flex justify-between items-center transition-colors';
        div.innerHTML = `<span>${item.nama}</span> <span class="font-bold text-emerald-600">Rp ${item.harga.toLocaleString('id-ID')}</span>`;
        
        div.addEventListener('click', function() {
            searchMinuman.value = item.nama;
            selectedMinumanHarga = item.harga;
            displayHargaMinuman.value = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(item.harga);
            suggestionsMinuman.classList.add('hidden');
        });

        suggestionsMinuman.appendChild(div);
    });

    suggestionsMinuman.classList.remove('hidden');
});

// 6. Fitur Filter Ketik Khusus LAINNYA
const searchLainnya = document.getElementById('searchLainnya');
const suggestionsLainnya = document.getElementById('suggestionsLainnya');
const displayHargaLainnya = document.getElementById('displayHargaLainnya');

searchLainnya.addEventListener('input', function() {
    const keyword = this.value.toLowerCase().trim();
    suggestionsLainnya.innerHTML = '';
    selectedLainnyaHarga = 0;
    displayHargaLainnya.value = 'Rp 0';

    if (keyword === '') {
        suggestionsLainnya.classList.add('hidden');
        return;
    }

    const filtered = daftarBarangList.filter(item => {
        let cat = item.kategori || 'Barang ATK';
        return item.nama.toLowerCase().includes(keyword) && cat === 'Lainnya';
    });

    if (filtered.length === 0) {
        suggestionsLainnya.innerHTML = '<div class="p-3 text-slate-400 text-sm text-center">Item tidak ditemukan</div>';
        suggestionsLainnya.classList.remove('hidden');
        return;
    }

    filtered.forEach(item => {
        const div = document.createElement('div');
        div.className = 'p-3 hover:bg-slate-100 cursor-pointer text-sm text-slate-700 border-b border-slate-50 flex justify-between items-center transition-colors';
        div.innerHTML = `<span>${item.nama}</span> <span class="font-bold text-emerald-600">Rp ${item.harga.toLocaleString('id-ID')}</span>`;
        
        div.addEventListener('click', function() {
            searchLainnya.value = item.nama;
            selectedLainnyaHarga = item.harga;
            displayHargaLainnya.value = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(item.harga);
            suggestionsLainnya.classList.add('hidden');
        });

        suggestionsLainnya.appendChild(div);
    });

    suggestionsLainnya.classList.remove('hidden');
});

// Menutup kotak saran jika user mengklik di luar area saran
document.addEventListener('click', function(e) {
    if (!searchInput.contains(e.target) && !suggestionsBox.contains(e.target)) {
        suggestionsBox.classList.add('hidden');
    }
    if (!searchMinuman.contains(e.target) && !suggestionsMinuman.contains(e.target)) {
        suggestionsMinuman.classList.add('hidden');
    }
    if (!searchLainnya.contains(e.target) && !suggestionsLainnya.contains(e.target)) {
        suggestionsLainnya.classList.add('hidden');
    }
});

// 7. Menyimpan Transaksi Pemasukan ke Firestore Dashboard
document.getElementById('formPemasukan').addEventListener('submit', async function(e) {
    e.preventDefault();
    const kategori = kategoriSelect.value;
    
    if (!kategori) {
        alert("Pilih kategori pemasukan terlebih dahulu!");
        return;
    }

    // Nama admin yang sedang login (dipakai juga oleh chat AI)
    const namaAdmin = (sessionStorage.getItem('adminName') || 'Admin').trim() || 'Admin';

    let namaTransaksi = "";
    let totalHarga = 0;
    let jumlahQty = 0;
    let hargaSatuan = 0;

    if (kategori === 'Print/Fotocopy') {
        const jenisJasa = document.getElementById('selectJenisPrint').value;
        namaTransaksi = jenisJasa;
        jumlahQty = parseInt(document.getElementById('jumlahPrint').value);
        totalHarga = parseFloat(document.getElementById('hargaPrint').value);
        
        if (isNaN(totalHarga) || totalHarga <= 0) {
            alert("Masukkan total nominal/harga yang valid!");
            return;
        }
        if (isNaN(jumlahQty) || jumlahQty <= 0) {
            alert("Masukkan jumlah lembar / pcs yang valid!");
            return;
        }
        hargaSatuan = totalHarga / jumlahQty; 

    } else if (kategori === 'Barang ATK') {
        namaTransaksi = searchInput.value.trim();
        if (!namaTransaksi || selectedBarangHarga === 0) {
            alert("Pilih barang ATK yang valid dari daftar dropdown saran!");
            return;
        }
        jumlahQty = parseInt(document.getElementById('jumlah').value);
        hargaSatuan = selectedBarangHarga;
        totalHarga = jumlahQty * hargaSatuan;

    } else if (kategori === 'Minuman') {
        namaTransaksi = searchMinuman.value.trim();
        if (!namaTransaksi || selectedMinumanHarga === 0) {
            alert("Pilih menu minuman yang valid dari daftar dropdown saran!");
            return;
        }
        jumlahQty = parseInt(document.getElementById('jumlahMinuman').value);
        hargaSatuan = selectedMinumanHarga;
        totalHarga = jumlahQty * hargaSatuan;
        
    } else if (kategori === 'Lainnya') {
        namaTransaksi = searchLainnya.value.trim();
        if (!namaTransaksi || selectedLainnyaHarga === 0) {
            alert("Pilih barang dari daftar dropdown saran!");
            return;
        }
        jumlahQty = parseInt(document.getElementById('jumlahLainnya').value);
        hargaSatuan = selectedLainnyaHarga;
        totalHarga = jumlahQty * hargaSatuan;
    }

    if (isNaN(jumlahQty) || jumlahQty <= 0) {
        alert("Masukkan jumlah (Qty) yang valid, minimal 1!");
        return;
    }

    const metodePembayaran = document.getElementById('metodePembayaranValue').value;
    const btnSubmit = e.target.querySelector('button[type="submit"]');
    const originalSubmitText = btnSubmit.innerHTML;
    btnSubmit.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> MENYIMPAN...';
    btnSubmit.disabled = true;

    try {
        await addDoc(collection(db, "transaksi"), {
            tanggal: new Date().toISOString(),
            jenis: 'Pemasukan',
            nama: `[${kategori}] ${namaTransaksi}`, 
            jumlah: jumlahQty,
            harga: hargaSatuan,
            metode: metodePembayaran,
            total: totalHarga,
            admin: namaAdmin
        });
        window.location.href = '../admin/dashboard.html';
    } catch (error) {
        console.error(error);
        alert("Gagal menyimpan data pemasukan! Periksa koneksi internet Anda.");
        btnSubmit.innerHTML = originalSubmitText;
        btnSubmit.disabled = false;
    }
});