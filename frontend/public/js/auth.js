import { auth, db, googleProvider } from './firebaseConfig.js';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signInWithPopup,
  signOut 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { 
  doc, 
  setDoc, 
  serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

let isLampOn = false;

// UI: Custom In-App Toast Notifications
function showToast(message, isError = false) {
    const toast = document.getElementById("customToast");
    if (!toast) return;

    toast.textContent = message;
    
    // Assign error styling classes contextually
    if (isError) {
        toast.classList.add("toast-error");
    } else {
        toast.classList.remove("toast-error");
    }

    // Slide/Fade-in
    toast.classList.add("toast-show");

    // Clear and hide after 3 seconds automatically
    setTimeout(() => {
        toast.classList.remove("toast-show");
    }, 3000);
}

// UI: Lamp Toggle
window.toggleLamp = function() {
    isLampOn = !isLampOn;

    const bulb = document.getElementById("bulbGlow");
    const cone = document.getElementById("lightCone");
    const form = document.getElementById("loginForm");

    if (bulb) bulb.classList.toggle("on", isLampOn);
    if (cone) cone.classList.toggle("on", isLampOn);
    if (form) form.classList.toggle("show", isLampOn);
}

// UI: Password Visibility
window.togglePasswordVisibility = function(fieldId) {
    const field = document.getElementById(fieldId);
    if (!field) return;
    field.type = field.type === "password" ? "text" : "password";
}

// SIGNUP
window.handleSignup = async function() {
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const statusDiv = document.getElementById("signupStatus");

    if (statusDiv) statusDiv.textContent = "";

    if (!email || !password || !confirmPassword) {
        showToast("Please fill all fields.", true);
        return;
    }

    if (password !== confirmPassword) {
        showToast("Passwords do not match.", true);
        return;
    }

    try {
        // 1. Authenticate user creation profile instance
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // Custom sleek popup alert confirmation
        showToast("Signup successful!");

        try {
            // 2. Provision data framework configuration document profiles
            await setDoc(doc(db, 'profiles', user.uid), {
                email: user.email,
                org_id: "default_org", 
                role: 'member',
                created_at: serverTimestamp()
            });
            
            // Allow time for user visual reading verification confirmation before routing tabs
            setTimeout(() => {
                window.location.href = "login.html";
            }, 1500);

        } catch (dbError) {
            console.error("Auth worked, but database profile creation faulted:", dbError);
            setTimeout(() => {
                window.location.href = "login.html";
            }, 1500);
        }

    } catch (error) {
        if (statusDiv) {
            statusDiv.style.color = "#ff4a4a";
            statusDiv.textContent = error.message;
        }
        showToast(error.message, true);
        console.error(error);
    }
}

// LOGIN
window.handleLogin = async function() {
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
        showToast("Please enter both email and password.", true);
        return;
    }

    try {
        await signInWithEmailAndPassword(auth, email, password);
        showToast("Login successful!");
        
        setTimeout(() => {
            window.location.href = "chat.html";
        }, 1200);
    } catch (error) {
        showToast("Login failed: " + error.message, true);
        console.error(error);
    }
}

// GOOGLE LOGIN / SIGNUP
window.handleGoogleLogin = async function() {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        const user = result.user;

        await setDoc(doc(db, 'profiles', user.uid), {
            email: user.email,
            org_id: "default_org", 
            role: 'member',
            created_at: serverTimestamp()
        }, { merge: true });

        showToast("Google Authentication successful!");
        
        setTimeout(() => {
            window.location.href = "chat.html";
        }, 1200);
    } catch (error) {
        showToast("Google Login failed: " + error.message, true);
        console.error(error);
    }
}

// LOGOUT
window.logout = async function() {
    try {
        await signOut(auth);
        window.location.href = "login.html";
    } catch (error) {
        console.error("Logout error:", error);
    }
}