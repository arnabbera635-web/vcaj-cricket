import {auth,db,isAdmin,onAuthStateChanged,signInWithEmailAndPassword,collection,doc,getDoc,getDocs} from "./firebase.js";
import * as C from "./comm-core.js";
const {esc,toBn}=C;
const $=id=>document.getElementById(id);
const ms=t=>t&&t.toMillis?t.toMillis():(typeof t==="number"?t:(t&&t.seconds?t.seconds*1000:0));
const N=toBn;let ALL=[],cur=null,extras={};
const label=m=>`${m.team1Name||"?"} বনাম ${m.team2Name||"?"}`;
const view=()=>{const f=$("flt").value,q=$("q").value.trim().toLowerCase();return ALL.filter(m=>(f==="all"||(f==="hidden"?m.publicHidden===true:f==="live"?m.status==="LIVE":m.status==="COMPLETED"))&&(!q||(label(m)+" "+(m.stageName||"")).toLowerCase().includes(q)))};
function list(){
 const L=view();$("cnt").textContent=`${L.length}টি ম্যাচ`;
 $("list").innerHTML=L.length?L.map(m=>`<div class="rw"><div><b>${esc(label(m))}</b> <span class="b ${m.status==="COMPLETED"?"v":"l"}">${m.status==="COMPLETED"?"✅ শেষ":m.status==="LIVE"?"🔴 চলছে":esc(m.status||"—")}</span>${m.publicHidden===true?'<span class="b h">🙈 লুকানো</span>':""}<br><small>${esc(m.stageName||"")}${m.season?" • "+esc(m.season):""}${m.resultText?" • "+esc(m.resultText):""} • ${esc(m.id)}</small></div><div><button class="sm" data-o="${esc(m.id)}">📖 খুলুন</button></div></div>`).join(""):"<p class='muted'>কোনো ম্যাচ নেই।</p>";
 $("list").querySelectorAll("[data-o]").forEach(b=>b.onclick=()=>open(b.dataset.o))}
async function open(id){
 $("dBody").textContent="লোড হচ্ছে…";$("listCard").classList.add("hide");$("detail").classList.remove("hide");
 let m=null,src="";
 try{const a=await getDoc(doc(db,"liveMatches",id));if(a.exists()){m={id,...a.data()};src="liveMatches"}}catch(e){}
 if(!m||!(m.commentary||[]).length){try{const b=await getDoc(doc(db,"matches",id));if(b.exists()){const d=b.data();if(!m||(d.commentary||[]).length>(m.commentary||[]).length){m={id,...d};src="matches"}}}catch(e){}}
 if(!m){$("dBody").textContent="এই ম্যাচের তথ্য পাওয়া যায়নি।";return}
 extras={};try{const x=await getDoc(doc(db,"liveExtras",id));if(x.exists())extras=x.data()}catch(e){}
 let evCount=C.collect(m).filter(C.isBall).length,fromEvents=false;
 // an old match whose stored list is shorter than its saved ball-by-ball history: rebuild from the events collection
 try{const s=await getDocs(collection(db,"matches",id,"events"));const evs=s.docs.map(d=>d.data());
  if(evs.length>evCount){m={...m,commentary:evs,inningsHistory:[]};evCount=evs.length;fromEvents=true}}catch(e){}
 cur=m;draw(m,src,fromEvents)}
function draw(m,src,fromEvents){
 const L=C.innings(m);
 const tl=C.timeline(m,extras,"all").filter(x=>x.type==="ball").reverse();
 $("dBody").innerHTML=`<h2>${esc(label(m))}</h2><p class="hint">${esc(m.stageName||"")} • ${esc(m.season||"")} • ${esc(m.resultText||m.status||"")}${m.publicHidden===true?" • 🙈 সবার পেজ থেকে লুকানো":""}<br>তথ্য এসেছে: ${esc(src)}${fromEvents?" (বল-বাই-বল ইভেন্ট থেকে)":""}</p>
 ${(()=>{const R=C.matchReport(m);return R.paragraphs.length?`<h3>📝 ম্যাচ রিপোর্ট (স্বয়ংক্রিয়)</h3>${R.paragraphs.map(p=>`<p style="line-height:1.8;margin:6px 0">${esc(p)}</p>`).join("")}`:""})()}
 <div class="tiles">${L.map(I=>`<div class="tile"><b>${N(I.score)}/${N(I.wickets)}</b><span>${I.superOver?"সুপার ওভার":"ইনিংস "+N(I.no)} • ${N(Math.floor(I.legalBalls/6))}.${N(I.legalBalls%6)} ওভার</span></div>`).join("")||'<div class="tile"><b>—</b><span>বলের তথ্য নেই</span></div>'}</div>
 ${L.map(I=>`<h3>${I.superOver?"সুপার ওভার":"ইনিংস "+N(I.no)}</h3><div class="tw"><table class="cb"><tr><th>ওভার</th><th>বল</th><th>রান</th><th>উইকেট</th><th>স্কোর</th><th>বোলার</th></tr>${I.overs.map(O=>`<tr><td>${N(O.no)}</td><td>${esc(O.balls.map(b=>b.chip.t==="0"?"•":b.chip.t).join(" "))}</td><td>${N(O.runs)}</td><td>${O.wickets?N(O.wickets):"—"}</td><td>${N(O.after.score)}-${N(O.after.wk)}</td><td>${esc(O.bowler)}</td></tr>`).join("")}</table></div>${I.fow.length?`<p class="hint"><b>উইকেট পতন:</b> ${I.fow.map(f=>`${N(f.score)}-${N(f.n)} (${esc(f.who||"?")}, ${N(f.over)})`).join(" • ")}</p>`:""}`).join("")}
 <h3>📢 পুরো কমেন্ট্রি (বাংলা)</h3>${tl.map(x=>`<div class="ln"><b>${esc(N(x.label))}</b><span>${esc(x.edit&&x.edit.text?x.edit.text:C.line(x.e,"bn"))}</span></div>`).join("")||"<p class='muted'>কমেন্ট্রি নেই।</p>"}`}
