/* "প্রশ্ন করুন" assistant — a rule-based helper (NOT an AI model). Reads the site's own match data once, then answers by counting.
   Add it to any public page with:  <script type="module" src="ask-widget.js"></script>
   Or put <div id="askMount"></div> on a page (ask.html does) to show it inline instead of the floating button. */
import {db,collection,doc,getDoc,getDocs} from "./firebase.js";
import {aggregate,answer,SUGGEST} from "./ask-core.js";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const WELCOME="🤖 আমি এই টুর্নামেন্টের স্কোর-তথ্য থেকে উত্তর দিই। আমি **AI নই** — নিয়ম মিলিয়ে, আসল স্কোর গুনে বলি। নিচের প্রশ্নগুলোয় চাপ দিন, বা নিজে লিখুন।";
let DATA=null,loadedAt=0,loading=null,root=null,open=false,inline=false,busy=false;
let msgs=[{who:"bot",text:WELCOME.replace(/\*\*/g,"")}];
const todayISO=(d=0)=>new Date(Date.now()+d*864e5-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
async function loadData(){
 if(DATA&&Date.now()-loadedAt<180000)return DATA;
 if(loading)return loading;
 loading=(async()=>{
  const out={agg:{players:{},teams:{},matches:[],nMatches:0},schedule:null,champion:"",prizes:null,nextLine:"",error:""};
  let docs=[];const names={};
  try{docs=(await getDocs(collection(db,"liveMatches"))).docs.map(d=>({id:d.id,...d.data()}))}catch(e){out.error="ম্যাচের তথ্য এখন পড়া যাচ্ছে না।"}
  out.agg=aggregate(docs.filter(m=>m.publicHidden!==true));
  try{(await getDocs(collection(db,"teams"))).docs.forEach(d=>{names[d.id]=d.data().name||d.id})}catch(e){}
  const cnt={};docs.forEach(m=>{if(m.season)cnt[m.season]=(cnt[m.season]||0)+1});
  const season=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0]?.[0]||String(window.VCAJ_SEASON||2026);
  let cur=null,fx=null;
  try{const b=await getDoc(doc(db,"tournaments",season));if(b.exists())cur=b.data()}catch(e){}
  try{const f=await getDoc(doc(db,"tournaments","fixtures-"+season));if(f.exists())fx=f.data()}catch(e){}
  if(cur&&cur.championTeamId)out.champion=names[cur.championTeamId]||"";
  try{
   const F=await import("./fixtures-core.js"),B=await import("./broadcast-core.js");
   if(fx&&fx.fixtures&&Object.keys(fx.fixtures).length){
    const nameOf=id=>names[id]||id;
    out.schedule=F.items(fx.fixtures,cur||{slots:[],winners:{},matchIds:{}},nameOf).map(x=>({no:x.no,label:F.STAGE_LABEL[x.stage],a:x.aName,b:x.bName,date:x.fx.date||"",ms:x.ms,venue:x.fx.venue||fx.venue||"",postponed:x.fx.status==="postponed",done:!!(cur&&cur.winners&&cur.winners[x.key]),
      when:x.fx.date?`${F.dayTitle(x.fx.date)}${x.fx.time?", "+B.fmtTime(x.fx.time):""}`:""}));
    out.countdown=F.countdown;
    const nx=out.schedule.filter(x=>x.ms>=Date.now()&&!x.postponed&&!x.done).sort((p,q)=>p.ms-q.ms)[0];
    if(nx)out.nextLine=`⏭️ পরের ম্যাচ: M${nx.no} ${nx.a} বনাম ${nx.b} — ${nx.when}`}
  }catch(e){}
  try{const P=await import("./prizes-data.js");out.prizes={main:P.MAIN||[],specialCount:(P.SPECIAL||[]).length}}catch(e){}
  DATA=out;loadedAt=Date.now();loading=null;return out})();
 return loading}
