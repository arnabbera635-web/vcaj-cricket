/* Bowling "pitch map" — pure logic shared by the scorer add-on (pitch-scorer.js) and the public page (pitch.html).
   It records WHERE a ball pitched, tapped by the scorer on a drawing of the pitch. The zones are approximate (a tap on a drawing,
   not a measurement) and the boundaries below are fixed in ONE place so every page reads them the same way. */
export const PITCH_M=20.12;                       // stump-to-stump length in metres
/* length bands, in metres measured from the BATTER's stumps (0) towards the bowler (20.12) */
export const LEN=[
 {k:"yorker",bn:"ইয়র্কার",from:0,to:1.5},
 {k:"full",bn:"ফুল (হাফ-ভলি)",from:1.5,to:3},
 {k:"good",bn:"গুড লেংথ",from:3,to:6},
 {k:"shortgood",bn:"শর্ট-অফ-লেংথ",from:6,to:8},
 {k:"short",bn:"শর্ট / বাউন্সার",from:8,to:PITCH_M}];
export const FULLTOSS={k:"fulltoss",bn:"ফুলটস (বাউন্স নেই)"};
export const LENS=[FULLTOSS,...LEN];
/* line bands by distance from middle stump, as a fraction of the drawn half-width; positive = OFF side of the batter */
export const LINE=[{k:"wideoff",bn:"ওয়াইড অফ"},{k:"outsideoff",bn:"অফের বাইরে"},{k:"offstump",bn:"অফ স্টাম্প লাইন"},{k:"middle",bn:"মিডল স্টাম্প"},{k:"legstump",bn:"লেগ স্টাম্প লাইন"},{k:"outsideleg",bn:"লেগের বাইরে"},{k:"wideleg",bn:"ওয়াইড লেগ"}];
export const lenLabel=k=>(LENS.find(z=>z.k===k)||{}).bn||"—";
export const lineLabel=k=>(LINE.find(z=>z.k===k)||{}).bn||"—";
export const lenOf=y=>{const d=Math.max(0,Math.min(1,y))*PITCH_M;return(LEN.find(z=>d>=z.from&&d<z.to)||LEN[LEN.length-1]).k};
export function lineOf(off){
 if(off===null||off===undefined||isNaN(off))return null;
 const a=Math.abs(off),offSide=off>=0;
 if(a<0.12)return"middle";
 if(a<0.30)return offSide?"offstump":"legstump";
 if(a<0.60)return offSide?"outsideoff":"outsideleg";
 return offSide?"wideoff":"wideleg"}
/* ---- the drawing: viewBox 120 x 190. Batter's stumps at y=22, bowler's stumps at y=174. Above y=22 = full toss area. ---- */
export const PAD={w:120,h:190,cx:60,half:50,yBat:22,yBowl:174};
/* a tap at (px,py) in drawing units -> what to store. hand "R"/"L": a right-hander's OFF side is on the LEFT of this bowler's-eye view */
export function fromPad(px,py,hand){
 const x=Math.max(-1,Math.min(1,(px-PAD.cx)/PAD.half)),off=hand==="L"?x:-x,o=Math.round(off*100)/100;
 if(py<PAD.yBat)return{full:true,y:null,off:o,len:"fulltoss",line:lineOf(o)};
 const y=Math.round(Math.max(0,Math.min(1,(py-PAD.yBat)/(PAD.yBowl-PAD.yBat)))*100)/100;
 return{full:false,y,off:o,len:lenOf(y),line:lineOf(o)}}
/* and back: where to draw a stored ball. Off side is always drawn on the LEFT so right- and left-handers can be compared. */
export function toPad(s){
 const px=PAD.cx-(s.off||0)*PAD.half,py=s.full?PAD.yBat-9:PAD.yBat+(s.y||0)*(PAD.yBowl-PAD.yBat);
 return{px:Math.round(px*10)/10,py:Math.round(py*10)/10}}
export function lenToPad(k){ // "length only" quick buttons: draw at the middle of the band, on middle stump
 if(k==="fulltoss")return{full:true,y:null,off:null,len:"fulltoss",line:null};
 const z=LEN.find(x=>x.k===k);return{full:false,y:Math.round((z.from+z.to)/2/PITCH_M*100)/100,off:null,len:k,line:null}}

/* ---- what a delivery is worth, taken from the button that was pressed ---- */
export function runsFor(kind,value){
 if(kind==="run"||kind==="dot")return Number(value)||0;
 if(kind==="wide"||kind==="noBall")return 1;
 if(kind==="bye"||kind==="legBye")return Number(value)||0;
 return 0}
export const kindOfButton=(runBtn,extra)=>runBtn!==null&&runBtn!==undefined?(Number(runBtn)===0?"dot":"run"):extra;

