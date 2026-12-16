/* Cricbuzz-style Bangla commentary, overs, charts and info for live.html — plugs in BESIDE the existing live panel (nothing is removed).
   Everything is built from the match document the live page already receives, so it costs no extra reads except one tiny "liveExtras" doc. */
import {auth,db,isAdmin,onAuthStateChanged,signInWithEmailAndPassword,doc,onSnapshot,setDoc} from "./firebase.js";
import * as C from "./comm-core.js";
const {esc,toBn}=C;
let voiceOn=false,voiceHi=true,voiceMsg="",lastId="";
let M=null,X={},tab="comm",filter="all",shown=40,lang=null,root=null,unsub=null,subId="",admin=false,showLogin=false,msg="",editing="";
const LS=k=>{try{return localStorage.getItem(k)}catch{return null}};
const getLang=()=>lang||LS("vcajLpLang")||X.lang||"bn";
const N=n=>getLang()==="bn"?toBn(n):String(n);
const KC={wicket:"#dc2626",six:"#7c3aed",four:"#2563eb",wide:"#d97706",noball:"#d97706",bye:"#0d9488",legbye:"#0d9488",dot:"#94a3b8",run:"#16a34a"};
const bubble=(c,small)=>`<span class="lpb${small?" s":""}" style="background:${KC[c.k]||"#16a34a"}">${esc(getLang()==="bn"?toBn(c.t):c.t)}</span>`;
const teamOf=(m,I)=>{const h=(m.inningsHistory||[]).find(x=>(x.inningsNo||0)===I.no&&!!x.superOver===I.superOver);return h?.battingTeam||(m.inningsNo===I.no&&!!m.superOver===I.superOver?m.battingTeam:"")||""};
const text=(x)=>x.edit&&x.edit.text?x.edit.text:C.line(x.e,getLang());
function css(){if(document.getElementById("lpcss"))return;const s=document.createElement("style");s.id="lpcss";s.textContent=`
.lp{margin:14px 0;border:1px solid var(--line,#dbe4f0);border-radius:18px;background:var(--card,#fff);overflow:hidden;color:inherit}
.lp-head{display:flex;gap:14px;flex-wrap:wrap;align-items:center;padding:12px 14px;background:linear-gradient(135deg,#0d2344,#17365f);color:#fff}.lp-head b{color:#fbbf24}.lp-head small{opacity:.8;display:block}
.lp-tabs{display:flex;overflow-x:auto;border-bottom:1px solid var(--line,#dbe4f0)}.lp-tabs button{flex:1;min-width:110px;background:transparent;border:0;padding:12px 8px;font-weight:800;font-size:14px;color:inherit;opacity:.7;cursor:pointer;border-bottom:3px solid transparent}.lp-tabs button.on{opacity:1;border-bottom-color:var(--orange,#ff8a1f);color:var(--orange,#ff8a1f)}
.lp-body{padding:12px 14px}.lp-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.lp-chip{border:2px solid var(--line,#dbe4f0);background:transparent;color:inherit;border-radius:99px;padding:5px 12px;font-size:13px;font-weight:700;cursor:pointer}.lp-chip.on{border-color:var(--orange,#ff8a1f);background:rgba(255,138,31,.14)}
.lpb{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:28px;padding:0 6px;border-radius:99px;color:#fff;font-weight:800;font-size:13px}.lpb.s{min-width:24px;height:24px;font-size:12px}
.lp-row{display:grid;grid-template-columns:54px 1fr;gap:10px;padding:11px 0;border-bottom:1px dotted var(--line,#dbe4f0)}.lp-row .lb{font-weight:800;font-size:15px}.lp-row .lb small{display:block;margin-top:4px}.lp-row.big{background:rgba(255,138,31,.07);margin:0 -14px;padding:11px 14px}.lp-row p{margin:0;line-height:1.65}
.lp-over{margin:10px 0;padding:10px 12px;border-radius:14px;background:rgba(13,35,68,.07);border:1px solid var(--line,#dbe4f0)}.lp-over .t{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-weight:800}.lp-over .bl{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px}.lp-over small{opacity:.75}
.lp-note{margin:10px 0;padding:10px 12px;border-radius:12px;background:#fef3c7;color:#92400e;font-weight:700}.lp-more{display:block;width:100%;margin-top:10px;padding:10px;border-radius:12px;border:2px solid var(--line,#dbe4f0);background:transparent;color:inherit;font-weight:800;cursor:pointer}
.lp-inn{margin:14px 0 6px;font-weight:800;font-size:16px}.lp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:10px 0}.lp-st{padding:10px;border-radius:12px;background:rgba(13,35,68,.07);text-align:center}.lp-st b{display:block;font-size:20px}.lp-st span{font-size:12px;opacity:.8}
.lp svg{width:100%;height:auto}.lp svg text{fill:currentColor;font-size:10px}
.lp-adm{padding:10px 14px;border-top:1px dashed var(--line,#dbe4f0);background:rgba(255,138,31,.07);display:flex;gap:8px;flex-wrap:wrap;align-items:center}.lp-adm button,.lp-adm a,.lp-sm{border:2px solid var(--line,#dbe4f0);background:transparent;color:inherit;border-radius:10px;padding:6px 10px;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none}
.lp-ed{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}.lp-ed button{border:1px solid var(--line,#dbe4f0);background:transparent;color:inherit;border-radius:8px;padding:2px 8px;font-size:12px;cursor:pointer}.lp textarea,.lp input{width:100%;font:inherit;margin-top:6px}
.lp-vb{border:1px solid rgba(255,255,255,.55);background:transparent;color:#fff;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:700;cursor:pointer;margin-right:6px}.lp-lang{margin-left:auto;display:flex;gap:6px}.lp-lang button{border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff;border-radius:8px;padding:3px 9px;font-size:12px;cursor:pointer}.lp-lang button.on{background:#fff;color:#0d2344;font-weight:800}`;document.head.appendChild(s)}
function head(L){
 const cur=L.find(i=>!i.superOver&&i.no===(M.inningsNo||1))||L[L.length-1];if(!cur)return"";
 const p=cur.partnership,pr=C.projected(cur,Number(M.maxOvers)||0);
 return`<div class="lp-head"><div><b>${N(cur.score)}/${N(cur.wickets)}</b><small>${N(Math.floor(cur.legalBalls/6))}.${N(cur.legalBalls%6)} ওভার${C.crr(cur)?` • রানরেট ${N(C.crr(cur).toFixed(2))}`:""}</small></div>
 <div><small>শেষ ৬ বল</small>${cur.last6.map(c=>bubble(c,true)).join(" ")||"—"}</div>
 <div><small>চলতি জুটি</small><b>${N(p.runs)}</b> রান (${N(p.balls)} বল)</div>
 ${pr?`<div><small>বর্তমান রানরেটে প্রজেক্টেড</small><b>${N(pr)}</b></div>`:""}
 <div><button class="lp-vb" data-a="voice">${voiceOn?"🔇 ভয়েস বন্ধ":"🔊 ভয়েস কমেন্ট্রি"}</button>${voiceOn?`<button class="lp-vb" data-a="voiceMode">${voiceHi?"শুধু হাইলাইট":"সব বল"}</button>`:""}</div>
 <div class="lp-lang"><button data-a="lang" data-v="bn" class="${getLang()==="bn"?"on":""}">বাংলা</button><button data-a="lang" data-v="en" class="${getLang()==="en"?"on":""}">English</button></div></div>`}
