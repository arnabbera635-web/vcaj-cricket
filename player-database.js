import {db,collection,getDocs} from "./firebase.js";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num=v=>Number(v)||0;
let players=[],teams=[];
function teamName(p){return p.teamName||teams.find(t=>t.id===p.teamId)?.name||"দল নির্ধারিত নয়";}
function render(){
 const q=$("playerSearch").value.trim().toLocaleLowerCase(),team=$("teamFilter").value;
 const rows=players.filter(p=>(!team||p.teamId===team)&&(!q||`${p.name||""} ${teamName(p)}`.toLocaleLowerCase().includes(q)));
 $("playerCount").textContent=`মোট ${players.length} জন খেলোয়াড় • ${rows.length} জন দেখানো হচ্ছে`;
 $("playerGrid").innerHTML=rows.length?rows.map(p=>`<a class="pdb-card" href="player.html?id=${encodeURIComponent(p.id)}"><div class="pdb-head"><div class="pdb-avatar">${esc((p.name||"?").trim().slice(0,1))}</div><div><div class="pdb-name">${esc(p.name||"নাম নেই")}</div><div class="pdb-team">${esc(teamName(p))}</div></div></div><div class="pdb-stats"><div><b>${num(p.totalRuns)}</b><span>রান</span></div><div><b>${num(p.totalWickets)}</b><span>উইকেট</span></div><div><b>${num(p.totalMatches)}</b><span>ম্যাচ</span></div></div></a>`).join(""):`<div class="card pdb-empty">কোনো খেলোয়াড় পাওয়া যায়নি।</div>`;
}
async function init(){
 try{
  const [ps,ts]=await Promise.all([getDocs(collection(db,"players")),getDocs(collection(db,"teams"))]);
  players=ps.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||"").localeCompare(b.name||""));
  teams=ts.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||"").localeCompare(b.name||""));
  $("teamFilter").innerHTML='<option value="">সব দল</option>'+teams.map(t=>`<option value="${esc(t.id)}">${esc(t.name||t.id)}</option>`).join("");
  $("playerSearch").addEventListener("input",render);$("teamFilter").addEventListener("change",render);
  render();$("dbStatus").textContent="Firebase থেকে তথ্য লোড হয়েছে";
 }catch(e){console.error("Player database load failed",e);$("playerCount").textContent="খেলোয়াড়ের তথ্য লোড হয়নি";$("dbStatus").textContent=e.code==="permission-denied"?"Firestore Rules-এ public read permission পরীক্ষা করুন।":(e.message||"Firebase সংযোগ পরীক্ষা করুন।");$("playerGrid").innerHTML='<div class="card pdb-empty">ডেটাবেস লোড করা যায়নি। Firebase connection ও Firestore Rules পরীক্ষা করুন।</div>';}
}
init();