/* ---- the recorder: one pending question at a time, one tap answers it ---- */
export function makeRecorder({save,del,now=()=>Date.now(),timeoutMs=9000,setT=(f,ms)=>setTimeout(f,ms),clearT=t=>clearTimeout(t),onChange=()=>{},rid=()=>"PS"+Date.now().toString(36)+Math.floor(Math.random()*999)}){
 let pending=null,lastPos=null,lastSaved=null,timer=null;
 const clear=()=>{if(timer){clearT(timer);timer=null}};
 const arm=()=>{clear();timer=setT(()=>{pending=null;timer=null;onChange()},timeoutMs)};
 async function commit(pos){
  if(!pending)return null;
  const p=pending;pending=null;clear();
  const doc={matchId:p.matchId,inningsNo:p.inningsNo,superOver:!!p.superOver,bowler:p.bowler,batter:p.batter,hand:p.hand==="L"?"L":"R",kind:p.kind,runs:p.runs,overIdx:p.overIdx,
   full:!!pos.full,y:pos.y,off:pos.off,len:pos.len,line:pos.line,createdAtMs:now()};
  if(p.kind==="wicket"){doc.dismissal=p.dismissal||"";doc.fielder=p.fielder||""}
  const id=rid();
  onChange();
  try{await save(id,doc);lastSaved={id,t:doc.createdAtMs};lastPos={full:doc.full,y:doc.y,off:doc.off,len:doc.len,line:doc.line,bowler:doc.bowler};onChange();return{id,doc}}
  catch(e){onChange(e);return null}}
 return{
  get pending(){return pending},get last(){return lastPos},get saved(){return lastSaved},
  delivery(info){if(!info||!info.matchId||!info.bowler){pending=null;clear();onChange();return false}
   pending={...info};arm();onChange();return true},
  setHand(h){if(pending){pending.hand=h==="L"?"L":"R";onChange()}},
  tap(px,py){return pending?commit(fromPad(px,py,pending.hand)):Promise.resolve(null)},
  quick(k){return pending?commit(lenToPad(k)):Promise.resolve(null)},
  repeat(){if(!pending||!lastPos)return Promise.resolve(null);if(lastPos.bowler!==pending.bowler)return Promise.resolve(null);return commit(lastPos)},
  skip(){pending=null;clear();onChange()},
  async undo(){if(!lastSaved||now()-lastSaved.t>120000)return false;const id=lastSaved.id;lastSaved=null;try{await del(id);return true}catch(e){return false}}}}

/* ---- analysis for the public page ---- */
const isBoundary=s=>s.kind==="run"&&(s.runs===4||s.runs===6);
export function analyze(shots,f={}){
 let S=(shots||[]).filter(s=>s&&s.matchId);
 if(f.bowler)S=S.filter(s=>s.bowler===f.bowler);
 if(f.hand)S=S.filter(s=>s.hand===f.hand);
 if(f.inningsNo)S=S.filter(s=>s.inningsNo===f.inningsNo&&!s.superOver);
 const zero=()=>({balls:0,runs:0,wkts:0,dots:0,bound:0});
 const byLen={},byLine={};LENS.forEach(z=>byLen[z.k]=zero());LINE.forEach(z=>byLine[z.k]=zero());byLine.unknown=zero();
 const add=(o,s)=>{o.balls++;o.runs+=s.runs||0;if(s.kind==="wicket")o.wkts++;if(s.kind==="dot"||(s.kind==="run"&&!s.runs))o.dots++;if(isBoundary(s))o.bound++};
 const pts=[];
 for(const s of S){
  const L=s.len&&byLen[s.len]?s.len:(s.full?"fulltoss":s.y!=null?lenOf(s.y):null);
  const Ln=s.off!=null?lineOf(s.off):null;
  if(L)add(byLen[L],s);add(byLine[Ln||"unknown"],s);
  if(s.off!=null)pts.push({...toPad({off:s.off,y:s.y,full:s.full}),kind:s.kind,runs:s.runs,bowler:s.bowler});}
 const tot=zero();S.forEach(s=>add(tot,s));
 const eco=o=>o.balls?Math.round(o.runs*6/o.balls*100)/100:0;
 return{n:S.length,total:{...tot,eco:eco(tot)},byLen,byLine,points:pts,withLine:pts.length,
  bowlers:[...new Set((shots||[]).map(s=>s.bowler).filter(Boolean))].sort(),eco}}
/* plain statements, only from the counted data */
export function facts(a){
 if(!a.n)return[];
 const out=[],N=a.n;
 const top=(o,labelFn,skip=[])=>Object.entries(o).filter(([k,v])=>v.balls&&!skip.includes(k)).sort((x,y)=>y[1].balls-x[1].balls)[0];
 const l=top(a.byLen,lenLabel);if(l)out.push(`সবচেয়ে বেশি বল পড়েছে ${lenLabel(l[0])}-এ: ${l[1].balls}টি (${Math.round(l[1].balls*100/N)}%)।`);
 const w=Object.entries(a.byLen).filter(([k,v])=>v.wkts).sort((x,y)=>y[1].wkts-x[1].wkts)[0];
 if(w)out.push(`সবচেয়ে বেশি উইকেট এসেছে ${lenLabel(w[0])}-এ: ${w[1].wkts}টি।`);
 const e=Object.entries(a.byLen).filter(([k,v])=>v.balls>=3).sort((x,y)=>a.eco(x[1])-a.eco(y[1]))[0];
 if(e)out.push(`কমপক্ষে ৩ বল পড়া জায়গাগুলোর মধ্যে সবচেয়ে কম রান গেছে ${lenLabel(e[0])}-এ (ওভার প্রতি ${a.eco(e[1])})।`);
 const li=top(a.byLine,lineLabel,["unknown"]);if(li)out.push(`লাইন (যে বলগুলোর লাইন রেকর্ড আছে): সবচেয়ে বেশি ${lineLabel(li[0])}-এ, ${li[1].balls}টি।`);
 const dp=Math.round(a.total.dots*100/N);out.push(`ডট বল ${dp}%, বাউন্ডারি দিয়েছে ${a.total.bound}টি, উইকেট ${a.total.wkts}টি।`);
 return out}
export const COLORS={wicket:"#dc2626",four:"#2563eb",six:"#7c3aed",run:"#16a34a",dot:"#94a3b8",wide:"#d97706",noBall:"#d97706",bye:"#0d9488",legBye:"#0d9488"};
export const colorOf=s=>s.kind==="wicket"?COLORS.wicket:s.kind==="run"?(s.runs>=6?COLORS.six:s.runs===4?COLORS.four:COLORS.run):COLORS[s.kind]||COLORS.run;
