// VCAJ Food Coupon Verification (admin only)
import { boot, esc, showFatal } from "./food-common.js";
let collection, getDocs, query, where, limit, orderBy, doc, addDoc, runTransaction, serverTimestamp; // assigned after boot()

const $ = (id) => document.getElementById(id);
const SOURCE_LABEL = { member: "সদস্য", player: "খেলোয়াড়", team: "টিম প্রতিনিধি", guest: "অতিথি" };

let ctx = null, scanner = null, scanning = false, busy = false;
let lastCode = "", lastAt = 0;

const cleanCode = (s) => String(s || "").replace(/[\s-]+/g, "");
const fmtTime = (ts) => { try { const d = ts && ts.toDate ? ts.toDate() : null; return d ? d.toLocaleString("bn-BD") : ""; } catch { return ""; } };

function show(cls, html) { $("verifyResult").innerHTML = `<div class="result ${cls}" style="font-weight:700">${html}</div>`; }

async function log(result, couponId, c, code) {
  try {
    await addDoc(collection(ctx.db, "foodCouponLogs"), {
      result, couponId: couponId || "", eventId: c ? c.eventId : "", name: c ? c.name : "",
      tokenTail: String(code).slice(-6), at: serverTimestamp(), by: ctx.user.email
    });
  } catch (e) { console.warn("log failed", e); }
}

async function verify(raw) {
  const code = cleanCode(raw);
  if (!code) return show("neutral", "কোড লিখুন বা স্ক্যান করুন।");
  if (busy) return;
  busy = true;
  show("neutral", "যাচাই হচ্ছে…");
  try {
    const snap = await getDocs(query(collection(ctx.db, "foodCoupons"), where("token", "==", code), limit(1)));
    if (snap.empty) {
      await log("INVALID", "", null, code);
      navigator.vibrate && navigator.vibrate([200, 100, 200]);
      show("bad", "❌ INVALID COUPON<br><span class='muted'>এই কোডের কোনো কুপন পাওয়া যায়নি।</span>");
      return;
    }
    const ref = doc(ctx.db, "foodCoupons", snap.docs[0].id);
    // Atomic: only one scan can move unused -> redeemed
    const out = await runTransaction(ctx.db, async (tx) => {
      const s = await tx.get(ref);
      const d = s.data();
      if (d.status === "redeemed") return { state: "already", d };
      tx.update(ref, { status: "redeemed", redeemedAt: serverTimestamp(), redeemedBy: ctx.user.email });
      tx.set(doc(collection(ctx.db, "foodCouponLogs")), {
        result: "REDEEMED", couponId: ref.id, eventId: d.eventId, name: d.name,
        tokenTail: code.slice(-6), at: serverTimestamp(), by: ctx.user.email
      });
      return { state: "ok", d };
    });
    const d = out.d;
    const info = `<div style="font-size:20px">${esc(d.name)}</div><div class="muted">${esc(SOURCE_LABEL[d.source] || "")}${d.team ? " • " + esc(d.team) : ""} • ${esc(d.eventId)}</div>`;
    if (out.state === "ok") {
      navigator.vibrate && navigator.vibrate(120);
      show("good", "✅ VALID — খাবার দিন<br>" + info);
    } else {
      await log("ALREADY_REDEEMED", ref.id, d, code);
      navigator.vibrate && navigator.vibrate([200, 100, 200]);
      show("bad", "⛔ ALREADY REDEEMED — আগেই ব্যবহৃত<br>" + info + `<div class="muted">${esc(fmtTime(d.redeemedAt))}</div>`);
    }
    loadSummary();
  } catch (e) {
    console.error(e);
    show("bad", "ত্রুটি: " + esc(e.code === "permission-denied" ? "অনুমতি নেই (firestore.rules ডিপ্লয় হয়েছে কি?)" : e.message || e));
  } finally { busy = false; }
}

