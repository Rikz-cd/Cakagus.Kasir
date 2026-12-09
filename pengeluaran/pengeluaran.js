import { db } from '../firebase-config.js';
import { collection, addDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

// Proteksi akses
if (sessionStorage.getItem('isLoggedIn') !== 'true') window.location.href = '../index.html';

// Logika Tombol Metode Pembayaran (Cash / QRIS)
const btnCash = document.getElementById('btnCash');
const btnQris = document.getElementById('btnQris');
const inputMetodePembayaran = document.getElementById('metodePembayaranValue');

function setActivePayment(selectedMethod) {
    inputMetodePembayaran.value = selectedMethod;
    
    if (selectedMethod === 'Cash') {
        btnCash.className = "payment-btn flex-1 bg-white text-rose-700 font-bold py-3 rounded-xl shadow-sm text-sm border border-rose-200";
        btnQris.className = "payment-btn flex-1 text-slate-500 hover:text-slate-700 font-medium py-3 rounded-xl text-sm border border-transparent";
    } else {
        btnQris.className = "payment-btn flex-1 bg-white text-indigo-700 font-bold py-3 rounded-xl shadow-sm text-sm border border-indigo-200";
        btnCash.className = "payment-btn flex-1 text-slate-500 hover:text-slate-700 font-medium py-3 rounded-xl text-sm border border-transparent";
    }
}

btnCash.addEventListener('click', () => setActivePayment('Cash'));
btnQris.addEventListener('click', () => setActivePayment('QRIS'));


// Logika Menyimpan ke Database Firestore
document.getElementById('formPengeluaran').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const namaPengeluaran = document.getElementById('namaPengeluaran').value.trim();
    const totalPengeluaran = parseFloat(document.getElementById('jumlahPengeluaran').value);
    const metodePembayaran = document.getElementById('metodePembayaranValue').value;

    if (!namaPengeluaran || isNaN(totalPengeluaran) || totalPengeluaran <= 0) {
        alert("Mohon isi form dengan benar!");
        return;
    }

    const btnSubmit = e.target.querySelector('button[type="submit"]');
    const originalText = btnSubmit.innerHTML;
    btnSubmit.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> MENYIMPAN...';
    btnSubmit.disabled = true;

    try {
        await addDoc(collection(db, "transaksi"), {
            tanggal: new Date().toISOString(),
            jenis: 'Pengeluaran',
            nama: namaPengeluaran,
            jumlah: null, // Pengeluaran tidak butuh Qty
            harga: totalPengeluaran, // Harga satuan disamakan dengan total
            total: totalPengeluaran,
            metode: metodePembayaran, // Simpan status Cash atau QRIS
            admin: (sessionStorage.getItem('adminName') || 'Admin').trim() || 'Admin' // Admin yang mencatat
        });
        
        // Lempar kembali ke Dashboard setelah berhasil
        window.location.href = '../admin/dashboard.html';
        
    } catch (error) {
        console.error("Gagal simpan:", error);
        alert("Gagal menyimpan pengeluaran, periksa koneksi internet Anda.");
        btnSubmit.innerHTML = originalText;
        btnSubmit.disabled = false;
    }
})