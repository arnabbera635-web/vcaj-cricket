// VCAJ Food Coupon — shared bootstrap. Uses the SAME firebase.js / admin.js as every other admin page.
import * as FB from "./firebase.js";
import { guardAdmin, bindLogout } from "./admin.js";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function showFatal(err) {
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

async function boot() {
  const user = await guardAdmin();   // redirects to index.html if not admin; removes .auth-pending
  bindLogout();
  if (!FB.db) throw new Error("firebase.js থেকে db পাওয়া যায়নি।");
  const fs = await firestoreFns();
  return { db: FB.db, user, fs };
}

// VCAJ Food Coupon Management (admin only)
let collection, getDocs, query, where, doc, runTransaction, serverTimestamp; // assigned after boot()

const $ = (id) => document.getElementById(id);
const SOURCE_LABEL = { member: "সদস্য", player: "খেলোয়াড়", team: "টিম প্রতিনিধি", guest: "অতিথি" };

let ctx = null;
let people = [];          // eligible people (from Firestore)
let coupons = [];         // coupons of the current event
let busy = false;

// ---------- helpers ----------
const slug = (s) => String(s || "").trim().replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 40);
const pick = (d, keys) => { for (const k of keys) { const v = d[k]; if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim(); } return ""; };
const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const eventId = () => slug($("eventId").value);

// 128-bit random token, shown as 40 decimal digits (compact Code128-C barcode, easy to scan)
function newToken() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let n = 0n;
  for (const x of b) n = (n << 8n) | BigInt(x);
  return n.toString(10).padStart(40, "0");
}
const groupToken = (t) => t.replace(/(\d{4})(?=\d)/g, "$1 ");

function setMsg(text, cls) {
  const m = $("genMsg");
  m.textContent = text;
  m.className = "fc-msg" + (cls ? " " + cls : "");
}

// ---------- load people ----------
async function fetchPeople() {
  const { db } = ctx;
  const [mem, pl, tr] = await Promise.all(["members", "players", "teamRegistrations"].map((c) => getDocs(collection(db, c))));
  const out = [];
  mem.forEach((s) => {
    const d = s.data();
    const name = pick(d, ["name", "fullName", "memberName", "displayName", "nameBn", "nameEn"]);
    if (name) out.push({ source: "member", sourceId: s.id, name, phone: pick(d, ["phone", "mobile", "whatsapp", "phoneNumber", "mobileNo"]), team: "" });
  });
  pl.forEach((s) => {
    const d = s.data();
    const name = pick(d, ["name", "playerName", "fullName", "displayName"]);
    if (name) out.push({ source: "player", sourceId: s.id, name, phone: pick(d, ["phone", "mobile", "whatsapp", "phoneNumber"]), team: pick(d, ["teamName", "team"]) });
  });
  tr.forEach((s) => {
    const d = s.data();
    const teamName = pick(d, ["teamName"]);
    const name = pick(d, ["captainName", "captain", "contactName", "contactPerson", "managerName", "ownerName"]) || (teamName ? teamName + " (প্রতিনিধি)" : "");
    if (name) out.push({ source: "team", sourceId: s.id, name, phone: pick(d, ["whatsapp", "phone", "mobile", "captainPhone", "contactPhone"]), team: teamName });
  });
  return out;
}

async function fetchCoupons() {
  const ev = eventId();
  const snap = await getDocs(query(collection(ctx.db, "foodCoupons"), where("eventId", "==", ev)));
  const list = [];
  snap.forEach((s) => list.push({ id: s.id, ...s.data() }));
  list.sort((a, b) => String(a.name).localeCompare(String(b.name), "bn"));
  return list;
}

const couponId = (ev, p) => `${ev}__${p.source}__${p.sourceId}`;

function updateStats() {
  const ev = eventId();
  const issued = new Set(coupons.map((c) => c.id));
  const fresh = people.filter((p) => !issued.has(couponId(ev, p)));
  $("peopleCount").textContent = people.length;
  $("issuedCount").textContent = coupons.length;
  $("newCount").textContent = fresh.length;
  $("printAll").disabled = coupons.length === 0;
  return fresh;
}

