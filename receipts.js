import {siteRoot,liveBlock} from "./site-link.js";
import {STAMP} from "./vcaj-stamp.js";
import {resolveRole,loginAny,roleMsg,can,newLogId,addLog,showRole,logLogin,logEvent} from "./vcaj-office.js";
import {makePad,safeSig} from "./vcaj-sign.js";
import {auth,db,isAdmin,updateDoc,writeBatch,signOut,onAuthStateChanged,signInWithEmailAndPassword,collection,doc,getDoc,getDocs,setDoc,query,orderBy} from "./firebase.js";
const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const money=v=>"₹"+Number(v||0).toLocaleString("en-IN");
const T={member:{bn:"Member চাঁদা",c:"M",p:"মাসিক চাঁদা"},donation:{bn:"অতিথি অনুদান",c:"D",p:"অনুদান"},sponsor:{bn:"Sponsor Payment",c:"S",p:"Sponsorship"}};
let type="member",rows=[],members=[],cur=null,selMember=null,editing=null;
const padP=makePad($("padPayer")),padR=makePad($("padRecv"));
const sigImg=v=>safeSig(v)?`<img alt="signature" src="${safeSig(v)}">`:`<span class="sp"></span>`;
document.querySelectorAll("[data-clr]").forEach(b=>b.onclick=()=>(b.dataset.clr==="padPayer"?padP:padR).clear());
try{padR.load(localStorage.getItem("vcRecvSig")||"");$("recvBy").value=localStorage.getItem("vcRecvBy")||""}catch{}
let role=null,user=null;const who=()=>`${role.name||""} (${role.label})`;
const base=location.origin+location.pathname;
const today=()=>new Date().toISOString().slice(0,10);
const fmtDate=d=>{try{return new Date(d+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}catch{return d}};
function msg(r){return `🏏 VCAJ — Payment Received ✅\n\nপ্রিয় ${r.name},\nআপনার ${money(r.amount)} (${T[r.type].bn}${r.purpose?" — "+r.purpose:""}) সফলভাবে গ্রহণ করা হয়েছে।\nRecept No: ${r.receiptNo}\nতারিখ: ${fmtDate(r.date)}\nমাধ্যম: ${r.method}\n\nযাচাই করুন: ${base}?v=${r.code}\n\n${liveBlock(siteRoot())}\n\nধন্যবাদ 🙏\nVivekananda Cricket Association of Jeliakhali`.replace("Recept","Receipt")}
function phone91(p){let d=String(p||"").replace(/\D/g,"");if(d.startsWith("0"))d=d.slice(1);if(d.length===10)d="91"+d;return d.length>=11?d:""}
function showReceipt(r){cur=r;$("rcCard").classList.remove("hide");
 $("receipt").innerHTML=`<h2>VIVEKANANDA CRICKET ASSOCIATION OF JELIAKHALI</h2><div class="sub">PAYMENT RECEIPT — ${esc(T[r.type].bn)}</div>
 <div class="r"><span>Receipt No</span><b>${esc(r.receiptNo)}</b></div><div class="r"><span>তারিখ</span><b>${esc(fmtDate(r.date))}</b></div>
 <div class="r"><span>প্রাপ্ত হয়েছে</span><b>${esc(r.name)}</b></div>${r.phone?`<div class="r"><span>মোবাইল</span><b>${esc(r.phone)}</b></div>`:""}
 ${r.purpose?`<div class="r"><span>বিবরণ</span><b>${esc(r.purpose)}</b></div>`:""}<div class="r"><span>মাধ্যম</span><b>${esc(r.method)}${r.ref?" • "+esc(r.ref):""}</b></div>
 <div class="amt">${money(r.amount)}</div><div class="r"><span>Verification Code</span><b style="font-size:11px">${esc(r.code)}</b></div>
 <div class="sigs"><div class="sg">${sigImg(r.sigPayer)}<div class="ln">গ্রাহক / দাতার স্বাক্ষর</div></div><div class="sg">${sigImg(r.sigReceiver)}<div class="ln">গ্রহীতা${r.receivedBy?": "+esc(r.receivedBy):""} — কোষাধ্যক্ষ / VCAJ</div></div></div>${r.editedAtMs?`<div style="text-align:center;font-size:10px;color:#888;margin-top:6px">সংশোধিত: ${esc(new Date(r.editedAtMs).toLocaleString("en-IN"))}</div>`:""}<img class="stamp" src="${STAMP}" alt="VCAJ Stamp">`;
 $("rcCard").scrollIntoView({behavior:"smooth"})}
async function load(){
 const s=await getDocs(query(collection(db,"paymentReceipts"),orderBy("createdAtMs","desc")));rows=s.docs.map(d=>d.data());render()}
/* ---- cancel (বাতিল) a wrong receipt: record stays, money is excluded everywhere, Admin only ---- */
async function setMemberStatus(memberId){
 try{const m=members.find(x=>x.id===memberId);if(!m)return;
  const fee=parseInt(String(m.fee||"").replace(/[^\d]/g,""),10)||0,paid=rows.filter(r=>r.type==="member"&&r.memberId===memberId&&!r.voided).reduce((a,r)=>a+Number(r.amount||0),0);
  const st=paid<=0?"বাকি":(fee&&paid>=fee?"পরিশোধিত":"আংশিক");
  await updateDoc(doc(db,"members",memberId),{feeStatus:st});await setDoc(doc(db,"memberDirectory",memberId),{paymentStatus:st},{merge:true});m.feeStatus=st;return st}catch(e){}}
async function voidR(code,on){
 const r=rows.find(x=>x.code===code);if(!r||!role||role.kind!=="admin")return;
 let reason="";
 if(on){reason=(prompt(`${r.receiptNo} (${money(r.amount)}) বাতিল করছেন।\nকেন বাতিল — কারণ লিখুন (বাধ্যতামূলক):`)||"").trim();if(reason.length<3){alert("কারণ লিখতে হবে (কমপক্ষে ৩ অক্ষর)");return}}
 else if(!confirm(`${r.receiptNo} আবার চালু করবেন?`))return;
 const lid=newLogId(),wb=writeBatch(db),now=Date.now();
 const upd=on?{voided:true,voidReason:reason,voidedAtMs:now,voidedBy:who(),voidedByUid:user.uid,logId:lid}:{voided:false,voidReason:"",restoredAtMs:now,restoredBy:who(),logId:lid};
 wb.update(doc(db,"paymentReceipts",code),upd);
 wb.update(doc(db,"receiptChecks",code),{voided:on});
 addLog(wb,role,user,{id:lid,action:on?"receipt.void":"receipt.unvoid",col:"paymentReceipts",docId:code,summary:`${r.receiptNo} • ${T[r.type]?.bn||""} • ${r.name} • ${money(r.amount)}${on?" • কারণ: "+reason:""}`,before:{voided:!!r.voided}});
 try{await wb.commit();rows=rows.map(x=>x.code===code?{...x,...upd}:x);
  let extra="";if(r.type==="member"&&r.memberId&&confirm("এই সদস্যের চাঁদার স্ট্যাটাসও বাকি রসিদ অনুযায়ী আবার হিসাব করে বদলাব?")){const st=await setMemberStatus(r.memberId);if(st)extra=` — সদস্যের স্ট্যাটাস এখন "${st}"`}
  $("saveMsg").textContent=(on?"❌ রসিদ বাতিল হয়েছে":"↩️ রসিদ আবার চালু হয়েছে")+extra;render()
 }catch(e){alert("সম্ভব হয়নি: "+(e.code==="permission-denied"?"অনুমতি নেই — Admin হিসেবে Login আছে কি?":e.message))}}
function render(){
 const f=$("fType").value,q=$("fSearch").value.trim().toLowerCase();
 const list=rows.filter(r=>(!f||r.type===f)&&(!q||[r.name,r.phone,r.receiptNo].join(" ").toLowerCase().includes(q)));
 const sum=t=>rows.filter(r=>r.type===t&&!r.voided).reduce((a,r)=>a+Number(r.amount||0),0);
 $("tiles").innerHTML=[["মোট",sum("member")+sum("donation")+sum("sponsor")],["Member চাঁদা",sum("member")],["অনুদান",sum("donation")],["Sponsor",sum("sponsor")]].map(x=>`<div class="tile"><b>${money(x[1])}</b><span>${x[0]}</span></div>`).join("");
 $("list").innerHTML=list.length?`<div class="table-wrap"><table><tr><th>Receipt</th><th>তারিখ</th><th>নাম</th><th>ধরন</th><th>টাকা</th><th></th></tr>${list.map(r=>`<tr><td${r.voided?' style="text-decoration:line-through;opacity:.55"':""}>${esc(r.receiptNo)}</td><td${r.voided?' style="text-decoration:line-through;opacity:.55"':""}>${esc(fmtDate(r.date))}</td><td${r.voided?' style="text-decoration:line-through;opacity:.55"':""}>${esc(r.name)}${r.voided?`<br><small style="color:#b91c1c;font-weight:800">❌ বাতিল${r.voidReason?" — "+esc(r.voidReason):""}</small>`:""}</td><td>${esc(T[r.type]?.bn)}</td><td${r.voided?' style="text-decoration:line-through;opacity:.55"':""}><b>${money(r.amount)}</b></td><td><button data-c="${esc(r.code)}">দেখুন / পাঠান</button> ${r.voided?"":`<button data-e="${esc(r.code)}">✏️ সম্পাদনা</button>`}${role&&role.kind==="admin"?(r.voided?` <button data-u="${esc(r.code)}">↩️ ফিরিয়ে আনুন</button>`:` <button data-x="${esc(r.code)}">❌ বাতিল</button>`):""}</td></tr>`).join("")}</table></div>`:"<p class='muted'>কোনো receipt নেই।</p>";
 $("list").querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>showReceipt(rows.find(r=>r.code===b.dataset.c)));
 $("list").querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>voidR(b.dataset.x,true));
 $("list").querySelectorAll("[data-u]").forEach(b=>b.onclick=()=>voidR(b.dataset.u,false));
 $("list").querySelectorAll("[data-e]").forEach(b=>b.onclick=()=>startEdit(b.dataset.e));if(role&&!can(role,"receiptEdit"))$("list").querySelectorAll("[data-e]").forEach(b=>b.remove())}
