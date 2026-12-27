import {db,auth,collection,doc,getDocs,writeBatch,runTransaction,serverTimestamp} from "./firebase.js";
import {guardAdmin,bindLogout} from "./admin.js";
import {cleanEvent,newToken,fmtToken,sha256hex,addPerson,dupGroups,parseBulk,issue,setStatus,tally,STATUS_BN} from "./food-core.js";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let people=[],coupons=[],keys=new Set();
const ev=()=>cleanEvent($("eventId").value);
const io=()=>({hash:sha256hex,newToken,newBatch:()=>writeBatch(db),keyRef:id=>doc(db,"foodCouponKeys",id),couponRef:id=>doc(db,"foodCoupons",id),ts:serverTimestamp,uid:auth.currentUser?.uid||"",existingKeys:keys});
const deps=()=>({couponRef:id=>doc(db,"foodCoupons",id),newLogRef:()=>doc(collection(db,"foodCouponLogs")),runTx:fn=>runTransaction(db,fn),ts:serverTimestamp,uid:auth.currentUser?.uid||"",name:"Admin"});
const selected=()=>people.filter(p=>(p.sourceType==="member"&&$("srcMembers").checked)||(p.sourceType==="player"&&$("srcPlayers").checked)||(p.sourceType==="teamContact"&&$("srcTeams").checked));
async function loadKeys(){keys=new Set((await getDocs(collection(db,"foodCouponKeys"))).docs.map(d=>d.id))}
async function counts(){
 const sel=selected(),e=ev();let issued=0;
 for(const p of sel){if(keys.has(await sha256hex(`${e}|${p.sourceKey}`)))issued++}
 $("peopleCount").textContent=sel.length;$("issuedCount").textContent=issued;$("newCount").textContent=sel.length-issued;
 $("generateAll").disabled=!sel.length}
function stats(){const t=tally(coupons);$("tUnused").textContent=t.unused;$("tRedeemed").textContent=t.redeemed;$("tVoid").textContent=t.void}
async function loadPeople(){
 $("genMsg").textContent="সদস্য, খেলোয়াড় ও দলের তথ্য লোড হচ্ছে…";
 const [ms,ps,rs]=await Promise.all([getDocs(collection(db,"members")),getDocs(collection(db,"players")),getDocs(collection(db,"teamRegistrations"))]);
 const out=[];
 ms.docs.forEach(d=>addPerson(out,"member",d.id,d.data(),{role:d.data().role||"সদস্য"}));
 ps.docs.forEach(d=>addPerson(out,"player",d.id,d.data(),{role:"খেলোয়াড়"}));
 // a team registration stores the team name and a phone number, NOT a person's name — so the coupon is for "the team's representative"
 rs.docs.forEach(d=>{const r=d.data();if(!r.teamName)return;addPerson(out,"teamContact",d.id,{name:`${r.teamName} (দলের প্রতিনিধি)`,phone:r.whatsapp||r.contact||"",teamName:r.teamName},{role:"দলের প্রতিনিধি"})});
 people=out.filter((p,i,a)=>a.findIndex(x=>x.sourceKey===p.sourceKey)===i);
 const d=dupGroups(people).length;
 $("peoplePreview").innerHTML=`<p>পাওয়া গেছে: সদস্য ${ms.size}, খেলোয়াড় ${ps.size}, দল ${rs.size}।${d?` <span style="color:#92400e">⚠️ ${d}টি জায়গায় একই নাম ও ফোন একাধিকবার আছে (যেমন একজন সদস্য আবার খেলোয়াড়ও) — তাদের দুটো কুপন হবে, দরকার না হলে একটা বাদ রাখতে ওপরের টিক খুলুন।</span>`:""}</p><p class="muted">দলের তথ্যে খেলোয়াড়ের নাম থাকে না, তাই প্রতি দলের জন্য ১টি "প্রতিনিধি" কুপন হয়। দলের খেলোয়াড়দের কুপন "খেলোয়াড়" তালিকা থেকে আসে।</p>`;
 await loadKeys();await counts();
 $("genMsg").textContent="তালিকা প্রস্তুত। ② চাপুন।"}