function css(){
 if(document.getElementById("askcss"))return;const s=document.createElement("style");s.id="askcss";
 s.textContent=`.ask-fab{position:fixed;left:14px;bottom:86px;z-index:9998;border:0;border-radius:99px;background:linear-gradient(135deg,#ff8a1f,#ff6a00);color:#fff;font-weight:800;font-size:14px;padding:11px 16px;box-shadow:0 10px 24px rgba(0,0,0,.28);cursor:pointer}
.ask-box{display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#0d2344);border:1px solid var(--line,#dbe4f0);border-radius:18px;overflow:hidden}
.ask-pop{position:fixed;left:10px;right:10px;bottom:10px;max-width:460px;height:min(78vh,620px);z-index:9999;box-shadow:0 18px 44px rgba(0,0,0,.35)}
.ask-inl{min-height:70vh}
.ask-h{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:linear-gradient(135deg,#0d2344,#17365f);color:#fff;font-weight:800}.ask-h button{background:transparent;border:0;color:#fff;font-size:16px;cursor:pointer;margin-left:8px}
.ask-m{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.am{max-width:92%;padding:10px 12px;border-radius:14px;line-height:1.65;white-space:pre-wrap;word-break:break-word;font-size:14px}.am.bot{background:rgba(13,35,68,.08);align-self:flex-start}.am.me{background:#ff8a1f;color:#fff;align-self:flex-end}
.am a{display:inline-block;margin-top:6px;padding:5px 11px;border-radius:99px;background:#dc2626;color:#fff;font-weight:800;text-decoration:none;font-size:13px}
.ask-c{display:flex;gap:6px;flex-wrap:wrap;padding:6px 12px}.ask-c button{border:1px solid var(--line,#dbe4f0);background:transparent;color:inherit;border-radius:99px;padding:5px 11px;font-size:12.5px;font-weight:700;cursor:pointer}
.ask-i{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line,#dbe4f0)}.ask-i input{flex:1;font:inherit;padding:9px 12px;border-radius:12px;border:1px solid var(--line,#dbe4f0);background:transparent;color:inherit}.ask-i button{border:0;border-radius:12px;background:#ff8a1f;color:#fff;font-weight:800;padding:0 16px;cursor:pointer}
.ask-f{font-size:11px;opacity:.7;padding:0 14px 8px}`;
 document.head.appendChild(s)}
function draw(){
 if(!root)return;
 const box=`<div class="ask-box ${inline?"ask-inl":"ask-pop"}"><div class="ask-h"><span>🤖 প্রশ্ন করুন</span><span><button data-a="clear" title="নতুন করে শুরু">🗑️</button>${inline?"":'<button data-a="close" title="বন্ধ">✕</button>'}</span></div>
 <div class="ask-m" id="askMsgs">${msgs.map(m=>`<div class="am ${m.who}">${esc(m.text)}${(m.links||[]).map(id=>`<br><a href="${esc(new URL("live.html?match="+encodeURIComponent(id),location.href).href)}">🔴 লাইভ দেখুন</a>`).join("")}</div>`).join("")}${busy?'<div class="am bot">…</div>':""}</div>
 <div class="ask-c">${SUGGEST.map(s=>`<button data-a="ask" data-q="${esc(s)}">${esc(s)}</button>`).join("")}</div>
 <div class="ask-i"><input id="askIn" placeholder="যেমন: সর্বোচ্চ রান কার?" autocomplete="off"><button data-a="send">পাঠান</button></div>
 <div class="ask-f">নিয়ম-ভিত্তিক সহকারী, AI নয় • অনুশীলন ও লুকানো ম্যাচ ধরা হয় না • ভুল মনে হলে Admin-কে জানান</div></div>`;
 root.innerHTML=inline?box:(open?box:`<button class="ask-fab" data-a="open">🤖 প্রশ্ন করুন</button>`);
 const m=document.getElementById("askMsgs");if(m)m.scrollTop=m.scrollHeight}
async function ask(q){
 q=String(q||"").trim();if(!q||busy)return;
 msgs.push({who:"me",text:q});busy=true;draw();
 let r;
 try{const D=await loadData();
  r=answer(q,{agg:D.agg,now:Date.now(),today:todayISO(),tomorrow:todayISO(1),schedule:D.schedule,champion:D.champion,prizes:D.prizes,nextLine:D.nextLine,countdown:D.countdown});
  if(D.error&&D.agg.nMatches===0)r={text:D.error+" পরে আবার চেষ্টা করুন।"}
 }catch(e){r={text:"দুঃখিত, এখন উত্তর দিতে পারছি না। পরে আবার চেষ্টা করুন।"}}
 busy=false;msgs.push({who:"bot",text:r.text,links:r.links});draw()}
function onClick(e){
 const t=e.target.closest&&e.target.closest("[data-a]");if(!t)return;const a=t.dataset.a;
 if(a==="open"){open=true;draw();const i=document.getElementById("askIn");i&&i.focus&&i.focus()}
 else if(a==="close"){open=false;draw()}
 else if(a==="clear"){msgs=[msgs[0]];draw()}
 else if(a==="ask")return ask(t.dataset.q)
 else if(a==="send"){const i=document.getElementById("askIn");const v=i?i.value:"";if(i)i.value="";return ask(v)}}
function onKey(e){if(e.key==="Enter"&&e.target&&e.target.id==="askIn"){const v=e.target.value;e.target.value="";return ask(v)}}
export function init(){
 if(root)return;
 css();const mount=document.getElementById("askMount");
 if(mount){inline=true;root=mount}else{root=document.createElement("div");root.id="askRoot";document.body.appendChild(root)}
 root.addEventListener("click",onClick);root.addEventListener("keydown",onKey);draw()}
init();