function setType(t){type=t;document.querySelectorAll("#types button").forEach(b=>b.classList.toggle("on",b.dataset.t===t));
 $("memberPick").classList.toggle("hide",t!=="member");$("nameLbl").textContent=t==="sponsor"?"Sponsor / সংস্থার নাম *":"নাম *";$("purpose").placeholder=T[t].p}
document.querySelectorAll("#types button").forEach(b=>b.onclick=()=>setType(b.dataset.t));
function pick(m){if(!m)return;selMember=m;setType("member");$("memberSel").value=m.label;$("name").value=m.name;$("phone").value=m.phone||"";const f=parseInt(String(m.fee||"").replace(/[^\d]/g,""),10);if(f>0)$("amount").value=f;$("purpose").value=`সদস্য চাঁদা${m.season?" — "+m.season:""}`}
const onSel=()=>{const m=members.find(x=>x.label===$("memberSel").value);if(m)pick(m)};$("memberSel").onchange=onSel;$("memberSel").oninput=onSel;
$("fType").onchange=render;$("fSearch").oninput=render;
function resetForm(){editing=null;selMember=null;["name","phone","amount","purpose","ref","memberSel"].forEach(i=>$(i).value="");$("method").selectedIndex=0;$("date").value=today();padP.clear();$("formTitle").textContent="➕ নতুন Receipt";$("saveBtn").textContent="💾 Receipt তৈরি করুন";$("cancelEdit").classList.add("hide");document.querySelectorAll("#types button").forEach(b=>b.disabled=false)}
function startEdit(code){const r=rows.find(x=>x.code===code);if(!r)return;editing=code;setType(r.type);document.querySelectorAll("#types button").forEach(b=>b.disabled=true);
 selMember=r.memberId?(members.find(m=>m.id===r.memberId)||null):null;$("memberSel").value=selMember?selMember.label:"";
 $("name").value=r.name||"";$("phone").value=r.phone||"";$("amount").value=r.amount||"";
 const m=$("method");if(![...m.options].some(o=>o.text===r.method))m.add(new Option(r.method,r.method));m.value=r.method;
 $("date").value=r.date||today();$("purpose").value=r.purpose||"";$("ref").value=r.ref||"";if(r.receivedBy)$("recvBy").value=r.receivedBy;
 padP.load(r.sigPayer||"");if(r.sigReceiver)padR.load(r.sigReceiver);
 $("formTitle").textContent="✏️ Receipt সম্পাদনা — "+r.receiptNo;$("saveBtn").textContent="💾 পরিবর্তন সেভ করুন";$("cancelEdit").classList.remove("hide");$("formCard").scrollIntoView({behavior:"smooth"})}