// ---------- scanner ----------
async function startScan() {
  if (scanning) return;
  if (typeof Html5Qrcode === "undefined") return show("bad", "Scanner library লোড হয়নি। ইন্টারনেট পরীক্ষা করুন।");
  try {
    scanner = new Html5Qrcode("reader", { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE, Html5QrcodeSupportedFormats.CODE_128], experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
    await scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: (w, h) => ({ width: Math.floor(w * 0.9), height: Math.floor(Math.min(h * 0.8, w * 0.6)) }) },
      (text) => {
        const now = Date.now();
        if (text === lastCode && now - lastAt < 4000) return; // ignore repeat of same code
        lastCode = text; lastAt = now;
        verify(text);
      },
      () => {}
    );
    scanning = true;
    show("neutral", "📷 Camera চালু — কুপন QR/Barcode ক্যামেরার সামনে ধরুন।");
  } catch (e) {
    scanning = false;
    show("bad", "Camera চালু হয়নি: " + esc(e && e.message ? e.message : e) + "<br><span class='muted'>Camera permission দিন (HTTPS লাগবে) অথবা নিচে কোড লিখে Verify করুন।</span>");
  }
}

async function stopScan() {
  if (!scanner) return;
  try { if (scanning) await scanner.stop(); scanner.clear(); } catch (e) { console.warn(e); }
  scanning = false;
}

// ---------- summary ----------
async function loadSummary() {
  const box = $("summary");
  try {
    const snap = await getDocs(collection(ctx.db, "foodCoupons"));
    const ev = {};
    const start = new Date(); start.setHours(0, 0, 0, 0);
    snap.forEach((s) => {
      const d = s.data();
      const e = (ev[d.eventId] = ev[d.eventId] || { total: 0, red: 0, today: 0 });
      e.total++;
      if (d.status === "redeemed") {
        e.red++;
        const t = d.redeemedAt && d.redeemedAt.toDate ? d.redeemedAt.toDate() : null;
        if (t && t >= start) e.today++;
      }
    });
    const keys = Object.keys(ev);
    let h = keys.length ? '<table class="fc-table" style="width:100%;border-collapse:collapse"><tr><th>Event</th><th>মোট</th><th>বিতরণ</th><th>বাকি</th><th>আজ</th></tr>' +
      keys.map((k) => `<tr><td>${esc(k)}</td><td>${ev[k].total}</td><td>${ev[k].red}</td><td>${ev[k].total - ev[k].red}</td><td>${ev[k].today}</td></tr>`).join("") + "</table>" : "কোনো কুপন নেই।";
    try {
      const ls = await getDocs(query(collection(ctx.db, "foodCouponLogs"), orderBy("at", "desc"), limit(8)));
      if (!ls.empty) {
        h += "<h3>সাম্প্রতিক স্ক্যান</h3><ul>";
        ls.forEach((s) => { const l = s.data(); h += `<li>${esc(l.result)} — ${esc(l.name || "অজানা")} <span class="muted">${esc(fmtTime(l.at))}</span></li>`; });
        h += "</ul>";
      }
    } catch (e) { console.warn(e); }
    box.innerHTML = h;
  } catch (e) { box.textContent = "Summary লোড হয়নি: " + (e.message || e); }
}

(async function init() {
  try {
    ctx = await boot();
    ({ collection, getDocs, query, where, limit, orderBy, doc, addDoc, runTransaction, serverTimestamp } = ctx.fs);
    $("startScan").addEventListener("click", startScan);
    $("stopScan").addEventListener("click", stopScan);
    $("manualVerify").addEventListener("click", async () => { await verify($("manualCode").value); $("manualCode").select(); });
    $("manualCode").addEventListener("keydown", (e) => { if (e.key === "Enter") $("manualVerify").click(); });
    $("refreshSummary").addEventListener("click", loadSummary);
    window.addEventListener("pagehide", stopScan);
    loadSummary();
  } catch (e) { showFatal(e); }
})();
