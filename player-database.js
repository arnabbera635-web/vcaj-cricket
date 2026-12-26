import {db,collection,getDocs} from "./firebase.js";
const $=id=>document.getElementById(id);
const n=v=>Number(v)||0;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let players=[],teams=[];
const val=(p,...keys)=>{for(const k of keys)if(p[k]!==undefined&&p[k]!==null)return p[k];return 0};
const stat=(label,value)=>`<div class="pd-stat"><span>${label}</span><b>${esc(value)}</b></div>`;
const table=(rows)=>`<table class="pd-table"><tbody>${rows.map(([a,b])=>`<tr><th>${a}</th><td>${esc(b)}</td></tr>`).join("")}</tbody></table>`;
function renderList(){
 const q=$("pdSearch").value.trim().toLowerCase(),team=$("pdTeam").value;
 const list=players.filter(p=>(!team||p.teamId===team)&&(!q||`${p.name||""} ${p.teamName||""}`.toLowerCase().includes(q)));
 $("pdStatus").textContent=`মোট ${players.length} জন খেলোয়াড় • ${list.length} জন দেখানো হচ্ছে`;
 $("pdGrid").innerHTML=list.length?list.map(p=>`<article class="pd-card" data-player="${esc(p.id)}"><div class="pd-card-head"><div class="pd-avatar">${esc((p.name||"?").trim().slice(0,1))}</div><div><h3>${esc(p.name||"নাম নেই")}</h3><div class="pd-muted">${esc(p.teamName||teams.find(t=>t.id===p.teamId)?.name||"দল নির্ধারিত নয়")}</div></div></div><div class="pd-mini"><div><b>${n(val(p,"totalRuns","runs"))}</b><span>রান</span></div><div><b>${n(val(p,"totalWickets","wickets"))}</b><span>উইকেট</span></div><div><b>${n(val(p,"totalMatches","matches"))}</b><span>ম্যাচ</span></div></div></article>`).join(""):`<div class="card pd-empty">কোনো খেলোয়াড় পাওয়া যায়নি।</div>`;
 $("pdGrid").querySelectorAll("[data-player]").forEach(el=>el.addEventListener("click",()=>showPlayer(el.dataset.player)));
}
function showPlayer(id){
 const p=players.find(x=>x.id===id);if(!p)return;
 const runs=n(val(p,"totalRuns","runs")),balls=n(val(p,"totalBalls","ballsFaced")),wickets=n(val(p,"totalWickets","wickets")),matches=n(val(p,"totalMatches","matches"));
 const fours=n(val(p,"totalFours","fours")),sixes=n(val(p,"totalSixes","sixes"));
 const sr=balls?(runs*100/balls).toFixed(2):"—",avg=matches?(runs/matches).toFixed(2):"—";
 const bowlBalls=n(val(p,"totalBowlingBalls","bowlingBalls")),bowlRuns=n(val(p,"totalBowlingRuns","bowlingRuns"));
 const overs=`${Math.floor(bowlBalls/6)}.${bowlBalls%6}`,economy=bowlBalls?(bowlRuns/(bowlBalls/6)).toFixed(2):"—";
 $("pdAvatar").textContent=(p.name||"?").trim().slice(0,1);$("pdName").textContent=p.name||"নাম নেই";
 $("pdTeamName").textContent=p.teamName||teams.find(t=>t.id===p.teamId)?.name||"দল নির্ধারিত নয়";$("pdId").textContent=`Player ID: ${p.id}`;
 $("pdBatStats").innerHTML=[stat("ম্যাচ",matches),stat("রান",runs),stat("বল",balls),stat("গড়",avg),stat("Strike Rate",sr),stat("৪",fours),stat("৬",sixes),stat("সর্বোচ্চ রান",val(p,"highestScore","highScore")||"—")].join("");
 $("pdBatTable").innerHTML=table([["মোট রান",runs],["মোট বল",balls],["ব্যাটিং গড়",avg],["স্ট্রাইক রেট",sr],["চার",fours],["ছক্কা",sixes],["সর্বোচ্চ স্কোর",val(p,"highestScore","highScore")||"তথ্য নেই"]]);
 $("pdBowlTable").innerHTML=table([["ওভার",overs],["দেওয়া রান",bowlRuns],["উইকেট",wickets],["ইকোনমি",economy],["সেরা বোলিং",val(p,"bestBowling")||"তথ্য নেই"],["মেইডেন",n(val(p,"totalMaidens","maidens"))]]);
 $("pdFieldTable").innerHTML=table([["ক্যাচ",n(val(p,"fieldingCatches","catches"))],["রান আউট",n(val(p,"fieldingRunOuts","runOuts"))],["স্টাম্পিং",n(val(p,"fieldingStumpings","stumpings"))],["মোট ফিল্ডিং ডিসমিসাল",n(val(p,"fieldingDismissals"))]]);
 $("pdProfile").classList.add("show");history.replaceState(null,"",`?id=${encodeURIComponent(id)}`);$("pdProfile").scrollIntoView({behavior:"smooth",block:"start"});
}
$("pdSearch").addEventListener("input",renderList);$("pdTeam").addEventListener("change",renderList);
$("pdClose").addEventListener("click",()=>{$("pdProfile").classList.remove("show");history.replaceState(null,"",location.pathname);});
$("pdPrint").addEventListener("click",()=>window.print());
$("pdShare").addEventListener("click",async()=>{const data={title:`${$("pdName").textContent} — VCAJ Player Profile`,url:location.href};try{if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(data.url);alert("প্রোফাইল লিংক কপি হয়েছে");}}catch{}});
async function init(){
 try{
  const [ps,ts]=await Promise.all([getDocs(collection(db,"players")),getDocs(collection(db,"teams"))]);
  players=ps.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||"").localeCompare(b.name||""));
  teams=ts.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||"").localeCompare(b.name||""));
  $("pdTeam").innerHTML='<option value="">সব দল</option>'+teams.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");
  renderList();
  const id=new URLSearchParams(location.search).get("id");if(id)showPlayer(id);
 }catch(e){$("pdStatus").textContent=`ডেটা লোড হয়নি: ${e.message}`;$("pdGrid").innerHTML='<div class="card pd-empty">Firebase connection বা Firestore rules পরীক্ষা করুন।</div>';console.error(e);}
}
init();
