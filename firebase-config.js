import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCbqBBZRNnt-CDs-cK-_fZs3vCsIFntrDY",
  authDomain: "cakagus-comp.firebaseapp.com",
  projectId: "cakagus-comp",
  storageBucket: "cakagus-comp.firebasestorage.app",
  messagingSenderId: "387887912275",
  appId: "1:387887912275:web:5b18070ab638fa98fffda6"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { db };