function ballRow(x){
 const ed=admin?`<div class="lp-ed"><button data-a="edit" data-k="${esc(x.e.eventId)}">✏️ সম্পাদনা</button><button data-a="hide" data-k="${esc(x.e.eventId)}">🙈 লুকান</button><button data-a="pin" data-k="${esc(x.e.eventId)}">${x.pinned?"📌 খুলুন":"📌 পিন"}</button>${x.edit&&x.edit.text?`<button data-a="reset" data-k="${esc(x.e.eventId)}">↩️ আসল লেখা</button>`:""}</div>${editing===x.e.eventId?`<textarea id="lpEdit" rows="2">${esc(text(x))}</textarea><button class="lp-sm" data-a="saveEdit" data-k="${esc(x.e.eventId)}">💾 সেভ</button>`:""}`:"";
 return`<div class="lp-row ${["wicket","six","four"].includes(x.kind)?"big":""}"><div class="lb">${esc(N(x.label))}<small>${bubble(x.chip)}</small></div><div><p>${x.pinned?"📌 ":""}${esc(text(x))}</p>${ed}</div></div>`}
function overCard(O,I){
 return`<div class="lp-over"><div class="t"><span>ওভার ${N(O.no)} • ${N(O.after.score)}-${N(O.after.wk)}</span><span>${N(O.runs)} রান${O.wickets?` • ${N(O.wickets)} উইকেট`:""}</span></div><div class="bl">${O.balls.map(b=>bubble(b.chip,true)).join("")}</div>${O.bowler?`<small>বোলার: ${esc(O.bowler)}</small>`:""}</div>`}
