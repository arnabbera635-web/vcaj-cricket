/* "মোট হিসাব" panel for the Accounts page — read-only, works for Admin and for office-bearers with the "হিসাব দেখা" permission.
   Same rules as the Vouchers page summary: cancelled (বাতিল) records are left out, rejected vouchers are left out,
   team money that is already inside a registration is not counted twice. */
import {db,collection,getDocs} from "./firebase.js";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=v=>(Number(v)<0?"−":"")+"₹"+Math.abs(Number(v)||0).toLocaleString("en-IN");
const num=v=>Number(v)||0;
let T={isDeskReceipt:r=>!!(r&&r.payer&&!r.type),teamReceiptIncome:null};
try{T=await import("./team-income.js")}catch(e){console.warn("team-income.js পাওয়া যায়নি",e)}
const rd=async n=>{try{return(await getDocs(collection(db,n))).docs.map(d=>({...d.data(),id:d.id}))}catch(e){return null}};
const LABEL={member:"সদস্য চাঁদা",donation:"অতিথি অনুদান",sponsor:"Sponsor"};
export function compute(R,V,G){
 R=R||[];V=V||[];G=G||[];
 const live=R.filter(r=>!r.voided),by={member:0,donation:0,sponsor:0};
 live.forEach(r=>{if(by[r.type]!==undefined)by[r.type]+=num(r.amount)});
 const reg=G.reduce((a,g)=>a+num(g.totalPaid),0);
 const desk=T.teamReceiptIncome?T.teamReceiptIncome(live.filter(T.isDeskReceipt),G):{total:0,counted:[],skipped:[]};
 const income=reg+desk.total+by.member+by.donation+by.sponsor;
 const lv=V.filter(v=>v.status!=="rejected"&&!v.voided),expense=lv.reduce((a,v)=>a+num(v.total),0);
 const pending=V.filter(v=>v.status==="pending"&&!v.voided).reduce((a,v)=>a+num(v.total),0);
 const cats={};lv.forEach(v=>{cats[v.cat||"অন্যান্য"]=(cats[v.cat||"অন্যান্য"]||0)+num(v.total)});
 const voided=R.filter(r=>r.voided).length+V.filter(v=>v.voided).length;
 return{income,expense,balance:income-expense,pending,reg,desk:desk.total,by,cats,voided,hasTeamIncome:!!T.teamReceiptIncome}}
export async function run(){
 const box=$("acTotals");if(!box)return;
 box.innerHTML='<p class="muted">মোট হিসাব লোড হচ্ছে…</p>';
 const [R,V,G]=await Promise.all([rd("paymentReceipts"),rd("paymentVouchers"),rd("teamRegistrations")]);
 const miss=[R===null&&"রসিদ",V===null&&"ভাউচার",G===null&&"দল নিবন্ধন"].filter(Boolean);
 const c=compute(R,V,G);
 box.innerHTML=`<h2 style="margin:0 0 10px">📊 মোট হিসাব</h2>
 ${miss.length?`<p class="muted" style="color:#b91c1c">⚠️ এগুলো পড়ার অনুমতি নেই বা পড়া যায়নি: ${esc(miss.join(", "))} — তাই নিচের যোগফল অসম্পূর্ণ।</p>`:""}
 <div class="stat-grid"><div class="stat-box"><span>মোট আয়</span><strong>${money(c.income)}</strong></div><div class="stat-box"><span>মোট ব্যয়</span><strong>${money(c.expense)}</strong></div><div class="stat-box"><span>বর্তমান জমা (আয় − ব্যয়)</span><strong style="${c.balance<0?"color:#dc2626":""}">${money(c.balance)}</strong></div><div class="stat-box"><span>অনুমোদনের অপেক্ষায় (ব্যয়ের মধ্যে)</span><strong>${money(c.pending)}</strong></div></div>
 <div class="table-wrap" style="margin-top:12px"><table><tr><th>আয়ের উৎস</th><th>টাকা</th></tr><tr><td>দল নিবন্ধন (মোট পরিশোধিত)</td><td>${money(c.reg)}</td></tr>${c.hasTeamIncome?`<tr><td>টিম রসিদ (নিবন্ধন ছাড়া দল)</td><td>${money(c.desk)}</td></tr>`:""}<tr><td>${LABEL.member}</td><td>${money(c.by.member)}</td></tr><tr><td>${LABEL.donation}</td><td>${money(c.by.donation)}</td></tr><tr><td>${LABEL.sponsor}</td><td>${money(c.by.sponsor)}</td></tr></table></div>
 <div class="table-wrap" style="margin-top:12px"><table><tr><th>খরচের খাত</th><th>টাকা</th></tr>${Object.entries(c.cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<tr><td>${esc(k)}</td><td>${money(v)}</td></tr>`).join("")||'<tr><td colspan="2" class="muted">কোনো খরচ নেই</td></tr>'}</table></div>
 <p class="muted" style="font-size:12.5px;margin-top:10px">ℹ️ বাতিল করা রসিদ-ভাউচার${c.voided?` (${c.voided}টি)`:""} ও ফেরত দেওয়া ভাউচার এতে ধরা হয়নি। এটা খাতার হিসাব; হাতে বা ব্যাংকে আসল টাকা এর সঙ্গে মিলছে কি না, সেটা কোষাধ্যক্ষকে গুনে মেলাতে হবে।</p>`}
run();
