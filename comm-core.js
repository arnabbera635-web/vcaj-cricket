/* Ball-by-ball commentary maths — pure functions (no DOM, no Firebase).
   Uses ONLY fields the scorer really writes on every delivery:
   eventId, type(run|wide|noBall|bye|legBye|wicket), batterRuns, bowlerRuns, legal, strikerId, batterName, bowlerId, bowlerName,
   dismissalType, dismissedBatter, fielderName, bowlerWicket, inningsNo, superOver, over("completed.balls BEFORE this delivery"), text, createdAt.
   Runs per delivery: run = batterRuns | wide/noBall = 1 + batterRuns | bye/legBye = the number inside text ("Bye 2") | wicket = 0. */
export const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const toBn=s=>String(s).replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[d]);
const num=v=>Number(v)||0;
const TYPES=["run","wide","noBall","bye","legBye","wicket"];
export const isBall=e=>!!e&&typeof e.type==="string"&&TYPES.includes(e.type)&&(e.eventId!==undefined||e.createdAt!==undefined);
export function runsOf(e){
 switch(e.type){
  case"run":return num(e.batterRuns);
  case"wide":case"noBall":return 1+num(e.batterRuns);
  case"bye":case"legBye":{const m=/(\d+)\s*$/.exec(String(e.text||""));return m?+m[1]:0}
  default:return 0}}
export const isLegal=e=>e.legal!==false&&e.type!=="wide"&&e.type!=="noBall";
export function parseOver(e){const m=/^(\d+)\.(\d+)$/.exec(String(e.over??""));return m?{o:+m[1],k:+m[2]}:null}
export const overNo=e=>{const p=parseOver(e);return p?p.o+1:0};
export const ballLabel=e=>{const p=parseOver(e);return p?`${p.o}.${p.k+1}`:""};
export const kindOf=e=>{
 if(e.type==="wicket")return"wicket";if(e.type==="wide")return"wide";if(e.type==="noBall")return"noball";if(e.type==="bye")return"bye";if(e.type==="legBye")return"legbye";
 const r=num(e.batterRuns);return r>=6?"six":r===4?"four":r===0?"dot":"run"};
export function chip(e){
 const k=kindOf(e),r=runsOf(e);
 if(k==="wicket")return{t:"W",k};if(k==="wide")return{t:r>1?`wd${r-1}`:"wd",k};if(k==="noball")return{t:num(e.batterRuns)?`nb${num(e.batterRuns)}`:"nb",k};
 if(k==="bye")return{t:`b${r}`,k};if(k==="legbye")return{t:`lb${r}`,k};return{t:String(r),k}}
const hash=s=>{let h=5381;for(const c of String(s))h=((h<<5)+h+c.charCodeAt(0))|0;return Math.abs(h)};
const pick=(arr,e)=>arr[hash(e.eventId||e.createdAt||e.text||"")%arr.length];