function commTab(L){
 if(X.enabled===false&&!admin)return`<p class="lp-note">কমেন্ট্রি এখন বন্ধ আছে।</p>`;
 const vm=voiceMsg?`<div class="lp-note">${esc(voiceMsg)}</div>`:"";
 const T=C.timeline(M,X,filter),vis=T.slice(0,shown),F=[["all","সব"],["hi","⭐ হাইলাইট"],["six","ছক্কা"],["four","চার"],["wicket","❌ উইকেট"]];
 let h=`${vm}${X.enabled===false?'<p class="lp-note">⚠️ কমেন্ট্রি দর্শকদের জন্য বন্ধ — শুধু আপনি দেখছেন।</p>':""}<div class="lp-chips">${F.map(([k,t])=>`<button class="lp-chip ${filter===k?"on":""}" data-a="filter" data-v="${k}">${t}</button>`).join("")}</div>`;
 const pins=vis.filter(x=>x.pinned);
 if(pins.length)h+=`<div class="lp-note">📌 পিন করা:</div>`+pins.map(ballRow).join("");
 h+=vis.map(x=>x.type==="ball"?ballRow(x):x.type==="over"?overCard(x.over,x.inning):`<div class="lp-note">📝 ${esc(x.note.text)}${admin?` <button class="lp-sm" data-a="delNote" data-k="${esc(x.note.id)}">✕</button>`:""}</div>`).join("");
 if(!vis.length)h+=`<p class="muted">এখনও কোনো কমেন্ট্রি নেই।</p>`;
 if(T.length>shown)h+=`<button class="lp-more" data-a="more">আরও পুরনো কমেন্ট্রি দেখুন (${N(T.length-shown)}টি)</button>`;
 return h}
function oversTab(L){
 if(!L.length)return"<p class='muted'>এখনও কোনো ওভার নেই।</p>";
 return[...L].reverse().map(I=>`<div class="lp-inn">${I.superOver?"সুপার ওভার":"ইনিংস "+N(I.no)}${teamOf(M,I)?" — "+esc(teamOf(M,I)):""} • ${N(I.score)}/${N(I.wickets)}</div>`+[...I.overs].reverse().map(O=>overCard(O,I)).join("")+(I.fow.length?`<div class="lp-over"><b>উইকেট পতন</b><br><small>${I.fow.map(f=>`${N(f.score)}-${N(f.n)} (${esc(f.who||"?")}, ${N(f.over)})`).join(" • ")}</small></div>`:"")).join("")}