function renderPreview() {
  const seen = new Map();
  const dups = [];
  for (const p of people) {
    const key = norm(p.name) + "|" + String(p.phone).replace(/\D/g, "");
    if (seen.has(key)) dups.push(p.name); else seen.set(key, 1);
  }
  const bySrc = {};
  people.forEach((p) => (bySrc[p.source] = (bySrc[p.source] || 0) + 1));
  let h = "<p class='muted'>" + Object.keys(bySrc).map((k) => `${SOURCE_LABEL[k]}: ${bySrc[k]}`).join(" • ") + "</p>";
  if (dups.length) h += `<div class="fc-msg warn">⚠️ সম্ভাব্য ডুপ্লিকেট ব্যক্তি (${dups.length}): ${esc(dups.slice(0, 8).join(", "))}${dups.length > 8 ? " …" : ""}। একই ব্যক্তি একাধিক তালিকায় থাকলে একাধিক কুপন তৈরি হবে।</div>`;
  $("peoplePreview").innerHTML = h;
}

// ---------- create coupon (transaction: never overwrites) ----------
async function createCoupon(p) {
  const { db, user } = ctx;
  const ev = eventId();
  const id = p.source === "guest" ? `${ev}__guest__${newToken().slice(0, 16)}` : couponId(ev, p);
  const ref = doc(db, "foodCoupons", id);
  return runTransaction(db, async (tx) => {
    const s = await tx.get(ref);
    if (s.exists()) return "exists";
    tx.set(ref, {
      eventId: ev, token: newToken(), name: p.name, phone: p.phone || "", team: p.team || "",
      source: p.source, sourceId: p.sourceId || "", status: "unused",
      createdAt: serverTimestamp(), createdBy: user.email, redeemedAt: null, redeemedBy: ""
    });
    return "created";
  });
}