/* ---------- the sentence for one delivery ---------- */
export function line(e,lang="bn"){
 const b=e.bowlerName||"বোলার",s=e.batterName||"ব্যাটার",out=e.dismissedBatter||e.batterName||"ব্যাটার",f=e.fielderName||"",r=runsOf(e),N=lang==="bn"?toBn:String;
 const k=kindOf(e);
 if(lang==="en"){
  if(k==="wicket"){const t=e.dismissalType;
   if(t==="bowled")return`OUT! ${b} to ${out}, bowled`;
   if(t==="caught")return f&&f===b?`OUT! ${b} to ${out}, caught and bowled`:`OUT! ${b} to ${out}, caught${f?" by "+f:""}`;
   if(t==="lbw")return`OUT! ${b} to ${out}, lbw`;if(t==="runOut")return`OUT! ${out} is run out${f?" ("+f+")":""}`;if(t==="stumped")return`OUT! ${b} to ${out}, stumped${f?" by "+f:""}`;
   return`OUT! ${out}, ${t||"dismissed"}`}
  if(k==="six")return`SIX! ${b} to ${s}`;if(k==="four")return`FOUR! ${b} to ${s}`;if(k==="wide")return`Wide, ${b}`;if(k==="noball")return`No ball, ${b} — free hit next`;
  if(k==="bye")return`${b} to ${s}, ${r} bye${r>1?"s":""}`;if(k==="legbye")return`${b} to ${s}, ${r} leg bye${r>1?"s":""}`;
  return`${b} to ${s}, ${r?r+" run"+(r>1?"s":""):"no run"}`}
 if(k==="wicket"){const t=e.dismissalType;
  if(t==="bowled")return pick([`বোল্ড! ${b}-এর বল ${out}-এর স্টাম্প উড়িয়ে দিল`,`${out} বোল্ড আউট! বোলার ${b}`],e);
  if(t==="caught")return f&&f===b?pick([`ক্যাচ অ্যান্ড বোল্ড! ${b} নিজেই ক্যাচ ধরে ${out}-কে ফেরালেন`,`${out} আউট! ${b} নিজের বলেই ক্যাচ নিলেন`],e):pick([`আউট! ${out} ক্যাচ দিলেন, ${f||"ফিল্ডার"} ক্যাচ ধরলেন — বোলার ${b}`,`ক্যাচ আউট! ${f||"ফিল্ডার"}-এর হাতে ধরা পড়লেন ${out} (বোলার ${b})`],e);
  if(t==="lbw")return`এলবিডব্লিউ! ${b}-এর বলে ${out} আউট`;
  if(t==="runOut")return`রান আউট! ${out} ফিরলেন${f?" — ফিল্ডার "+f:""}`;
  if(t==="stumped")return`স্টাম্পড! ${out} আউট${f?" — "+f+" স্টাম্প করলেন":""}, বোলার ${b}`;
  if(t==="hitWicket")return`হিট উইকেট! ${out} নিজের স্টাম্পে লাগিয়ে আউট`;
  if(t==="obstructing")return`${out} আউট — অবস্ট্রাক্টিং দ্য ফিল্ড`;if(t==="hitTwice")return`${out} আউট — হিট টুয়াইস`;
  if(t==="timedOut")return`${out} টাইমড আউট`;if(t==="retiredOut")return`${out} রিটায়ার্ড আউট`;
  return`${out} আউট (${t||"—"})`}
 if(k==="six")return pick([`ছক্কা! ${b}-এর বল ${s} গ্যালারিতে পাঠিয়ে দিলেন`,`ছয়! ${s}-এর দুর্দান্ত শটে বল সীমানার বাইরে`,`${b} থেকে ${s}, ছক্কা!`],e);
 if(k==="four")return pick([`চার! ${b} থেকে ${s}, বল বাউন্ডারির দড়ি ছুঁল`,`${s}-এর শটে চার রান`,`বাউন্ডারি — চার! ${s} ৪ রান আদায় করলেন`],e);
 if(k==="wide")return`ওয়াইড! ${b}-এর বল ব্যাটারের নাগালের বাইরে — ১ অতিরিক্ত রান`;
 if(k==="noball")return`নো বল! ${b}${num(e.batterRuns)?` — ব্যাটে ${N(num(e.batterRuns))} রান`:""} — পরের বলটা ফ্রি হিট`;
 if(k==="bye")return`${b} থেকে ${s}, ${N(r)} বাই — ব্যাটে লাগেনি, রান বাই হিসেবে`;
 if(k==="legbye")return`${b} থেকে ${s}, ${N(r)} লেগ বাই`;
 if(r===0)return pick([`${b} থেকে ${s}, কোনো রান নেই — ডট বল`,`${s} বলটা খেলে দিলেন, রান হলো না`,`ডট বল! ${b}-এর বলে ${s} রান নিতে পারলেন না`],e);
 if(r===1)return pick([`${b} থেকে ${s}, ১ রান`,`${s} একটা সিঙ্গেল নিলেন`,`১ রান — ${s} বল খেলে দৌড়ে নিলেন`],e);
 if(r===2)return pick([`${b} থেকে ${s}, ২ রান`,`${s} দুই রান দৌড়ে নিলেন`],e);
 if(r===3)return`${b} থেকে ${s}, ৩ রান — দারুণ দৌড়!`;
 return`${b} থেকে ${s}, ${N(r)} রান`}