function chart(I){
 const O=I.overs;if(!O.length)return"";
 const mx=Math.max(6,...O.map(o=>o.runs)),W=Math.max(300,O.length*26+40),H=150;
 let cum=0;const pts=O.map((o,i)=>{cum+=o.runs;return[34+i*(W-50)/Math.max(1,O.length-1||1),cum]}),cm=Math.max(10,cum);
 const bars=O.map((o,i)=>{const h=(H-40)*o.runs/mx,x=36+i*26;return`<rect x="${x}" y="${H-24-h}" width="18" height="${h}" rx="3" fill="#ff8a1f"/><text x="${x+9}" y="${H-10}" text-anchor="middle">${o.no}</text>${o.runs?`<text x="${x+9}" y="${H-28-h}" text-anchor="middle">${o.runs}</text>`:""}${o.wickets?`<circle cx="${x+9}" cy="${H-34-h}" r="4" fill="#dc2626"/>`:""}`}).join("");
 const line=pts.map((p,i)=>`${i?"L":"M"}${p[0].toFixed(1)},${(H-24-(H-40)*p[1]/cm).toFixed(1)}`).join("");
 return`<div class="lp-inn">${I.superOver?"সুপার ওভার":"ইনিংস "+N(I.no)}${teamOf(M,I)?" — "+esc(teamOf(M,I)):""}</div>
 <div class="lp-grid"><div class="lp-st"><b>${N(I.stats.fours)}</b><span>চার</span></div><div class="lp-st"><b>${N(I.stats.sixes)}</b><span>ছক্কা</span></div><div class="lp-st"><b>${N(I.stats.boundaryRuns)}</b><span>বাউন্ডারি থেকে রান</span></div><div class="lp-st"><b>${N(I.stats.dotPct)}%</b><span>ডট বল</span></div><div class="lp-st"><b>${N(I.stats.wides+I.stats.noBalls)}</b><span>ওয়াইড+নো বল</span></div><div class="lp-st"><b>${N(I.stats.byes+I.stats.legByes)}</b><span>বাই+লেগ বাই (রান)</span></div></div>
 <b style="font-size:13px">ওভার প্রতি রান (🔴 = উইকেট)</b><svg viewBox="0 0 ${W} ${H}">${bars}</svg><b style="font-size:13px">মোট রান বাড়ার রেখা</b><svg viewBox="0 0 ${W} ${H}"><path d="${line}" fill="none" stroke="#2563eb" stroke-width="2.5"/></svg>`}
function reportTab(L){
 const R=C.matchReport(M);
 if(!R.paragraphs.length)return"<p class='muted'>রিপোর্ট বানানোর মতো বলের তথ্য এখনও নেই।</p>";
 return`<p class="lp-note" style="background:rgba(13,35,68,.07);color:inherit;font-weight:400">🤖 এই রিপোর্ট স্বয়ংক্রিয়ভাবে বানানো — শুধু স্কোরারে লেখা আসল রান, বল ও নাম থেকে।</p><h3 style="margin:6px 0">${esc(R.title)}</h3>${R.paragraphs.map(p=>`<p style="line-height:1.8;margin:8px 0">${esc(p)}</p>`).join("")}<p><button class="lp-sm" data-a="copyReport">📋 রিপোর্ট কপি</button> <button class="lp-sm" data-a="shareReport">📤 WhatsApp-এ পাঠান</button></p>`}
function infoTab(L){
 const m=M,rows=[["পর্ব",m.stageName],["মৌসুম",m.season],["অবস্থা",m.status==="COMPLETED"?"শেষ":m.status==="LIVE"?"চলছে":m.status],["ফলাফল",m.resultText],["ওভার সংখ্যা",m.maxOvers],["টার্গেট",m.target]].filter(r=>r[1]!==undefined&&r[1]!==""&&r[1]!==null);
 const sq=[...(m.inningsHistory||[]).map(h=>({t:h.battingTeam,p:h.players||[]})),{t:m.battingTeam,p:m.players||[]}].filter(x=>x.t&&x.p.length);
 return`<div class="lp-grid">${rows.map(r=>`<div class="lp-st"><b style="font-size:16px">${esc(r[1])}</b><span>${r[0]}</span></div>`).join("")}</div>
 ${sq.map(s=>`<div class="lp-inn">👥 ${esc(s.t)} — ব্যাটিং তালিকা</div><p style="margin:0">${s.p.map(p=>esc(p.name)).join(" • ")}</p>`).join("")}
 <p><button class="lp-sm" data-a="share">📤 WhatsApp-এ শেয়ার</button></p>`}