const rowsCsv=m=>{const q=s=>`"${String(s??"").replace(/"/g,'""')}"`;return"\ufeff"+[["ইনিংস","ওভার.বল","বোলার","ব্যাটার","ধরন","রান","উইকেট","বিবরণ"],...C.innings(m).flatMap(I=>I.events.map(e=>[I.superOver?"সুপার ওভার":I.no,C.ballLabel(e),e.bowlerName||"",e.batterName||"",e.type,C.runsOf(e),e.type==="wicket"?"হ্যাঁ":"",C.line(e,"bn")]))].map(r=>r.map(q).join(",")).join("\n")};
const dl=(name,text,type)=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click()};
$("dlTxt").onclick=()=>cur&&dl(`commentary-${cur.id}.txt`,"\ufeff"+C.timeline(cur,extras,"all").filter(x=>x.type==="ball").reverse().map(x=>`${x.label}  ${x.edit&&x.edit.text?x.edit.text:C.line(x.e,"bn")}`).join("\n"),"text/plain");
$("dlCsv").onclick=()=>cur&&dl(`ball-by-ball-${cur.id}.csv`,rowsCsv(cur),"text/csv");
$("dlJson").onclick=()=>cur&&dl(`match-${cur.id}.json`,JSON.stringify({exportedAt:new Date().toISOString(),match:cur,extras},null,1),"application/json");
$("prt").onclick=()=>print();
$("back").onclick=()=>{$("detail").classList.add("hide");$("listCard").classList.remove("hide")};
/* ---- full backup (no login data) ---- */
const COLS=["matches","liveMatches","players","teams","seasons","tournaments","publicMatchRecords","awards","members","memberDirectory","teamRegistrations","receiptVerifications","paymentReceipts","paymentVouchers","receiptChecks","letters","letterSettings","broadcasts","activityLog","sponsors","notices","gallery","prizeList","liveExtras","wagonShots","tournamentAccounts"];
async function backup(){
 $("bk").disabled=true;const out={exportedAt:new Date().toISOString(),note:"VCAJ site backup — no passwords or login data included",collections:{}},counts=[];
 const withEv=$("withEv").checked;let done=0;const total=COLS.length;
 try{
  for(const c of COLS){
   $("bkMsg").textContent=`পড়া হচ্ছে: ${c}…`;
   try{const s=await getDocs(collection(db,c));out.collections[c]=s.docs.map(d=>({id:d.id,data:d.data()}));counts.push([c,s.size])}catch(e){counts.push([c,"পড়া যায়নি"])}
   if(withEv&&c==="matches"&&out.collections.matches){out.events={};let k=0;for(const m of out.collections.matches){try{const s=await getDocs(collection(db,"matches",m.id,"events"));out.events[m.id]=s.docs.map(d=>d.data())}catch(e){}$("bkMsg").textContent=`বল-বাই-বল ইভেন্ট ${++k}/${out.collections.matches.length}…`}}
   $("bkBar").style.width=Math.round(++done*100/total)+"%"}
  dl(`vcaj-backup-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(out),"application/json");
  $("bkMsg").textContent="✅ ব্যাকআপ নামানো হয়েছে";
  $("bkOut").innerHTML=`<div class="tw"><table class="cb"><tr><th>তালিকা</th><th>নথি</th></tr>${counts.map(([c,n])=>`<tr><td>${esc(c)}</td><td>${esc(n)}</td></tr>`).join("")}</table></div>`
 }catch(e){$("bkMsg").textContent="❌ "+e.message}
 $("bk").disabled=false}
$("bk").onclick=backup;$("flt").onchange=list;$("q").oninput=list;
async function load(){
 $("list").textContent="লোড হচ্ছে…";
 const rd=async n=>{try{return(await getDocs(collection(db,n))).docs.map(d=>({...d.data(),id:d.id}))}catch(e){return[]}};
 const [a,b]=await Promise.all([rd("matches"),rd("liveMatches")]),by={};
 b.forEach(x=>by[x.id]={...x});a.forEach(x=>by[x.id]={...(by[x.id]||{}),...x});
 b.concat(a).forEach(x=>{if(x.publicHidden===true)by[x.id].publicHidden=true});
 ALL=Object.values(by).sort((p,q)=>ms(q.updatedAt)-ms(p.updatedAt));list()}
$("lb").onclick=async()=>{try{await signInWithEmailAndPassword(auth,$("em").value.trim(),$("pw2").value)}catch{$("lm").textContent="Login হয়নি"}};
onAuthStateChanged(auth,async u=>{const ok=isAdmin(u);$("lg").classList.toggle("hide",ok);$("app").classList.toggle("hide",!ok);if(ok)await load()});
