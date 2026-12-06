// Import the apps you need from the official Firebase CDNs
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDKEbNpvDNxYi43C-HUvllu7jwNApdReX8",
  authDomain: "synaptic-f6222.firebaseapp.com",
  projectId: "synaptic-f6222",
  storageBucket: "synaptic-f6222.firebasestorage.app",
  messagingSenderId: "125730454818",
  appId: "1:125730454818:web:b99de1ad33839424b3b97b",
  measurementId: "G-GFMYNJZW12"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize services and export them for other files to use
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();