/* ---------- gather every delivery of the match, in order, without duplicates ---------- */
export function collect(m){
 const seen=new Set(),all=[];let idx=0;
 const add=x=>{if(!x||typeof x!=="object")return;const id=x.eventId||`${x.createdAt}|${x.over}|${x.text}`;if(seen.has(id))return;seen.add(id);all.push({...x,_i:idx++})};
 (m?.inningsHistory||[]).forEach(h=>(h.commentary||[]).forEach(add));(m?.commentary||[]).forEach(add);
 all.sort((a,b)=>String(a.createdAt||"").localeCompare(String(b.createdAt||""))||a._i-b._i);
 return all}
export const inningsKey=e=>`${e.superOver?"S":"M"}${e.inningsNo||1}`;

/* ---------- overs, running score, last six, partnership, projection ---------- */
export function innings(m){
 const L=collect(m).filter(isBall),map=new Map();
 for(const e of L){const k=inningsKey(e);if(!map.has(k))map.set(k,{key:k,no:e.inningsNo||1,superOver:!!e.superOver,events:[]});map.get(k).events.push(e)}
 const out=[...map.values()].sort((a,b)=>(a.superOver-b.superOver)||a.no-b.no);
 for(const I of out){
  let score=0,wk=0,legal=0;const overs=new Map();
  for(const e of I.events){
   const r=runsOf(e),w=e.type==="wicket";score+=r;if(w)wk++;if(isLegal(e))legal++;
   const n=overNo(e)||Math.floor((legal-(isLegal(e)?1:0))/6)+1;
   if(!overs.has(n))overs.set(n,{no:n,balls:[],runs:0,wickets:0,bowlers:{}});
   const O=overs.get(n);O.balls.push({e,chip:chip(e),runs:r,label:ballLabel(e),score,wk});O.runs+=r;if(w)O.wickets++;O.bowlers[e.bowlerName||"?"]=(O.bowlers[e.bowlerName||"?"]||0)+1;
   O.after={score,wk};O.legal=(O.legal||0)+(isLegal(e)?1:0)}
  I.overs=[...overs.values()].sort((a,b)=>a.no-b.no).map(O=>({...O,bowler:Object.entries(O.bowlers).sort((a,b)=>b[1]-a[1])[0]?.[0]||"",complete:O.legal>=6}));
  I.score=score;I.wickets=wk;I.legalBalls=legal;
  const lastW=[...I.events].map((e,i)=>e.type==="wicket"?i:-1).filter(i=>i>=0).pop();
  const since=I.events.slice(lastW===undefined?0:lastW+1);
  I.partnership={runs:since.reduce((a,e)=>a+runsOf(e),0),balls:since.filter(isLegal).length};
  I.last6=I.events.slice(-6).map(chip);
  I.fow=I.events.reduce((acc,e,i,arr)=>{if(e.type==="wicket"){const sc=arr.slice(0,i+1).reduce((a,x)=>a+runsOf(x),0);acc.push({score:sc,n:acc.length+1,who:e.dismissedBatter||e.batterName,over:ballLabel(e)})}return acc},[]);
  const fours=I.events.filter(e=>kindOf(e)==="four").length,sixes=I.events.filter(e=>kindOf(e)==="six").length,dots=I.events.filter(e=>isLegal(e)&&e.type==="run"&&num(e.batterRuns)===0).length;
  I.stats={fours,sixes,dots,dotPct:I.legalBalls?Math.round(dots*100/I.legalBalls):0,wides:I.events.filter(e=>e.type==="wide").length,noBalls:I.events.filter(e=>e.type==="noBall").length,byes:I.events.filter(e=>e.type==="bye").reduce((a,e)=>a+runsOf(e),0),legByes:I.events.filter(e=>e.type==="legBye").reduce((a,e)=>a+runsOf(e),0),boundaryRuns:fours*4+sixes*6}}
 return out}
