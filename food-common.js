// VCAJ Food Coupon — shared bootstrap. Uses the SAME firebase.js / admin.js as every other admin page.
import * as FB from "./firebase.js";
import { guardAdmin, bindLogout } from "./admin.js";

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

const NEED = ["collection", "getDocs", "query", "where", "limit", "orderBy", "doc", "addDoc", "runTransaction", "serverTimestamp"];

// Use Firestore functions exported by firebase.js; if some are not exported, load them from the SAME SDK version.
async function firestoreFns() {
  const miss = NEED.filter((n) => typeof FB[n] !== "function");
  let extra = {};
  if (miss.length) {
    let ver = "10.12.2";
    try {
      const txt = await (await fetch("./firebase.js", { cache: "force-cache" })).text();
      const m = txt.match(/firebasejs\/(\d+\.\d+\.\d+)\//);
      if (m) ver = m[1];
    } catch (e) { console.warn(e); }
    extra = await import(`https://www.gstatic.com/firebasejs/${ver}/firebase-firestore.js`);
  }
  const fs = {};
  for (const n of NEED) fs[n] = typeof FB[n] === "function" ? FB[n] : extra[n];
  return fs;
}

export async function boot() {
  const user = await guardAdmin();   // redirects to index.html if not admin; removes .auth-pending
  bindLogout();
  if (!FB.db) throw new Error("firebase.js থেকে db পাওয়া যায়নি।");
  const fs = await firestoreFns();
  return { db: FB.db, user, fs };
}