function adminBar(){
 if(!admin)return showLogin?`<div class="lp-adm"><input id="lpEm" type="email" placeholder="Admin email" style="max-width:200px"><input id="lpPw" type="password" placeholder="Password" style="max-width:160px"><button data-a="login">Login</button><span>${esc(msg)}</span></div>`:`<div class="lp-adm"><button data-a="showLogin">🔐 Admin</button></div>`;
 return`<div class="lp-adm"><b>⚙️ Admin নিয়ন্ত্রণ:</b><button data-a="enabled">${X.enabled===false?"▶ কমেন্ট্রি চালু করুন":"⏸ কমেন্ট্রি বন্ধ করুন"}</button><button data-a="defLang" data-v="bn">সবার জন্য বাংলা${(X.lang||"bn")==="bn"?" ✓":""}</button><button data-a="defLang" data-v="en">সবার জন্য English${X.lang==="en"?" ✓":""}</button><button data-a="note">📝 নোট যোগ</button><button data-a="dl">⬇️ কমেন্ট্রি TXT</button><button data-a="clear">🗑️ সব সম্পাদনা মুছুন</button><a href="history.html">📚 পুরনো সব রেকর্ড</a><span>${esc(msg)}</span></div>`}
function render(){
 if(!root)return;
 if(!M){root.innerHTML="";return}
 const L=C.innings(M);
 const body={report:()=>reportTab(L),comm:()=>commTab(L),overs:()=>oversTab(L),chart:()=>L.map(chart).join("")||"<p class='muted'>এখনও কোনো তথ্য নেই।</p>",info:()=>infoTab(L)}[tab]();
 root.innerHTML=`<section class="lp">${head(L)}<div class="lp-tabs">${[["comm","📢 কমেন্ট্রি"],["report","📝 রিপোর্ট"],["overs","🔢 ওভার"],["chart","📊 চার্ট ও পরিসংখ্যান"],["info","ℹ️ তথ্য"]].map(([k,t])=>`<button data-a="tab" data-v="${k}" class="${tab===k?"on":""}">${t}</button>`).join("")}</div><div class="lp-body">${body}</div>${adminBar()}</section>`}
async function patch(p){try{await setDoc(doc(db,"liveExtras",M.id),p,{merge:true});msg=""}catch(e){msg="❌ "+(e.code==="permission-denied"?"অনুমতি নেই — firestore.rules-এ liveExtras-এর নিয়ম publish করুন":e.message)}render()}
const editP=(k,o)=>patch({edits:{[k]:o}});
function txt(){return C.timeline(M,X,"all").filter(x=>x.type==="ball").reverse().map(x=>`${x.label}  ${text(x)}`).join("\n")}
async function onClick(e){
 const t=e.target.closest&&e.target.closest("[data-a]");if(!t)return;const a=t.dataset.a,v=t.dataset.v,k=t.dataset.k;
 if(a==="voice"){toggleVoice();render();return}
 if(a==="voiceMode"){voiceHi=!voiceHi;render();return}
 if(a==="copyReport"||a==="shareReport"){const R=C.matchReport(M),t=`🏏 ${R.title}\n\n${R.paragraphs.join("\n\n")}\n\n${location.origin}${location.pathname}?match=${encodeURIComponent(M.id)}`;
  if(a==="shareReport")window.open("https://wa.me/?text="+encodeURIComponent(t),"_blank");else{try{navigator.clipboard.writeText(t)}catch(e){window.prompt("কপি করুন:",t)}}return}
 if(a==="tab"){tab=v;shown=40;render()}
 else if(a==="filter"){filter=v;shown=40;render()}
 else if(a==="more"){shown+=40;render()}
 else if(a==="lang"){lang=v;try{localStorage.setItem("vcajLpLang",v)}catch{}render()}
 else if(a==="share"){const u=location.origin+location.pathname+"?match="+encodeURIComponent(M.id);window.open("https://wa.me/?text="+encodeURIComponent(`🏏 ${M.team1Name} বনাম ${M.team2Name}\n${M.battingTeam||""} ${M.score}/${M.wickets}\n${u}`),"_blank")}
 else if(a==="showLogin"){showLogin=true;render()}
 else if(a==="login"){try{await signInWithEmailAndPassword(auth,document.getElementById("lpEm").value.trim(),document.getElementById("lpPw").value)}catch{msg="Login হয়নি";render()}}
 else if(!admin)return;
 else if(a==="enabled")patch({enabled:X.enabled===false});
 else if(a==="defLang")patch({lang:v});
 else if(a==="hide")editP(k,{hidden:true});
 else if(a==="pin"){const cur=(X.edits||{})[k]||{};editP(k,{pinned:!cur.pinned})}
 else if(a==="edit"){editing=k;render()}
 else if(a==="saveEdit"){const el=document.getElementById("lpEdit");editing="";editP(k,{text:(el.value||"").trim()})}
 else if(a==="reset"){editP(k,{text:""})}
 else if(a==="note"){const s=(window.prompt("দর্শকদের জন্য মন্তব্য লিখুন:")||"").trim();if(s)patch({notes:[...(X.notes||[]),{id:"N"+Date.now().toString(36),at:new Date().toISOString(),text:s}]})}
 else if(a==="delNote")patch({notes:(X.notes||[]).filter(n=>n.id!==k)});
 else if(a==="clear"){if(window.confirm("এই ম্যাচের সব সম্পাদনা, লুকানো, পিন ও নোট মুছবেন? (আসল কমেন্ট্রি অক্ষত থাকবে)"))patch({edits:{},notes:[]}).then(()=>setDoc(doc(db,"liveExtras",M.id),{edits:{},notes:[]},{merge:false}))}
 else if(a==="dl"){const b=document.createElement("a");b.href=URL.createObjectURL(new Blob(["\ufeff"+txt()],{type:"text/plain"}));b.download=`commentary-${M.id}.txt`;b.click()}}