/* "at the current run rate" projection — only for a first innings with a known over limit */
export function projected(I,maxOvers){
 if(!I||I.superOver||!I.legalBalls||!(maxOvers>0)||I.legalBalls>=maxOvers*6)return null;
 return Math.round(I.score/I.legalBalls*6*maxOvers)}
export const crr=I=>I&&I.legalBalls?Math.round(I.score*6/I.legalBalls*100)/100:0;

/* ---------- the timeline the public sees: sentences + over summaries + admin edits/notes ---------- */
export function timeline(m,extras={},filter="all"){
 const edits=extras.edits||{},notes=extras.notes||[],items=[];
 for(const I of innings(m)){
  for(const O of I.overs){
   for(const b of O.balls){
    const e=b.e,ed=edits[e.eventId]||{};
    if(ed.hidden)continue;
    items.push({type:"ball",at:e.createdAt||"",i:e._i,inn:I.key,e,chip:b.chip,label:b.label,kind:b.chip.k,edit:ed,pinned:!!ed.pinned})}
   if(O.complete)items.push({type:"over",at:(O.balls.at(-1).e.createdAt||"")+"~",i:O.balls.at(-1).e._i+.5,inn:I.key,over:O,inning:I})}}
 for(const n of notes)items.push({type:"note",at:n.at||"",i:1e9,note:n,inn:n.inn||""});
 const hi=x=>x.type!=="ball"||["wicket","four","six"].includes(x.kind);
 const f={all:()=>true,hi:hi,six:x=>x.type==="ball"&&x.kind==="six",four:x=>x.type==="ball"&&x.kind==="four",wicket:x=>x.type==="ball"&&x.kind==="wicket"}[filter]||(()=>true);
 const list=items.filter(x=>filter==="all"||(x.type==="over"?false:f(x))||(filter==="hi"&&x.type==="over"));
 return list.sort((a,b)=>String(b.at).localeCompare(String(a.at))||b.i-a.i)}
export const overLine=O=>`${O.balls.map(b=>b.chip.t==="0"?"•":b.chip.t).join(" ")}`;

/* ---------- batter & bowler figures, straight from the deliveries ---------- */
export function figures(I){
 const bat={},bowl={};
 const B=n=>bat[n]||(bat[n]={name:n,runs:0,balls:0,fours:0,sixes:0,out:false,how:""});
 const W=n=>bowl[n]||(bowl[n]={name:n,balls:0,runs:0,wickets:0});
 for(const e of I.events){
  const bt=e.batterName||"",bw=e.bowlerName||"";
  if(e.type==="run"){const b=B(bt),r=num(e.batterRuns);b.runs+=r;b.balls++;if(r===4)b.fours++;if(r>=6)b.sixes++}
  else if(e.type==="noBall"){const b=B(bt),r=num(e.batterRuns);b.runs+=r;b.balls++;if(r===4)b.fours++;if(r>=6)b.sixes++}
  else if(e.type==="bye"||e.type==="legBye"){B(bt).balls++}
  else if(e.type==="wicket"){B(bt).balls++;const o=B(e.dismissedBatter||bt);o.out=true;o.how=e.dismissalType||""}
  if(bw){const w=W(bw);if(isLegal(e))w.balls++;w.runs+=num(e.bowlerRuns);if(e.type==="wicket"&&e.bowlerWicket)w.wickets++}}
 const bats=Object.values(bat).filter(b=>b.name).sort((a,b)=>b.runs-a.runs||a.balls-b.balls);
 const bowls=Object.values(bowl).filter(b=>b.name).sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs||b.balls-a.balls);
 return{bats,bowls}}
