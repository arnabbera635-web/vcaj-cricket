/* Rule-based question answering over the site's own score data. NOT an AI model: it matches keywords and names,
   then answers only with numbers counted from the ball-by-ball records. Pure functions (no DOM, no Firebase). */
import * as C from "./comm-core.js";
const {toBn}=C;
const BN="০১২৩৪৫৬৭৮৯",num=v=>Number(v)||0;
export const normQ=s=>String(s||"").replace(/[০-৯]/g,d=>BN.indexOf(d)).toLowerCase().replace(/[?？!।,.;:()"'“”‘’]/g," ").replace(/\s+/g," ").trim();
const N=v=>toBn(v),money=v=>"₹"+N(Number(v).toLocaleString("en-IN"));
const isPractice=m=>String(m.stage||"").toUpperCase()==="PRACTICE"||/practice|অনুশীলন/i.test(String(m.stageName||""));
const isLive=m=>m.status==="LIVE"||String(m.status||"").startsWith("SUPER_OVER");
const sr=(r,b)=>b?Math.round(r*100/b):0,ovs=b=>`${Math.floor(b/6)}.${b%6}`,eco=(r,b)=>b?(Math.round(r*6/b*100)/100):0;

/* ---------- 1) count everything from the matches ---------- */
export function aggregate(docs){
 const players={},teams={},matches=[];
 const P=n=>players[n]||(players[n]={name:n,team:"",bat:{inn:0,runs:0,balls:0,fours:0,sixes:0,outs:0,fifties:0,hundreds:0,hs:null},bowl:{inn:0,wkts:0,runs:0,balls:0,best:null},field:{catches:0,stumpings:0,runOuts:0},matches:new Set()});
 const T=n=>teams[n]||(teams[n]={name:n,played:0,won:0,lost:0,noResult:0,matches:[]});
 let used=0;
 for(const m of docs||[]){
  if(!m||m.publicHidden===true||isPractice(m))continue;
  used++;
  const L=C.innings(m).filter(I=>!I.superOver),other=t=>t===m.team1Name?m.team2Name:m.team1Name;
  let last=0;
  for(const I of L){
   const team=C.teamOf(m,I)||"",F=C.figures(I);
   I.events.forEach(e=>{const t=Date.parse(e.createdAt||"");if(t>last)last=t});
   for(const b of F.bats){if(!b.name)continue;const p=P(b.name);p.matches.add(m.id);if(!p.team)p.team=team;
    if(b.balls>0||b.runs>0){p.bat.inn++;p.bat.runs+=b.runs;p.bat.balls+=b.balls;p.bat.fours+=b.fours;p.bat.sixes+=b.sixes;if(b.out)p.bat.outs++;
     if(b.runs>=100)p.bat.hundreds++;else if(b.runs>=50)p.bat.fifties++;
     if(!p.bat.hs||b.runs>p.bat.hs.runs||(b.runs===p.bat.hs.runs&&!b.out&&p.bat.hs.out))p.bat.hs={runs:b.runs,balls:b.balls,out:b.out,vs:other(team)||"",match:m.id}}}
   for(const w of F.bowls){if(!w.name)continue;const p=P(w.name);p.matches.add(m.id);if(!p.team)p.team=other(team)||"";
    p.bowl.inn++;p.bowl.wkts+=w.wickets;p.bowl.runs+=w.runs;p.bowl.balls+=w.balls;
    if(!p.bowl.best||w.wickets>p.bowl.best.w||(w.wickets===p.bowl.best.w&&w.runs<p.bowl.best.r))p.bowl.best={w:w.wickets,r:w.runs,vs:team||"",match:m.id}}
   for(const e of I.events)if(e.type==="wicket"&&e.fielderName){const p=P(e.fielderName);
    if(e.dismissalType==="caught")p.field.catches++;else if(e.dismissalType==="stumped")p.field.stumpings++;else if(e.dismissalType==="runOut")p.field.runOuts++}}
  const scores=L.map(I=>({team:C.teamOf(m,I)||`ইনিংস ${I.no}`,score:I.score,wkts:I.wickets,overs:ovs(I.legalBalls)}));
  const mm={id:m.id,t1:m.team1Name||"",t2:m.team2Name||"",stage:m.stageName||m.stage||"",status:m.status||"",live:isLive(m),done:m.status==="COMPLETED",result:m.resultText||"",winner:m.winnerTeamName||"",scores,lastMs:last||0,target:num(m.target)};
  matches.push(mm);
  if(mm.done){[mm.t1,mm.t2].filter(Boolean).forEach(t=>{const x=T(t);x.played++;x.matches.push(mm.id)});
   if(mm.winner&&teams[mm.winner]){teams[mm.winner].won++;const lo=other(mm.winner);if(lo&&teams[lo])teams[lo].lost++}else{[mm.t1,mm.t2].forEach(t=>{if(teams[t])teams[t].noResult++})}}
  else[mm.t1,mm.t2].filter(Boolean).forEach(t=>T(t))}
 matches.sort((a,b)=>b.lastMs-a.lastMs);
 const pl=Object.values(players).map(p=>({...p,matches:p.matches.size}));
 return{players:Object.fromEntries(pl.map(p=>[p.name,p])),teams,matches,nMatches:used}}

/* ---------- 2) find names the visitor typed ---------- */
const toks=s=>normQ(s).split(" ").filter(Boolean);
export function findNames(q,names){
 const qs=normQ(q),qt=new Set(qs.split(" ")),hits=[];
 const firsts={};names.forEach(n=>{const f=toks(n)[0];if(f&&f.length>=3)firsts[f]=(firsts[f]||0)+1});
 for(const n of names){
  const nt=toks(n);if(!nt.length)continue;
  const full=qs.includes(nt.join(" "));
  const all=nt.length>1&&nt.every(t=>qt.has(t));
  const first=nt[0].length>=3&&firsts[nt[0]]===1&&qt.has(nt[0]);
  const one=nt.length===1&&nt[0].length>=2&&qt.has(nt[0]);
  if(full||all)hits.push({n,w:3});else if(one)hits.push({n,w:2});else if(first)hits.push({n,w:1})}
 return hits.sort((a,b)=>b.w-a.w||b.n.length-a.n.length).map(h=>h.n)}

const has=(s,...k)=>k.some(x=>s.includes(x));
const NOTE=a=>`\n\n(${N(a.nMatches)}টি ম্যাচের স্কোর থেকে — অনুশীলন ও লুকানো ম্যাচ বাদ)`;
const top=(arr,n,f)=>arr.slice(0,n).map((x,i)=>`${N(i+1)}) ${f(x)}`).join("\n");
const HELP=["সর্বোচ্চ রান কার?","সবচেয়ে বেশি উইকেট কার?","সবচেয়ে বেশি ছক্কা","লাইভ ম্যাচ কোনটা?","আজকের ম্যাচ","পরের ম্যাচ কখন?","সব ফলাফল","চ্যাম্পিয়ন কে?","প্রথম পুরস্কার কত?","(খেলোয়াড়ের নাম) কত রান করেছে?"];
export const SUGGEST=["সর্বোচ্চ রান কার?","সবচেয়ে বেশি উইকেট","লাইভ ম্যাচ","আজকের ম্যাচ","পরের ম্যাচ কখন?","সব ফলাফল","প্রথম পুরস্কার কত?"];
const fallback=()=>({kind:"unknown",text:`দুঃখিত, প্রশ্নটা ঠিক বুঝতে পারিনি। 😊\nআপনি এভাবে জিজ্ঞেস করতে পারেন:\n${HELP.map(h=>"• "+h).join("\n")}`});

/* ---------- 3) answer ---------- */
export function answer(question,ctx){
 const q=normQ(question),a=ctx.agg||{players:{},teams:{},matches:[],nMatches:0},now=ctx.now||Date.now();
 if(!q)return fallback();
 const P=Object.values(a.players),Tm=Object.values(a.teams);
 const pNames=findNames(q,P.map(p=>p.name)),tNames=findNames(q,Tm.map(t=>t.name));
 const none=()=>({kind:"nodata",text:"এখনও কোনো ম্যাচের স্কোর জমা হয়নি (অনুশীলন ম্যাচ ধরা হয় না)। ম্যাচ শুরু হলে আবার জিজ্ঞেস করুন।"});
 // ---- help / greeting
 if(has(q,"সাহায্য","help","কী জিজ্ঞ","কি জিজ্ঞ","কী করতে পার","কি করতে পার","কী জানতে পার")||/^(hi|hello|হ্যালো|হাই|নমস্কার|আসসালামু)/.test(q))
  return{kind:"help",text:`নমস্কার! আমি এই টুর্নামেন্টের স্কোর-তথ্য থেকে উত্তর দিই। এভাবে জিজ্ঞেস করুন:\n${HELP.map(h=>"• "+h).join("\n")}`};
 // ---- live now
 if(has(q,"লাইভ","live","এখন চলছে","এখন কী চলছে","এখন কি চলছে","চলছে")&&!has(q,"রান","উইকেট","ছক্কা")){
  const L=a.matches.filter(m=>m.live);
  if(!L.length)return{kind:"live",text:"এই মুহূর্তে কোনো ম্যাচ চলছে না।"+(ctx.nextLine?`\n\n${ctx.nextLine}`:"")};
  return{kind:"live",links:L.map(m=>m.id),text:"🔴 এখন চলছে:\n"+L.map(m=>`• ${m.t1} বনাম ${m.t2}${m.stage?" ("+m.stage+")":""}\n  ${m.scores.map(s=>`${s.team} ${N(s.score)}/${N(s.wkts)} (${N(s.overs)} ওভার)`).join(" | ")}${m.target?`\n  টার্গেট ${N(m.target)}`:""}`).join("\n")+"\n\nবিস্তারিত দেখতে লাইভ পেজ খুলুন।"}}
 // ---- champion
 if(has(q,"চ্যাম্পিয়ন","champion","বিজয়ী দল","কাপ জিত","ফাইনাল কে জিত"))
  return ctx.champion?{kind:"champion",text:`🏆 চ্যাম্পিয়ন: ${ctx.champion}`}:{kind:"champion",text:"এখনও চ্যাম্পিয়ন ঠিক হয়নি — ফাইনাল শেষ হলে জানা যাবে।"};
 // ---- prize
 if(has(q,"পুরস্কার","প্রাইজ","prize","টাকা পাবে")){
  const M=ctx.prizes?.main||[];if(!M.length)return{kind:"prize",text:"পুরস্কারের তালিকা দেখতে Awards পেজ খুলুন।"};
  const want=has(q,"প্রথম","first","১ম","1st","চ্যাম্পিয়ন")?[M[0]]:has(q,"দ্বিতীয়","second","রানার","২য়","2nd")?[M[1]]:M;
  return{kind:"prize",text:want.filter(Boolean).map(p=>`🥇 ${p.label}: ${money(p.amount)} (${p.words})\n   ${p.memorial}\n   ট্রফি: ${p.trophy}`).join("\n\n")+(ctx.prizes.specialCount?`\n\nএছাড়া ${N(ctx.prizes.specialCount)}টি বিশেষ পুরস্কার আছে — Awards পেজে পুরো তালিকা।`:"")}}
 // ---- schedule
 const S=ctx.schedule||null,hasSched=S&&S.length;
 if(has(q,"কখন","সময়সূচি","schedule","fixture","ফিকশ্চার","পরের ম্যাচ","next match","আজকের ম্যাচ","today","আজ কোন","কাল কোন","কালকের ম্যাচ","কয়টায়","কটায়")){
  if(!hasSched)return{kind:"schedule",text:"ম্যাচের সময়সূচি এখনও দেওয়া হয়নি। ঠিক হলেই ব্র্যাকেট পেজে দেখা যাবে।"};
  const line=x=>`• M${N(x.no)} ${x.label}: ${x.a} বনাম ${x.b}\n  ${x.when||"সময় ঠিক হয়নি"}${x.venue?" • "+x.venue:""}${x.postponed?" • ⏸️ স্থগিত":""}${x.done?" • ✅ শেষ":""}`;
  if(has(q,"আজ","today")){const L=S.filter(x=>x.date===ctx.today);return{kind:"schedule",text:L.length?"🗓️ আজকের ম্যাচ:\n"+L.map(line).join("\n"):"আজ কোনো ম্যাচ নির্ধারিত নেই।"+(ctx.nextLine?"\n\n"+ctx.nextLine:"")}}
  if(has(q,"কাল","tomorrow")){const L=S.filter(x=>x.date===ctx.tomorrow);return{kind:"schedule",text:L.length?"🗓️ আগামীকালের ম্যাচ:\n"+L.map(line).join("\n"):"আগামীকাল কোনো ম্যাচ নির্ধারিত নেই।"}}
  if(tNames.length){const t=tNames[0],L=S.filter(x=>x.a===t||x.b===t);return{kind:"schedule",text:L.length?`🗓️ ${t}-এর ম্যাচ:\n`+L.map(line).join("\n"):`${t}-এর ম্যাচের সময় এখনও ঠিক হয়নি।`}}
  if(has(q,"পরের","next")){const x=S.filter(x=>x.ms>=now&&!x.postponed&&!x.done).sort((p,q)=>p.ms-q.ms)[0];return{kind:"schedule",text:x?"⏭️ পরের ম্যাচ:\n"+line(x)+(ctx.countdown?`\n⏳ ${ctx.countdown(x.ms-now)} পরে`:""):"সময় নির্ধারিত আর কোনো ম্যাচ বাকি নেই।"}}
  return{kind:"schedule",text:"📅 সময়সূচি:\n"+S.filter(x=>x.date).slice(0,20).map(line).join("\n")}}
 // ---- results
 if(has(q,"ফলাফল","result","কে জিত","জিতেছে","জিতল","জিতলো","শেষ ম্যাচ","last match")){
  if(!a.nMatches)return none();
  let D=a.matches.filter(m=>m.done);if(tNames.length)D=D.filter(m=>m.t1===tNames[0]||m.t2===tNames[0]);
  if(!D.length)return{kind:"results",text:"এখনও কোনো ম্যাচ শেষ হয়নি।"};
  const all=has(q,"সব","all"),last=has(q,"শেষ ম্যাচ","last match"),L=last?D.slice(0,1):all?D:D.slice(0,5);
  return{kind:"results",text:`✅ ${last?"শেষ ম্যাচ":tNames.length?tNames[0]+"-এর ফলাফল":all?"সব ফলাফল":"সাম্প্রতিক ফলাফল"}:\n`+L.map(m=>`• ${m.t1} বনাম ${m.t2}${m.stage?" ("+m.stage+")":""}\n  ${m.scores.map(s=>`${s.team} ${N(s.score)}/${N(s.wkts)}`).join(" | ")}\n  ${m.result||(m.winner?m.winner+" জিতেছে":"ফলাফল জমা হয়নি")}`).join("\n")+(!all&&!last&&D.length>5?`\n\n(সব দেখতে "সব ফলাফল" লিখুন)`:"")}}
 // ---- superlatives
 const sup=has(q,"সর্বোচ্চ","সবচেয়ে","বেশি","most","highest","top","টপ","best","সেরা","কে বেশি");
 if(sup||!(pNames.length||tNames.length)){
  const bat=P.filter(p=>p.bat.inn>0),bowl=P.filter(p=>p.bowl.balls>0);
  if(has(q,"ছক্কা","six")){if(!a.nMatches)return none();const L=P.filter(p=>p.bat.sixes>0).sort((x,y)=>y.bat.sixes-x.bat.sixes);return{kind:"sixes",text:L.length?"💥 সবচেয়ে বেশি ছক্কা:\n"+top(L,5,p=>`${p.name} — ${N(p.bat.sixes)}টি`)+NOTE(a):"এখনও কোনো ছক্কা হয়নি।"}}
  if(has(q,"চার","four","বাউন্ডারি")){if(!a.nMatches)return none();const L=P.filter(p=>p.bat.fours>0).sort((x,y)=>y.bat.fours-x.bat.fours);return{kind:"fours",text:L.length?"🏏 সবচেয়ে বেশি চার:\n"+top(L,5,p=>`${p.name} — ${N(p.bat.fours)}টি`)+NOTE(a):"এখনও কোনো চার হয়নি।"}}
  if(has(q,"ক্যাচ","catch")){if(!a.nMatches)return none();const L=P.filter(p=>p.field.catches>0).sort((x,y)=>y.field.catches-x.field.catches);return{kind:"catches",text:L.length?"🧤 সবচেয়ে বেশি ক্যাচ:\n"+top(L,5,p=>`${p.name} — ${N(p.field.catches)}টি`)+NOTE(a):"এখনও কোনো ক্যাচ নেই।"}}
  if(has(q,"ব্যক্তিগত সর্বোচ্চ","highest score","সর্বোচ্চ স্কোর","সর্বোচ্চ ইনিংস","বেস্ট ইনিংস")){if(!a.nMatches)return none();const L=bat.filter(p=>p.bat.hs).sort((x,y)=>y.bat.hs.runs-x.bat.hs.runs);return{kind:"hs",text:L.length?"🔥 ব্যক্তিগত সর্বোচ্চ ইনিংস:\n"+top(L,3,p=>`${p.name} — ${N(p.bat.hs.runs)}${p.bat.hs.out?"":"*"} (${N(p.bat.hs.balls)} বলে)${p.bat.hs.vs?" — "+p.bat.hs.vs+"-এর বিপক্ষে":""}`)+NOTE(a):"তথ্য নেই।"}}
  if(has(q,"সেরা বোলিং","best bowling","সেরা বোলার","বেস্ট বোলিং")){if(!a.nMatches)return none();const L=bowl.filter(p=>p.bowl.best&&p.bowl.best.w>0).sort((x,y)=>y.bowl.best.w-x.bowl.best.w||x.bowl.best.r-y.bowl.best.r);return{kind:"bestbowl",text:L.length?"🎯 সেরা বোলিং (এক ইনিংসে):\n"+top(L,3,p=>`${p.name} — ${N(p.bowl.best.w)}/${N(p.bowl.best.r)}${p.bowl.best.vs?" — "+p.bowl.best.vs+"-এর বিপক্ষে":""}`)+NOTE(a):"এখনও কোনো উইকেট নেই।"}}
  if(has(q,"উইকেট","wicket","বোলার","bowl")){if(!a.nMatches)return none();const L=bowl.filter(p=>p.bowl.wkts>0).sort((x,y)=>y.bowl.wkts-x.bowl.wkts||x.bowl.runs-y.bowl.runs);return{kind:"wickets",text:L.length?"🎯 সবচেয়ে বেশি উইকেট:\n"+top(L,5,p=>`${p.name} — ${N(p.bowl.wkts)}টি (${N(p.bowl.runs)} রানে, ইকোনমি ${N(eco(p.bowl.runs,p.bowl.balls).toFixed(2))})`)+NOTE(a):"এখনও কোনো উইকেট পড়েনি।"}}
  if(has(q,"রান","run","ব্যাট","bat","স্কোরার","স্কোরার")&&(sup||has(q,"কে","কার","who"))){if(!a.nMatches)return none();const L=bat.sort((x,y)=>y.bat.runs-x.bat.runs||x.bat.balls-y.bat.balls);return{kind:"runs",text:L.length?"🏏 সর্বোচ্চ রান:\n"+top(L,5,p=>`${p.name} — ${N(p.bat.runs)} রান (${N(p.bat.balls)} বলে, স্ট্রাইক রেট ${N(sr(p.bat.runs,p.bat.balls))})`)+NOTE(a):"এখনও কোনো রান হয়নি।"}}}
 // ---- a player
 if(pNames.length){
  if(!a.nMatches)return none();
  const p=a.players[pNames[0]],b=p.bat,w=p.bowl,f=p.field,lines=[`👤 ${p.name}${p.team?" ("+p.team+")":""}`];
  if(b.inn)lines.push(`🏏 ব্যাটিং: ${N(b.inn)} ইনিংসে ${N(b.runs)} রান (${N(b.balls)} বলে), স্ট্রাইক রেট ${N(sr(b.runs,b.balls))}\n   চার ${N(b.fours)}টি, ছক্কা ${N(b.sixes)}টি${b.hs?`, সর্বোচ্চ ${N(b.hs.runs)}${b.hs.out?"":"*"}`:""}${b.fifties?`, ফিফটি ${N(b.fifties)}টি`:""}${b.hundreds?`, সেঞ্চুরি ${N(b.hundreds)}টি`:""}`);
  if(w.balls)lines.push(`🎯 বোলিং: ${N(w.wkts)}টি উইকেট ${N(w.runs)} রানে (${N(ovs(w.balls))} ওভার, ইকোনমি ${N(eco(w.runs,w.balls).toFixed(2))})${w.best&&w.best.w?`, সেরা ${N(w.best.w)}/${N(w.best.r)}`:""}`);
  if(f.catches||f.stumpings||f.runOuts)lines.push(`🧤 ফিল্ডিং: ক্যাচ ${N(f.catches)}, স্টাম্পিং ${N(f.stumpings)}, রান আউট ${N(f.runOuts)}`);
  if(lines.length===1)lines.push("এখনও এই খেলোয়াড়ের কোনো ব্যাটিং বা বোলিং রেকর্ড নেই।");
  if(pNames.length>1)lines.push(`\n(আরও মিল পাওয়া গেছে: ${pNames.slice(1,4).join(", ")} — পুরো নাম লিখে জিজ্ঞেস করুন)`);
  return{kind:"player",text:lines.join("\n")+NOTE(a)}}
 // ---- a team
 if(tNames.length){
  const t=a.teams[tNames[0]],M=a.matches.filter(m=>m.t1===t.name||m.t2===t.name),pl=P.filter(p=>p.team===t.name&&p.bat.runs>0).sort((x,y)=>y.bat.runs-x.bat.runs)[0];
  return{kind:"team",text:`🛡️ ${t.name}\nখেলেছে ${N(t.played)}, জিতেছে ${N(t.won)}, হেরেছে ${N(t.lost)}`+(M.length?"\n"+M.slice(0,3).map(m=>`• ${m.t1} বনাম ${m.t2}: ${m.done?(m.result||(m.winner?m.winner+" জিতেছে":"শেষ")):"চলছে"}`).join("\n"):"")+(pl?`\nদলের সর্বোচ্চ রান: ${pl.name} (${N(pl.bat.runs)})`:"")+NOTE(a)}}
 return fallback()}