function couponMarkup(c){
 const st=c.status||"unused",admin=
  st==="unused"?`<button class="danger" data-void="${esc(c.id)}">❌ বাতিল</button>`:st==="redeemed"?`<button class="secondary" data-reset="${esc(c.id)}">↩️ আবার অব্যবহৃত</button>`:"";
 return`<article class="coupon is-${esc(st)}" data-card="${esc(c.id)}"><div class="coupon-head">VIVEKANANDA CRICKET ASSOCIATION OF JELIAKHALI<br><span>OFFICIAL FOOD COUPON • ১টি খাবার</span></div><hr>
 <div class="coupon-row"><div><div class="coupon-name">${esc(c.holderName)}</div><div class="muted2">${esc(c.role||"")}${c.teamName?" • "+esc(c.teamName):""}</div><div class="muted2">${esc(c.eventId)}</div><span class="badge b-${esc(st)}">${esc(STATUS_BN[st]||st)}</span></div><div id="qr-${esc(c.id)}" class="qr"></div></div>
 <div class="barwrap"><svg id="bar-${esc(c.id)}"></svg></div><div class="coupon-code">${esc(c.couponCode||fmtToken(c.token))}</div>
 <div class="muted2" style="text-align:center">একবার ব্যবহারযোগ্য • যাচাই ছাড়া গ্রহণযোগ্য নয়</div>
 <div class="fc-actions no-print"><button class="secondary" data-share="${esc(c.id)}">📤 Share / Save</button>${admin}</div></article>`}
function visible(){const q=($("couponSearch").value||"").trim().toLowerCase();return coupons.filter(c=>!q||(c.holderName||"").toLowerCase().includes(q)||String(c.token||"").includes(q.replace(/\D/g,"")||"\u0000")||(c.teamName||"").toLowerCase().includes(q))}
function renderCoupons(){
 const list=visible();
 $("couponList").innerHTML=list.length?list.map(couponMarkup).join(""):'<p class="muted">কোনো কুপন নেই।</p>';
 if(list.length&&(!window.QRCode||!window.JsBarcode))$("genMsg").textContent="⚠️ QR/বারকোডের লাইব্রেরি লোড হয়নি — ইন্টারনেট দেখে পেজ রিফ্রেশ করুন।";
 list.forEach(c=>{
  const q=$(`qr-${c.id}`);if(q&&window.QRCode)new QRCode(q,{text:`VCAJFOOD:${c.token}`,width:104,height:104,correctLevel:QRCode.CorrectLevel.M});
  // CODE128C = digits only, 2 per symbol → a short bar that phone cameras and scanner guns can read
  const b=$(`bar-${c.id}`);if(b&&window.JsBarcode)JsBarcode(b,c.token,{format:"CODE128C",width:1.6,height:46,displayValue:false,margin:6})});
 $("couponList").querySelectorAll("[data-share]").forEach(b=>b.onclick=()=>shareCoupon(b.dataset.share));
 $("couponList").querySelectorAll("[data-void]").forEach(b=>b.onclick=()=>change(b.dataset.void,"void"));
 $("couponList").querySelectorAll("[data-reset]").forEach(b=>b.onclick=()=>change(b.dataset.reset,"unused"));
 $("printAll").disabled=!coupons.some(c=>c.status==="unused")}
async function refresh(){
 const snap=await getDocs(collection(db,"foodCoupons"));
 coupons=snap.docs.map(d=>({id:d.id,...d.data()})).filter(c=>c.eventId===ev()).sort((a,b)=>(a.holderName||"").localeCompare(b.holderName||""));
 stats();renderCoupons()}
async function change(id,status){
 const c=coupons.find(x=>x.id===id);if(!c)return;
 if(!confirm(status==="void"?`${c.holderName}-এর কুপন বাতিল করবেন?`:`${c.holderName}-এর কুপন আবার "অব্যবহৃত" করবেন? (ভুল স্ক্যান হলে)`))return;
 try{const r=await setStatus(id,status,deps());$("genMsg").textContent=r.status==="ok"?"✅ হয়েছে।":r.status==="blocked"?"যে কুপনে খাবার নেওয়া হয়ে গেছে তা বাতিল করা যায় না।":"কোনো পরিবর্তন হয়নি।";await refresh()}
 catch(e){$("genMsg").textContent="❌ হয়নি: "+e.message}}
async function shareCoupon(id){
 const card=$("couponList").querySelector(`[data-card="${CSS.escape(id)}"]`);if(!card)return;
 if(!window.html2canvas){alert("ছবির লাইব্রেরি লোড হয়নি। ইন্টারনেট দেখুন।");return}
 try{const canvas=await html2canvas(card,{scale:2,backgroundColor:"#ffffff"});const blob=await new Promise(r=>canvas.toBlob(r,"image/png"));if(!blob)throw new Error("ছবি হয়নি");
  const file=new File([blob],`${id}.png`,{type:"image/png"});
  if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:"VCAJ খাবার কুপন"});
  else{const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
 }catch(e){if(e.name!=="AbortError")alert("Share / Save হয়নি: "+e.message)}}
