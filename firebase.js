import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getFirestore
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
    getAuth,
    setPersistence,
    browserLocalPersistence,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";


const firebaseConfig = {
    apiKey: "AIzaSyAfLfYcrSoez7yGiMVoc9biMCp7EKoeTgI",
    authDomain: "tasty-haven-63d82.firebaseapp.com",
    projectId: "tasty-haven-63d82",
    storageBucket: "tasty-haven-63d82.firebasestorage.app",
    messagingSenderId: "724943451833",
    appId: "1:724943451833:web:44c58f93f50542e33ccd68",
    measurementId: "G-4T22YRN793"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);

export const auth = getAuth(app);

await setPersistence(auth, browserLocalPersistence);


// 30-DAY INACTIVITY SYSTEM

const inactivityLimit = 30 * 24 * 60 * 60 * 1000;

let activeUser = null;
let lastSaved = 0;

function activityKey(uid) {
    return "tastyHavenLastActivity_" + uid;
}

function recordActivity() {
    if (!activeUser) return;

    const now = Date.now();

    if (now - lastSaved > 60000) {
        localStorage.setItem(activityKey(activeUser.uid), now);
        lastSaved = now;
    }
}

onAuthStateChanged(auth, async (user) => {

    activeUser = user;

    if (!user) return;

    const key = activityKey(user.uid);
    const lastActivity = Number(localStorage.getItem(key));
    const now = Date.now();

    if (lastActivity && now - lastActivity >= inactivityLimit) {

        localStorage.setItem("tastyHavenSessionExpired", "true");

        await signOut(auth);

        localStorage.removeItem(key);

        return;
    }

    localStorage.removeItem("tastyHavenSessionExpired");

    if (!lastActivity) {
        localStorage.setItem(key, now);
    }

    lastSaved = now;
});

document.addEventListener("click", recordActivity);
document.addEventListener("keydown", recordActivity);
document.addEventListener("scroll", recordActivity);
document.addEventListener("touchstart", recordActivity);

setInterval(async () => {

    if (!activeUser) return;

    const key = activityKey(activeUser.uid);
    const lastActivity = Number(localStorage.getItem(key));

    if (lastActivity && Date.now() - lastActivity >= inactivityLimit) {

        localStorage.setItem("tastyHavenSessionExpired", "true");

        await signOut(auth);

        localStorage.removeItem(key);
    }

}, 60000);