export const teamOf=(m,I)=>{const h=(m?.inningsHistory||[]).find(x=>(x.inningsNo||0)===I.no&&!!x.superOver===I.superOver);return h?.battingTeam||(m?.inningsNo===I.no&&!!m?.superOver===I.superOver?m?.battingTeam:"")||""};
const ovs=b=>`${Math.floor(b/6)}.${b%6}`;
/* ---------- an automatic Bangla match report: ONLY numbers and names that were actually scored ---------- */
export function matchReport(m){
 const L=innings(m).filter(i=>!i.superOver),paras=[];
 if(!L.length)return{title:"",paragraphs:[],facts:{}};
 const N=toBn,facts={innings:[]};
 L.forEach((I,idx)=>{
  const F=figures(I),team=teamOf(m,I)||`ইনিংস ${N(I.no)}`,tb=F.bats[0],bw=F.bowls[0];
  let p=`${team} ${idx===0?"প্রথমে ব্যাট করে":"জবাবে ব্যাট করে"} ${N(ovs(I.legalBalls))} ওভারে ${N(I.score)}/${N(I.wickets)} রান করে।`;
  if(tb&&tb.runs>0)p+=` সর্বোচ্চ ${N(tb.runs)}${tb.out?"":"*"} রান ${tb.name}-এর (${N(tb.balls)} বলে${tb.fours?`, ${N(tb.fours)}টি চার`:""}${tb.sixes?`${tb.fours?" ও":","} ${N(tb.sixes)}টি ছক্কা`:""})।`;
  const second=F.bats.filter(b=>b.name!==tb?.name&&b.runs>=10)[0];
  if(second)p+=` ${second.name} করেন ${N(second.runs)}${second.out?"":"*"} (${N(second.balls)} বলে)।`;
  if(bw&&bw.wickets>0)p+=` বিপক্ষের সফল বোলার ${bw.name} — ${N(bw.wickets)}টি উইকেট ${N(bw.runs)} রানে (${N(ovs(bw.balls))} ওভার)।`;
  paras.push(p);
  const best=[...I.overs].sort((a,b)=>b.runs-a.runs)[0];
  facts.innings.push({team,score:I.score,wickets:I.wickets,top:tb&&{name:tb.name,runs:tb.runs,balls:tb.balls},bowler:bw&&{name:bw.name,wickets:bw.wickets,runs:bw.runs},bestOver:best&&{no:best.no,runs:best.runs},fours:I.stats.fours,sixes:I.stats.sixes,dotPct:I.stats.dotPct});
  if(best&&best.runs>=8)paras.push(`${team}-এর ইনিংসে সবচেয়ে বেশি রান উঠেছে ${N(best.no)} নম্বর ওভারে (${N(best.runs)} রান)। মোট ${N(I.stats.fours)}টি চার ও ${N(I.stats.sixes)}টি ছক্কা, আর ${N(I.stats.dotPct)}% বল ডট ছিল।`);
  else paras.push(`${team}-এর ইনিংসে মোট ${N(I.stats.fours)}টি চার ও ${N(I.stats.sixes)}টি ছক্কা হয়েছে, ${N(I.stats.dotPct)}% বল ডট ছিল।`)});
 if(m.status==="COMPLETED"&&m.resultText)paras.push(`ফলাফল: ${m.resultText}`);
 else if(m.status==="LIVE"&&num(m.target)>0)paras.push(`ম্যাচ চলছে — জিততে টার্গেট ${N(m.target)} রান।`);
 else if(m.status==="LIVE")paras.push("ম্যাচ চলছে — এটি এখন পর্যন্ত রিপোর্ট।");
 return{title:`${m.team1Name||""} বনাম ${m.team2Name||""}`,paragraphs:paras,facts}}