$("cancelEdit").onclick=()=>{resetForm();$("saveMsg").textContent=""};
async function syncMemberFee(r){if(!r.memberId)return;try{const m=members.find(x=>x.id===r.memberId),fee=parseInt(String(m?.fee||"").replace(/[^\d]/g,""),10)||0,st=fee&&r.amount>=fee?"পরিশোধিত":"আংশিক";await updateDoc(doc(db,"members",r.memberId),{feeStatus:st});await setDoc(doc(db,"memberDirectory",r.memberId),{paymentStatus:st},{merge:true})}catch(e){}}
$("saveBtn").onclick=async()=>{
 const name=$("name").value.trim(),amount=Number($("amount").value);
 if(!name||!(amount>0)){$("saveMsg").textContent="⚠️ নাম ও টাকার পরিমাণ দিন";return}
 if(!can(role,editing?"receiptEdit":"receiptNew")){$("saveMsg").textContent="⛔ এই কাজের অনুমতি Admin আপনাকে দেননি";return}
 const b=$("saveBtn");b.disabled=true;$("saveMsg").textContent="সেভ হচ্ছে…";
 try{
  const f={name,phone:$("phone").value.trim(),amount,method:$("method").value,date:$("date").value||today(),purpose:$("purpose").value.trim(),ref:$("ref").value.trim(),receivedBy:$("recvBy").value.trim(),sigPayer:padP.data(),sigReceiver:padR.data()};
  let r,before=null;const wasEdit=!!editing,lid=newLogId(),wb=writeBatch(db);
  if(wasEdit){const old=rows.find(x=>x.code===editing);before={amount:old.amount,name:old.name,date:old.date,method:old.method,purpose:old.purpose,ref:old.ref};r={...old,...f,editedAtMs:Date.now(),editedBy:who(),editedByUid:user.uid,editCount:(old.editCount||0)+1,logId:lid};
   wb.set(doc(db,"paymentReceipts",editing),r);
   wb.set(doc(db,"receiptChecks",editing),{receiptNo:r.receiptNo,type:r.type,name:r.name,amount:r.amount,date:r.date,method:r.method,purpose:r.purpose});
   rows=rows.map(x=>x.code===editing?r:x)}
  else{const now=Date.now(),yy=String(new Date().getFullYear()).slice(2),n=rows.filter(x=>x.type===type).length+1;
   const code="RC"+[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,"0")).join("").toUpperCase();
   r={code,type,...f,receiptNo:`VCAJ/${T[type].c}/${yy}/${String(n).padStart(4,"0")}`,memberId:(type==="member"&&selMember&&selMember.name===name)?selMember.id:"",createdAtMs:now,createdBy:who(),createdByUid:user.uid,logId:lid};
   wb.set(doc(db,"paymentReceipts",code),r);
   wb.set(doc(db,"receiptChecks",code),{receiptNo:r.receiptNo,type,name,amount,date:r.date,method:r.method,purpose:r.purpose});
   rows.unshift(r)}
  addLog(wb,role,user,{id:lid,action:wasEdit?"receipt.edit":"receipt.create",col:"paymentReceipts",docId:r.code,summary:`${r.receiptNo} • ${T[r.type].bn} • ${r.name} • ${money(r.amount)}`,before:wasEdit?before:null});await wb.commit();
  await syncMemberFee(r);render();showReceipt(r);
  try{if(!padR.isEmpty()){localStorage.setItem("vcRecvSig",padR.data());localStorage.setItem("vcRecvBy",f.receivedBy)}}catch{}
  resetForm();$("saveMsg").textContent=wasEdit?"✅ পরিবর্তন সেভ হয়েছে":"✅ Receipt তৈরি হয়েছে";
 }catch(e){load().catch(()=>{});$("saveMsg").textContent="❌ সেভ হয়নি: "+(e.code==="permission-denied"?"firestore.rules-এ নতুন নিয়ম publish করুন":e.message)}
 b.disabled=false};
