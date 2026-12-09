import { db } from './firebase-config.js';
import { collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

const loginForm = document.getElementById('loginForm');
const btnLogin = document.getElementById('btnLogin');
const errorMsg = document.getElementById('error-msg'); // Menggunakan ID yang ada di HTML Anda

// Jika sudah login, langsung lempar ke dashboard
if (sessionStorage.getItem('isLoggedIn') === 'true') {
    window.location.href = 'admin/dashboard.html';
}

// Logika ketika tombol LOGIN ditekan
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault(); 
    
    const user = document.getElementById('username').value.trim();
    const pass = document.getElementById('password').value;

    // Loading State
    btnLogin.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i> MEMERIKSA...`;
    btnLogin.disabled = true;
    errorMsg.classList.add('hidden'); 

    try {
        // Cek username dan password ke koleksi "admins" di Firestore
        const q = query(
            collection(db, "admins"), 
            where("username", "==", user), 
            where("password", "==", pass)
        );
        
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
            // LOGIN BERHASIL
            const adminData = querySnapshot.docs[0].data();
            
            sessionStorage.setItem('isLoggedIn', 'true');
            sessionStorage.setItem('adminName', adminData.nama_lengkap || user);

            window.location.href = 'admin/dashboard.html';
        } else {
            // LOGIN GAGAL (Salah username/password)
            errorMsg.classList.remove('hidden');
            errorMsg.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1.5"></i> Username atau Password salah!`;
            
            btnLogin.innerHTML = `LOGIN`;
            btnLogin.disabled = false;
        }
    } catch (error) {
        // ERROR KONEKSI
        console.error("Kesalahan sistem login:", error);
        errorMsg.classList.remove('hidden');
        errorMsg.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1.5"></i> Terjadi kesalahan koneksi server.`;
        
        btnLogin.innerHTML = `LOGIN`;
        btnLogin.disabled = false;
    }
});