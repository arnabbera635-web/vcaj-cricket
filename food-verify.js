import {auth,db,collection,doc,getDocs,runTransaction,serverTimestamp,onAuthStateChanged,signOut} from "./firebase.js";
import {resolveFood,loginAny,roleMsg} from "./vcaj-office.js";
import {redeem,tally,fmtToken} from "./food-core.js";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let role=null,scanner=null,scanning=false,busy=false,ok=0,bad=0,loaded=false,lastRaw="",lastAt=0;
const deps=()=>({couponRef:id=>doc(db,"foodCoupons",id),newLogRef:()=>doc(collection(db,"foodCouponLogs")),runTx:fn=>runTransaction(db,fn),ts:serverTimestamp,uid:auth.currentUser?.uid||"",name:role?.name||auth.currentUser?.email||""});
const when=t=>{try{const d=t&&t.toDate?t.toDate():t?new Date(t):null;return d?d.toLocaleString("bn-BD",{dateStyle:"medium",timeStyle:"short"}):""}catch(e){return""}};
function beep(good){
 if(!$("soundOn").checked)return;
 try{navigator.vibrate&&navigator.vibrate(good?[120]:[250,100,250])}catch(e){}
 try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const c=new A(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=good?880:220;g.gain.value=.15;o.start();o.stop(c.currentTime+(good?.15:.45))}catch(e){}}
function show(kind,title,body){
 const r=$("verifyResult");r.hidden=false;r.className="result "+kind;
 r.innerHTML=`<h2>${title}</h2>${body}`;beep(kind==="ok")}
function render(res){
 const c=res.c||{},who=`<p class="nm">${esc(c.holderName||"")}</p><p>${esc(c.role||"")}${c.teamName?" • "+esc(c.teamName):""}</p>`;
 if(res.status==="success"){ok++;show("ok","✅ কুপন ঠিক আছে — খাবার দিন",who+`<p>${esc(c.eventId||"")}</p>`)}
 else if(res.status==="used"){bad++;show("used","⛔ এই কুপনে আগেই খাবার নেওয়া হয়েছে",who+`<p>${when(c.redeemedAt)?"সময়: "+esc(when(c.redeemedAt)):""}${c.redeemedByName?" • "+esc(c.redeemedByName):""}</p>`)}
 else if(res.status==="void"){bad++;show("bad","❌ কুপনটি বাতিল করা হয়েছে",who)}
 else if(res.status==="invalid"){bad++;show("bad","❌ এই কুপন সিস্টেমে নেই","<p>নকল বা ভুল কুপন হতে পারে। খাবার দেবেন না।</p>")}
 else{bad++;show("bad","❌ কোডটা সঠিক নয়","<p>২০ অঙ্কের কোড লাগবে। আবার স্ক্যান করুন বা সাবধানে লিখুন।</p>")}
 $("sessOk").textContent=ok;$("sessBad").textContent=bad}
async function verify(raw){
 raw=String(raw||"").trim();if(!raw||busy)return;
 const now=Date.now();if(raw===lastRaw&&now-lastAt<3000)return;   // the camera sees the same code many times a second
 lastRaw=raw;lastAt=now;busy=true;
 try{render(await redeem(raw,deps()));if(role?.kind==="admin")summary()}
 catch(e){show("bad","⚠️ যাচাই করা যায়নি",`<p>${esc(e.code==="permission-denied"?"আপনার এই কাজের অনুমতি নেই।":e.message||"নেটওয়ার্ক দেখুন")}</p><p>আবার চেষ্টা করুন — যাচাই না হওয়া পর্যন্ত খাবার দেবেন না।</p>`)}
 finally{busy=false}
 $("manualCode").value="";
 if(scanning&&$("autoNext").checked)setTimeout(()=>{if(scanning)resume()},2200)}
async function startScan(){
 if(!window.Html5Qrcode){show("bad","ক্যামেরা-লাইব্রেরি লোড হয়নি","<p>ইন্টারনেট দেখে পেজ রিফ্রেশ করুন। ততক্ষণ নিচের ঘরে কোড লিখে বা স্ক্যানার-গান দিয়ে যাচাই করা যাবে।</p>");return}
 try{
  scanner=scanner||new Html5Qrcode("reader",{formatsToSupport:[Html5QrcodeSupportedFormats.QR_CODE,Html5QrcodeSupportedFormats.CODE_128],verbose:false});
  scanning=true;$("startScan").classList.add("hide");$("stopScan").classList.remove("hide");await resume()
 }catch(e){scanning=false;$("startScan").classList.remove("hide");$("stopScan").classList.add("hide");show("bad","ক্যামেরা চালু হয়নি",`<p>${esc(e.message||e)} — ব্রাউজারে ক্যামেরার অনুমতি দিন (HTTPS লাগে)।</p>`)}}
async function resume(){
 try{if(scanner.getState&&scanner.getState()===2)return}catch(e){}
 await scanner.start({facingMode:"environment"},{fps:10,qrbox:{width:260,height:200}},t=>{verify(t);try{scanner.pause(true)}catch(e){}},()=>{})}
async function stopScan(){scanning=false;try{if(scanner){await scanner.stop();scanner.clear()}}catch(e){}scanner=null;$("startScan").classList.remove("hide");$("stopScan").classList.add("hide")}
async function summary(){
 try{const t=tally((await getDocs(collection(db,"foodCoupons"))).docs.map(d=>d.data()));$("sTotal").textContent=t.total;$("sUnused").textContent=t.unused;$("sRedeemed").textContent=t.redeemed;$("sVoid").textContent=t.void}
 catch(e){$("sTotal").textContent="?"}}
$("vBtn").onclick=async()=>{try{await loginAny($("vEm").value,$("vPw").value)}catch(e){$("vMsg").textContent="Login হয়নি — নম্বর/ইমেইল ও পাসওয়ার্ড দেখুন"}};
document.querySelectorAll("[data-logout]").forEach(b=>b.onclick=async()=>{await stopScan();try{await signOut(auth)}catch(e){}location.reload()});
$("startScan").onclick=startScan;$("stopScan").onclick=stopScan;
$("manualVerify").onclick=()=>verify($("manualCode").value);
$("manualCode").addEventListener("keydown",e=>{if(e.key==="Enter")return verify($("manualCode").value)});
$("refreshSummary").onclick=summary;
onAuthStateChanged(auth,async u=>{
 role=u?await resolveFood(u):null;
 const good=!!role&&(role.kind==="admin"||role.kind==="staff");
 $("vLogin").classList.toggle("hide",good);$("vApp").classList.toggle("hide",!good);
 $("vMsg").textContent=(u&&role&&!good)?roleMsg(role):"";
 if(!good){await stopScan();return}
 $("vRole").textContent=role.kind==="admin"?"Admin":`${role.name} — কুপন যাচাই`;
 $("adminSummary").classList.toggle("hide",role.kind!=="admin");
 if(role.kind==="admin"&&!loaded){loaded=true;summary()}
 setTimeout(()=>$("manualCode").focus(),200)});