async function run(list,msgEl){
 await loadKeys();const e=ev();
 const r=await issue(list,e,io());
 msgEl.textContent=`✅ ${r.created.length}টি নতুন কুপন তৈরি হয়েছে।${r.skipped.length?` ${r.skipped.length}জনের কুপন আগেই ছিল, তাই বাদ।`:""}`;
 await refresh();await counts();return r}
async function generateAll(){
 const sel=selected();if(!sel.length)return;
 if(!confirm(`${sel.length} জনের মধ্যে যাদের কুপন নেই, "${ev()}" batch-এ তাদের কুপন বানাবেন?`))return;
 $("generateAll").disabled=true;
 try{await run(sel,$("genMsg"))}catch(e){$("genMsg").textContent="❌ কুপন তৈরি হয়নি: "+e.message}
 finally{$("generateAll").disabled=false}}
async function bulkGo(){
 const {rows,skipped}=parseBulk($("bulkText").value);
 if(!rows.length){$("bulkMsg").textContent="কোনো সঠিক লাইন পাওয়া যায়নি। প্রতি লাইনে: নাম, ফোন";return}
 const role=$("bulkRole").value.trim()||"অতিথি",stamp=Date.now().toString(36);
 if(!confirm(`${rows.length} জনের কুপন বানাবেন?${skipped.length?`\n(${skipped.length}টি লাইন বাদ: নাম নেই বা একই লাইন আগে আছে)`:""}`))return;
 const list=rows.map((r,i)=>{const id=`${stamp}-${i}-${newToken().slice(0,6)}`;return{sourceType:"bulk",sourceId:id,sourceKey:`bulk:${id}`,name:r.name,phone:r.phone,role}});
 $("bulkGo").disabled=true;
 try{await run(list,$("bulkMsg"));if(skipped.length)$("bulkMsg").textContent+=` বাদ যাওয়া লাইন: ${skipped.map(s=>s.line).slice(0,5).join(" | ")}${skipped.length>5?" …":""}`;$("bulkText").value=""}
 catch(e){$("bulkMsg").textContent="❌ হয়নি: "+e.message}
 finally{$("bulkGo").disabled=false}}
async function addGuest(){
 const name=$("guestName").value.trim();if(!name){alert("নাম লিখুন।");return}
 const id=`g-${newToken()}`,p={sourceType:"guest",sourceId:id,sourceKey:`guest:${id}`,name,phone:$("guestPhone").value.trim(),role:"অতিথি"};
 try{await run([p],$("genMsg"));$("guestName").value=$("guestPhone").value=""}catch(e){alert("কুপন তৈরি হয়নি: "+e.message)}}
await guardAdmin();bindLogout();
$("loadPeople").onclick=async()=>{try{await loadPeople();await refresh()}catch(e){$("genMsg").textContent="❌ তথ্য লোড হয়নি: "+e.message}};
["srcMembers","srcPlayers","srcTeams"].forEach(i=>$(i).onchange=()=>counts());
$("eventId").onchange=async()=>{try{await refresh();await counts()}catch(e){}};
$("generateAll").onclick=generateAll;$("bulkGo").onclick=bulkGo;$("addGuest").onclick=addGuest;$("refresh").onclick=refresh;
$("couponSearch").oninput=renderCoupons;$("printAll").onclick=printQrCoupons;
function printQrCoupons(){
 const list=coupons.filter(c=>c.status==="unused");
 if(!list.length){alert("প্রিন্ট করার মতো অব্যবহৃত কুপন নেই।");return;}
 if(!window.QRCode){alert("QR লাইব্রেরি লোড হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।");return;}
 const root=$("printSheets");root.innerHTML="";
 const title="জেলিয়াখালী মন্ডল এন্ড মন্ডল ক্রিকেট টুর্নামেন্ট";
 for(let offset=0;offset<list.length;offset+=20){
  const sheet=document.createElement("section");sheet.className="print-sheet";
  list.slice(offset,offset+20).forEach(c=>{
   const ticket=document.createElement("article");ticket.className="qr-ticket";
   const heading=document.createElement("div");heading.className="qr-ticket-title";heading.textContent=title;
   const qr=document.createElement("div");qr.className="qr-ticket-code";
   ticket.append(heading,qr);sheet.append(ticket);
   new QRCode(qr,{text:`VCAJFOOD:${c.token}`,width:240,height:240,correctLevel:QRCode.CorrectLevel.H});
  });
  root.append(sheet);
 }
 window.setTimeout(()=>window.print(),350);
}
try{await refresh()}catch(e){$("genMsg").textContent="কুপনের তালিকা লোড হয়নি: "+e.message}