const supported=()=>typeof window!=="undefined"&&window.speechSynthesis&&typeof window.SpeechSynthesisUtterance==="function";
function voiceFor(l){const vs=window.speechSynthesis.getVoices()||[];const pre=l==="bn"?"bn":"en";return vs.find(v=>(v.lang||"").toLowerCase().replace("_","-").startsWith(pre+"-in"))||vs.find(v=>(v.lang||"").toLowerCase().startsWith(pre))||null}
const newestBall=()=>C.timeline(M,X,"all").find(x=>x.type==="ball")||null;
function toggleVoice(){
 voiceMsg="";
 if(voiceOn){voiceOn=false;try{window.speechSynthesis.cancel()}catch(e){}return}
 if(!supported()){voiceMsg="এই ব্রাউজারে ভয়েস সুবিধা নেই।";return}
 if(!voiceFor(getLang())){voiceMsg=getLang()==="bn"?"এই ফোনে বাংলা ভয়েস পাওয়া যায়নি। ফোনের Settings → Text-to-speech-এ Bengali ভয়েস যোগ করুন, অথবা English মোড বেছে নিন।":"এই ফোনে English ভয়েস পাওয়া যায়নি।";return}
 voiceOn=true;const t=newestBall();lastId=t?t.e.eventId:""}   // start from NOW: old balls are never read out
function speakNew(){
 if(!voiceOn||!M||!supported())return;
 const t=newestBall();if(!t||t.e.eventId===lastId)return;lastId=t.e.eventId;
 if(voiceHi&&!["wicket","four","six"].includes(t.kind))return;
 const v=voiceFor(getLang());if(!v){voiceOn=false;voiceMsg="ভয়েস পাওয়া যায়নি, বন্ধ করা হলো।";return}
 try{const u=new window.SpeechSynthesisUtterance(text(t));u.voice=v;u.lang=v.lang;u.rate=1;window.speechSynthesis.cancel();window.speechSynthesis.speak(u)}catch(e){}}
function onLive(ev){
 M=ev.detail||null;
 if(M&&M.id!==subId){subId=M.id;if(unsub)unsub();X={};shown=40;
  unsub=onSnapshot(doc(db,"liveExtras",M.id),s=>{X=s.exists()?s.data():{};render()},()=>{X={};render()})}
 if(!M&&unsub){unsub();unsub=null;subId=""}
 render();speakNew()}
function init(){
 const box=document.getElementById("liveBox");if(!box)return;
 css();root=document.createElement("div");root.id="lpRoot";box.insertAdjacentElement("afterend",root);
 root.addEventListener("click",onClick);
 window.addEventListener("vcaj-live",onLive);
 onAuthStateChanged(auth,u=>{admin=isAdmin(u);render()});
 if(window.__vcajLive)onLive({detail:window.__vcajLive})}
init();
export{init};