async function runBatch(list, label) {
  let done = 0, created = 0, failed = 0;
  const queue = list.slice();
  const worker = async () => {
    while (queue.length) {
      const p = queue.shift();
      try { if ((await createCoupon(p)) === "created") created++; } catch (e) { failed++; console.error(e); }
      done++;
      setMsg(`${label}… ${done}/${list.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, list.length) }, worker));
  return { created, failed };
}

// ---------- render coupons ----------
function couponCard(c) {
  const redeemed = c.status === "redeemed";
  const d = document.createElement("div");
  d.className = "coupon";
  d.innerHTML =
    `<div class="coupon-head">🍽️ VCAJ FOOD COUPON</div>` +
    `<div class="muted2" style="text-align:center">${esc(c.eventId)} • একজন • একবার</div>` +
    `<div class="coupon-row" style="margin:8px 0"><div><strong>${esc(c.name)}</strong><div class="muted2">${esc(SOURCE_LABEL[c.source] || "")}${c.team ? " • " + esc(c.team) : ""}</div>${c.phone ? `<div class="muted2">${esc(c.phone)}</div>` : ""}` +
    `${redeemed ? '<div class="muted2" style="color:#991b1b;font-weight:700">✔ ব্যবহৃত</div>' : ""}</div><div class="qr"></div></div>` +
    `<svg class="bar" style="width:100%;height:46px"></svg>` +
    `<div class="coupon-code">${esc(groupToken(c.token))}</div>` +
    `<div class="no-print" style="text-align:center;margin-top:8px"><button class="secondary share" style="padding:8px 12px;border:0;border-radius:8px;cursor:pointer">📤 Share / Save</button></div>`;

  try { new QRCode(d.querySelector(".qr"), { text: c.token, width: 104, height: 104, correctLevel: QRCode.CorrectLevel.M }); } catch (e) { console.error("QR", e); }
  try {
    const svg = d.querySelector(".bar");
    JsBarcode(svg, c.token, { format: "CODE128", displayValue: false, margin: 0, width: 2, height: 60 });
    const w = svg.getAttribute("width"), h = svg.getAttribute("height");
    svg.setAttribute("viewBox", `0 0 ${parseFloat(w)} ${parseFloat(h)}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.removeAttribute("width"); svg.removeAttribute("height");
  } catch (e) { console.error("Barcode", e); }

  d.querySelector(".share").addEventListener("click", () => shareCard(d, c));
  return d;
}

async function shareCard(card, c) {
  try {
    const canvas = await html2canvas(card, { scale: 2, backgroundColor: "#ffffff", ignoreElements: (el) => el.classList && el.classList.contains("no-print") });
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    const file = new File([blob], `food-coupon-${slug(c.name) || "coupon"}.png`, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "VCAJ Food Coupon" });
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  } catch (e) { if (e.name !== "AbortError") setMsg("Share/Save ব্যর্থ: " + e.message, "bad"); }
}

function renderCoupons() {
  const box = $("couponList");
  box.innerHTML = "";
  if (!coupons.length) { box.innerHTML = "<p class='muted'>এই Event ID-তে এখনো কুপন তৈরি হয়নি।</p>"; return; }
  const frag = document.createDocumentFragment();
  coupons.forEach((c) => frag.appendChild(couponCard(c)));
  box.appendChild(frag);
}

async function refreshAll() {
  coupons = await fetchCoupons();
  updateStats();
  renderCoupons();
}

// ---------- actions ----------
async function guard(fn) {
  if (busy) return;
  busy = true;
  document.querySelectorAll(".fc-actions button").forEach((b) => (b.disabled = true));
  try { await fn(); } catch (e) {
    console.error(e);
    setMsg((e.code === "permission-denied" ? "অনুমতি নেই (firestore.rules ডিপ্লয় হয়েছে কি?): " : "ত্রুটি: ") + (e.message || e), "bad");
  } finally {
    busy = false;
    document.querySelectorAll(".fc-actions button").forEach((b) => (b.disabled = false));
    $("printAll").disabled = coupons.length === 0;
  }
}

async function onLoadPeople() {
  if (!eventId()) return setMsg("Event ID দিন।", "bad");
  setMsg("তালিকা লোড হচ্ছে…");
  [people, coupons] = await Promise.all([fetchPeople(), fetchCoupons()]);
  const fresh = updateStats();
  renderPreview();
  renderCoupons();
  setMsg(`মোট ${people.length} জন যোগ্য, ${coupons.length} টি কুপন আগে তৈরি, নতুন ${fresh.length} টি তৈরি হবে।`, "ok");
}

async function onGenerate() {
  if (!eventId()) return setMsg("Event ID দিন।", "bad");
  if (!people.length) await onLoadPeople();
  const fresh = updateStats();
  if (!fresh.length) return setMsg("নতুন কোনো কুপন তৈরির প্রয়োজন নেই।", "warn");
  if (!confirm(`${fresh.length} টি নতুন কুপন তৈরি হবে। চালিয়ে যাবেন?`)) return;
  const r = await runBatch(fresh, "কুপন তৈরি হচ্ছে");
  await refreshAll();
  setMsg(`তৈরি হয়েছে ${r.created} টি${r.failed ? `, ব্যর্থ ${r.failed} টি (আবার Generate চাপুন)` : ""}।`, r.failed ? "warn" : "ok");
}

async function onAddGuest() {
  const name = $("guestName").value.trim();
  if (!name) return setMsg("অতিথির নাম দিন।", "bad");
  if (!eventId()) return setMsg("Event ID দিন।", "bad");
  await createCoupon({ source: "guest", sourceId: "", name, phone: $("guestPhone").value.trim(), team: "" });
  $("guestName").value = ""; $("guestPhone").value = "";
  await refreshAll();
  setMsg(`অতিথি "${name}" এর কুপন তৈরি হয়েছে।`, "ok");
}

// ---------- init ----------
(async function init() {
  try {
    ctx = await boot();
    ({ collection, getDocs, query, where, doc, runTransaction, serverTimestamp } = ctx.fs);
    $("loadPeople").addEventListener("click", () => guard(onLoadPeople));
    $("generateAll").addEventListener("click", () => guard(onGenerate));
    $("addGuest").addEventListener("click", () => guard(onAddGuest));
    $("refresh").addEventListener("click", () => guard(async () => { await refreshAll(); setMsg("Refresh হয়েছে।", "ok"); }));
    $("printAll").addEventListener("click", () => window.print());
    $("eventId").addEventListener("change", () => guard(async () => { people = []; await refreshAll(); setMsg("Event পরিবর্তিত। তালিকা লোড করুন।"); }));
    await guard(refreshAll);
  } catch (e) { showFatal(e); }
})();
