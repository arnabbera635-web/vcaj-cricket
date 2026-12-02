import {auth,db,isAdmin,onAuthStateChanged,signInWithEmailAndPassword,collection,doc,getDocs,writeBatch} from "./firebase.js";
const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let M=[],inMatches=new Set(),inLive=new Set(),recs=new Set(),awards=[],sel=new Set();
const ms=t=>t&&t.toMillis?t.toMillis():(typeof t==="number"?t:(t&&t.seconds?t.seconds*1000:0));
const STATUS={LIVE:["🔴 চলছে","l"],COMPLETED:["✅ শেষ","v"]};
const label=m=>`${m.team1Name||"?"} বনাম ${m.team2Name||"?"}`;
const view=()=>{const f=$("flt").value,q=$("q").value.trim().toLowerCase();return M.filter(m=>(f==="all"||(f==="hidden"?m.publicHidden===true:m.publicHidden!==true))&&(!q||label(m).toLowerCase().includes(q)||String(m.stageName||m.stage||"").toLowerCase().includes(q)))};
function render(){
 const hidden=M.filter(m=>m.publicHidden===true).length;
 $("tiles").innerHTML=`<div class="tile"><b>${M.length}</b><span>মোট ম্যাচ</span></div><div class="tile"><b>${M.length-hidden}</b><span>সবার পেজে দেখা যাচ্ছে</span></div><div class="tile"><b>${hidden}</b><span>🙈 লুকানো</span></div>`;
 const L=view();
 $("list").innerHTML=L.length?L.map(m=>{const st=STATUS[m.status]||[m.status||"—",""];const rc=awards.filter(a=>a.matchId===m.id).length+(recs.has(m.id)?1:0);
  return`<div class="rw"><input type="checkbox" data-k="${esc(m.id)}" ${sel.has(m.id)?"checked":""}><div><b>${esc(label(m))}</b> <span class="b ${st[1]}">${esc(st[0])}</span><span class="b ${m.publicHidden===true?"h":"v"}">${m.publicHidden===true?"🙈 লুকানো":"👁️ দেখা যাচ্ছে"}</span><br><small>${esc(m.stageName||m.stage||"")}${m.season?" • "+esc(m.season):""}${m.resultText?" • "+esc(m.resultText):""}${rc?` • সঙ্গের রেকর্ড/Award ${rc}টি`:""} • ${esc(m.id)}</small></div><div class="rr"><button class="sm" data-t="${esc(m.id)}">${m.publicHidden===true?"👁️ দেখান":"🙈 লুকান"}</button></div></div>`}).join(""):"<p class='muted'>কোনো ম্যাচ নেই।</p>";
 $("list").querySelectorAll("[data-k]").forEach(c=>c.onchange=()=>{c.checked?sel.add(c.dataset.k):sel.delete(c.dataset.k)});
 $("list").querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>apply([b.dataset.t],M.find(m=>m.id===b.dataset.t).publicHidden!==true))}
async function apply(ids,hide){
 if(!ids.length){$("msg").textContent="কোনো ম্যাচ বাছা হয়নি";return}
 if(hide&&!confirm(`${ids.length}টি ম্যাচ সবার পেজ থেকে লুকাবেন?`))return;
 const flag={publicHidden:hide,publicHiddenAtMs:Date.now()},ops=[];
 for(const id of ids){
  if(inMatches.has(id))ops.push(["matches",id]);
  if(inLive.has(id))ops.push(["liveMatches",id]);
  if(recs.has(id))ops.push(["publicMatchRecords",id]);
  awards.filter(a=>a.matchId===id).forEach(a=>ops.push(["awards",a.id]))}
 $("msg").textContent="সেভ হচ্ছে…";
 try{
  for(let i=0;i<ops.length;i+=400){const b=writeBatch(db);ops.slice(i,i+400).forEach(([c,id])=>b.update(doc(db,c,id),flag));await b.commit()}
  M.forEach(m=>{if(ids.includes(m.id))m.publicHidden=hide});ids.forEach(i=>sel.delete(i));
  $("msg").textContent=`✅ ${ids.length}টি ম্যাচ ${hide?"লুকানো":"আবার দেখানো"} হয়েছে (${ops.length}টি নথি)`;render()
 }catch(e){$("msg").textContent="❌ "+(e.code==="permission-denied"?"অনুমতি নেই — Admin হিসেবে Login আছে কি?":e.message)}}
async function load(){
 $("list").textContent="লোড হচ্ছে…";
 const rd=async n=>{try{return(await getDocs(collection(db,n))).docs.map(d=>({...d.data(),id:d.id}))}catch(e){return null}};
 const [a,b,c,d]=await Promise.all([rd("matches"),rd("liveMatches"),rd("publicMatchRecords"),rd("awards")]);
 if(!a&&!b){$("list").innerHTML="<p class='muted'>ম্যাচ লোড হয়নি।</p>";return}
 const by={};
 (b||[]).forEach(x=>by[x.id]={...x});
 (a||[]).forEach(x=>by[x.id]={...(by[x.id]||{}),...x});
 // a match is "hidden" if ANY of its copies carries the flag, so a half-applied change is never missed
 (b||[]).concat(a||[]).forEach(x=>{if(x.publicHidden===true)by[x.id].publicHidden=true});
 M=Object.values(by).sort((p,q)=>ms(q.updatedAt)-ms(p.updatedAt));
 inMatches=new Set((a||[]).map(x=>x.id));inLive=new Set((b||[]).map(x=>x.id));recs=new Set((c||[]).map(x=>x.id));awards=(d||[]).filter(x=>x.matchId);
 render()}
$("flt").onchange=render;$("q").oninput=render;
$("selAll").onclick=()=>{view().forEach(m=>sel.add(m.id));render()};$("selNone").onclick=()=>{sel.clear();render()};
$("hideSel").onclick=()=>apply([...sel],true);$("showSel").onclick=()=>apply([...sel],false);$("reload").onclick=load;
$("lb").onclick=async()=>{try{await signInWithEmailAndPassword(auth,$("em").value.trim(),$("pw2").value)}catch{$("lm").textContent="Login হয়নি"}};
onAuthStateChanged(auth,async u=>{const ok=isAdmin(u);$("lg").classList.toggle("hide",ok);$("app").classList.toggle("hide",!ok);if(ok)await load()});