$("waBtn").onclick=()=>{if(!cur)return;logEvent(role,user,"receipt.share","paymentReceipts","WhatsApp • "+cur.receiptNo);const p=phone91(cur.phone);window.open(`https://wa.me/${p}?text=${encodeURIComponent(msg(cur))}`,"_blank")};
$("smsBtn").onclick=()=>{if(!cur)return;logEvent(role,user,"receipt.share","paymentReceipts","SMS • "+cur.receiptNo);const p=phone91(cur.phone);location.href=`sms:${p?"+"+p:""}?body=${encodeURIComponent(msg(cur))}`};
$("printBtn").onclick=()=>{if(cur)logEvent(role,user,"receipt.print","paymentReceipts",cur.receiptNo);print()};
$("copyBtn").onclick=()=>{if(cur)navigator.clipboard?.writeText(msg(cur)).then(()=>window.vcToast?.("📋 কপি হয়েছে"))};
$("csvBtn").onclick=()=>{logEvent(role,user,"csv.export","paymentReceipts","রসিদ CSV — "+rows.length+"টি");const h=["Receipt No","Date","Type","Name","Phone","Amount","Method","Purpose","Ref"],c=[h,...rows.map(r=>[r.receiptNo,r.date,T[r.type]?.bn,r.name,r.phone,r.amount,r.method,r.purpose,r.ref])].map(a=>a.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+c],{type:"text/csv"}));a.download="VCAJ-receipts.csv";a.click()};
$("loginBtn").onclick=async()=>{try{await loginAny($("em").value,$("pw").value)}catch(e){$("loginMsg").textContent="Login হয়নি: "+e.message}};
$("date").value=today();
// public verification
const v=new URLSearchParams(location.search).get("v");
if(v){$("verifyBox").classList.remove("hide");$("loginBox").classList.add("hide");
 getDoc(doc(db,"receiptChecks",v.trim())).then(s=>{$("verifyOut").innerHTML=s.exists()?(x=>x.voided?`<p style="color:#d64545;font-weight:800">❌ এই Receipt বাতিল করা হয়েছে — এটি আর বৈধ নয়।</p><p><b>${esc(x.receiptNo)}</b></p>`:`<p style="color:#16a34a;font-weight:800">✓ এটি VCAJ-এর অফিসিয়াল Receipt</p><p><b>${esc(x.receiptNo)}</b><br>${esc(x.name)} — <b>${money(x.amount)}</b><br>${esc(T[x.type]?.bn)} • ${esc(fmtDate(x.date))} • ${esc(x.method)}</p>`)(s.data()):'<p style="color:#d64545;font-weight:800">✗ এই কোডের কোনো Receipt পাওয়া যায়নি।</p>'}).catch(()=>{$("verifyOut").textContent="যাচাই করা যায়নি, পরে চেষ্টা করুন।"})}
