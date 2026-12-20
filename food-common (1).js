// VCAJ Food Coupon — shared bootstrap (Firebase init + Admin gate)
// Self-contained: does NOT depend on admin.js. Reuses the Firebase config exported by firebase.js when possible.
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const ADMIN_EMAIL = "vcajofficial@gmail.com";

export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function showFatal(err) {
  document.body.classList.remove("auth-pending");
  console.error(err);
  let box = document.getElementById("pageBootError");
  if (!box) {
    box = document.createElement("section");
    box.id = "pageBootError";
    box.className = "card";
    box.style.cssText = "margin:16px auto;max-width:900px;padding:16px;background:#fee2e2;color:#991b1b";
    (document.querySelector("main") || document.body).prepend(box);
  }
  box.textContent = "সমস্যা: " + (err && err.message ? err.message : String(err));
}

// Find the Firebase web config: window.VCAJ_FIREBASE_CONFIG -> anything exported by ./firebase.js
async function findConfig() {
  if (window.VCAJ_FIREBASE_CONFIG && window.VCAJ_FIREBASE_CONFIG.apiKey) return window.VCAJ_FIREBASE_CONFIG;
  try {
    const m = await import("./firebase.js");
    for (const v of Object.values(m)) {
      if (!v || typeof v !== "object") continue;
      if (v.apiKey && v.projectId) return v;                 // plain config object
      if (v.options && v.options.apiKey) return v.options;   // FirebaseApp
      if (v.app && v.app.options && v.app.options.apiKey) return v.app.options; // Auth / Firestore
    }
  } catch (e) {
    console.warn("firebase.js লোড করা যায়নি:", e);
  }
  return null;
}

const LOCK_CSS = "body.fc-locked main > section:not(#vcajLogin){display:none!important}#vcajLogin{max-width:420px;margin:24px auto}#vcajLogin input{display:block;width:100%;margin:6px 0 12px;padding:10px;box-sizing:border-box}#vcajLogin .lg-msg{min-height:20px;color:#991b1b;font-size:14px;margin-top:8px}";

function injectLogin() {
  if (document.getElementById("vcajLogin")) return document.getElementById("vcajLogin");
  const st = document.createElement("style");
  st.textContent = LOCK_CSS;
  document.head.appendChild(st);
  const s = document.createElement("section");
  s.id = "vcajLogin";
  s.className = "card";
  s.innerHTML = '<h2>🔐 Admin Login</h2><p class="muted">Food Coupon ব্যবহার করতে Admin হিসেবে লগইন করুন।</p>' +
    '<form id="vcajLoginForm"><label>Email<input type="email" id="lgEmail" autocomplete="username" required></label>' +
    '<label>Password<input type="password" id="lgPass" autocomplete="current-password" required></label>' +
    '<button type="submit" class="primary" id="lgBtn">Login</button></form><div class="lg-msg" id="lgMsg" aria-live="polite"></div>';
  (document.querySelector("main") || document.body).prepend(s);
  return s;
}

export function boot() {
  return new Promise(async (resolve, reject) => {
    try {
      const cfg = await findConfig();
      if (!cfg) throw new Error("Firebase config পাওয়া যায়নি। নিশ্চিত করুন firebase.js রুট ফোল্ডারে আছে এবং app/db/auth export করে।");
      const app = getApps().length ? getApps()[0] : initializeApp(cfg);
      const auth = getAuth(app);
      const db = getFirestore(app);
      const login = injectLogin();
      const msg = login.querySelector("#lgMsg");

      login.querySelector("#vcajLoginForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = login.querySelector("#lgBtn");
        btn.disabled = true; msg.textContent = "";
        try {
          await signInWithEmailAndPassword(auth, login.querySelector("#lgEmail").value.trim(), login.querySelector("#lgPass").value);
        } catch (err) {
          const bad = ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"];
          msg.textContent = bad.includes(err.code) ? "ইমেইল বা পাসওয়ার্ড ভুল।" : "লগইন ব্যর্থ: " + (err.code || err.message);
        } finally { btn.disabled = false; }
      });

      document.querySelectorAll("[data-logout]").forEach((b) => b.addEventListener("click", async () => {
        try { await signOut(auth); } finally { location.reload(); }
      }));

      let done = false;
      onAuthStateChanged(auth, (user) => {
        document.body.classList.remove("auth-pending");
        const isAdmin = user && (user.email || "").toLowerCase() === ADMIN_EMAIL;
        if (isAdmin) {
          document.body.classList.remove("fc-locked");
          login.style.display = "none";
          document.querySelectorAll("[data-admin-email]").forEach((e) => (e.textContent = user.email));
          if (!done) { done = true; resolve({ app, auth, db, user }); }
        } else {
          document.body.classList.add("fc-locked");
          login.style.display = "";
          if (user) { msg.textContent = "এই অ্যাকাউন্টের Admin অনুমতি নেই (" + user.email + ")। অন্য অ্যাকাউন্টে লগইন করুন।"; signOut(auth).catch(() => {}); }
        }
      });
    } catch (e) { reject(e); }
  });
}