else onAuthStateChanged(auth,async u=>{user=u;role=u?await resolveRole(u):null;if(u&&role&&role.kind==="none"){$("loginMsg").textContent=roleMsg(role);await signOut(auth);return}
 const ok=!!role;$("loginBox").classList.toggle("hide",ok);$("app").classList.toggle("hide",!ok);
 if(ok){showRole(role,$("roleBar"));logLogin(role,u);$("formCard").classList.toggle("hide",!(can(role,"receiptNew")||can(role,"receiptEdit")));const uc=$("upiId").closest(".card");if(uc)uc.classList.toggle("hide",!can(role,"receiptNew"))}
 if(ok){try{const s=await getDocs(collection(db,"members"));members=s.docs.map(d=>{const x=d.data();return{id:d.id,fee:x.fee||"",season:x.season||"",name:x.name||"",phone:x.phone||"",label:`${x.name||""}${x.phone?" • "+x.phone:""}`}}).filter(m=>m.name);$("memberList").innerHTML=members.map(m=>`<option value="${esc(m.label)}">`).join("");const mid=new URLSearchParams(location.search).get("member");if(mid)pick(members.find(m=>m.id===mid))}catch{}
  try{await load()}catch(e){$("list").innerHTML="<p class='muted'>Receipt লোড হয়নি — firestore.rules আপডেট করুন।</p>"}}});

try{$("upiId").value=localStorage.getItem("vcUpi")||""}catch{}
$("upiBtn").onclick=()=>{const id=$("upiId").value.trim();if(!/^[\w.\-]{2,}@[\w]{2,}$/.test(id)){window.vcToast?.("⚠️ সঠিক UPI ID দিন");return}
 try{localStorage.setItem("vcUpi",id)}catch{}const a=Number($("upiAmt").value)||0,u=`upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent("VCAJ Cricket")}&cu=INR${a?"&am="+a:""}&tn=${encodeURIComponent("VCAJ")}`;
 const box=$("upiQr");box.innerHTML="";if(!window.QRCode){box.textContent="QR লাইব্রেরি লোড হয়নি — ইন্টারনেট চেক করুন";return}
 new QRCode(box,{text:u,width:220,height:220});const c=document.createElement("div");c.innerHTML=`<b>VCAJ — ${esc(id)}</b>${a?`<br>${money(a)}`:""}<br><small>যেকোনো UPI অ্যাপ দিয়ে স্ক্যান করুন</small>`;box.appendChild(c);$("upiPrint").classList.remove("hide")};
$("upiPrint").onclick=()=>{document.body.classList.add("pr-qr");print();setTimeout(()=>document.body.classList.remove("pr-qr"),600)};
{const _sr=showReceipt;showReceipt=function(r){_sr(r);if(r&&r.voided&&$("receipt"))$("receipt").insertAdjacentHTML("afterbegin",`<div style="margin:0 0 10px;padding:8px 12px;border-radius:10px;background:#fee2e2;color:#991b1b;font-weight:800;text-align:center">❌ বাতিল রসিদ${r.voidReason?" — "+esc(r.voidReason):""} (এটি আর বৈধ নয়)</div>`)}}
