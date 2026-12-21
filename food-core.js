/* Food coupon logic — no DOM. Every Firebase call is passed in, so each rule can be tested.
   TOKEN = 20 random decimal digits (about 66 bits). It is short on purpose: a CODE128 barcode of digits (code set C)
   is only ~150 modules wide, so a phone camera or a scanner gun can actually read it. The same token is in the QR code. */
export const TOKEN_RE=/^\d{20}$/;
export const PREFIX="VCAJFOOD:";
/* uniform random digits: bytes >= 250 are thrown away so every digit is equally likely */
export function newToken(fill=b=>crypto.getRandomValues(b)){
 let out="";
 while(out.length<20){const b=fill(new Uint8Array(32));for(const x of b){if(x<250){out+=String(x%10);if(out.length===20)break}}}
 return out}
export const fmtToken=t=>String(t).replace(/(\d{5})(?=\d)/g,"$1 ");
/* accepts what a QR gives ("VCAJFOOD:123…"), what a scanner gun types, or what a person types with spaces / dashes */
export function extractToken(raw){
 let s=String(raw??"").trim();
 if(s.toUpperCase().startsWith(PREFIX))s=s.slice(PREFIX.length);
 s=s.replace(/\D/g,"");
 return TOKEN_RE.test(s)?s:""}
export const couponId=t=>"food-"+t;
export const cleanEvent=(v,def="VCAJ-2026-FOOD")=>(String(v||"").trim()||def).replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,40);
export async function sha256hex(s){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}

/* ---- people ---- */
export function addPerson(out,type,id,data,extra={}){
 const name=String(data?.name||data?.teamName||data?.contact||"").trim();
 if(!name)return;
 out.push({sourceType:type,sourceId:String(id),sourceKey:`${type}:${id}`,name,phone:String(data?.phone||data?.whatsapp||""),role:String(data?.role||extra.role||""),teamName:String(data?.teamName||""),...extra})}
export function dupGroups(people){
 const g=new Map();
 people.forEach(p=>{const k=(p.name+"|"+p.phone.replace(/\D/g,"")).toLowerCase();if(!g.has(k))g.set(k,[]);g.get(k).push(p)});
 return[...g.values()].filter(x=>x.length>1)}
/* "bulk": one person per line:  নাম, ফোন   (a tab or a comma between; phone is optional) */
export function parseBulk(text,max=1000){
 const rows=[],skipped=[],seen=new Set();
 for(const line0 of String(text||"").split(/\r?\n/)){
  const line=line0.trim();if(!line)continue;
  const parts=line.split(/\t|,|;|،/).map(x=>x.trim());
  const name=parts[0]||"",phone=(parts[1]||"").replace(/[^\d+]/g,"");
  if(!name||/^\d+$/.test(name)){skipped.push({line,why:"নাম নেই"});continue}
  const k=(name+"|"+phone).toLowerCase();
  if(seen.has(k)){skipped.push({line,why:"একই নাম-ফোন আগেই আছে"});continue}
  seen.add(k);
  if(rows.length>=max){skipped.push({line,why:`সর্বোচ্চ ${max}জন`});continue}
  rows.push({name,phone})}
 return{rows,skipped}}

/* ---- issuing: at most ONE coupon per person per event, even if two Admin phones press Generate together ----
   Each coupon is written together with a small "key" document (id = hash of event+person). Rules forbid ever updating a key,
   so a second attempt for the same person makes the whole batch fail instead of creating a duplicate. */
export async function issue(people,ev,io){
 const created=[],skipped=[],failed=[];
 const todo=[];
 for(const p of people){
  const kid=await io.hash(`${ev}|${p.sourceKey}`);
  if(io.existingKeys.has(kid)){skipped.push(p);continue}
  todo.push({p,kid})}
 const make=(it)=>{const t=io.newToken();return{t,id:couponId(t),it,
  doc:{eventId:ev,token:t,couponCode:fmtToken(t),holderName:it.p.name,phone:it.p.phone||"",role:it.p.role||"",teamName:it.p.teamName||"",sourceType:it.p.sourceType,sourceId:it.p.sourceId,sourceKey:it.p.sourceKey,status:"unused",mealCount:1,createdAt:io.ts(),createdBy:io.uid||""},
  key:{eventId:ev,sourceKey:it.p.sourceKey,couponId:couponId(t),createdAt:io.ts()}}};
 for(let i=0;i<todo.length;i+=200){
  const chunk=todo.slice(i,i+200).map(make);
  try{const b=io.newBatch();chunk.forEach(c=>{b.set(io.keyRef(c.it.kid),c.key);b.set(io.couponRef(c.id),c.doc)});await b.commit();chunk.forEach(c=>{created.push({id:c.id,token:c.t,person:c.it.p});io.existingKeys.add(c.it.kid)})}
  catch(e){
   // somebody else created one of these people a moment ago — retry one by one so everyone else still gets a coupon
   for(const it of todo.slice(i,i+200)){const c=make(it);
    try{const b=io.newBatch();b.set(io.keyRef(it.kid),c.key);b.set(io.couponRef(c.id),c.doc);await b.commit();created.push({id:c.id,token:c.t,person:it.p});io.existingKeys.add(it.kid)}
    catch(e2){skipped.push(it.p)}}}}
 return{created,skipped,failed}}

/* ---- scanning: only an 'unused' coupon can become 'redeemed', exactly once ---- */
export async function redeem(raw,d){
 const token=extractToken(raw);
 if(!token)return{status:"badformat"};
 const ref=d.couponRef(couponId(token));
 return d.runTx(async tx=>{
  const s=await tx.get(ref);
  if(!s.exists())return{status:"invalid",token};
  const c=s.data();
  if(c.status==="void")return{status:"void",c};
  if(c.status!=="unused")return{status:"used",c};
  tx.update(ref,{status:"redeemed",redeemedAt:d.ts(),redeemedBy:d.uid,redeemedByName:d.name||""});
  tx.set(d.newLogRef(),{couponId:couponId(token),eventId:c.eventId,holderName:c.holderName,action:"redeemed",staffUid:d.uid,staffName:d.name||"",createdAt:d.ts()});
  return{status:"success",c}})}
/* Admin only: cancel a coupon, or put a wrongly-scanned one back to 'unused'. Both leave a log line. */
export async function setStatus(id,status,d){
 const ref=d.couponRef(id);
 return d.runTx(async tx=>{
  const s=await tx.get(ref);if(!s.exists())return{status:"invalid"};
  const c=s.data();
  if(status==="void"&&c.status==="redeemed")return{status:"blocked",c};     // a coupon already eaten cannot be cancelled
  if(c.status===status)return{status:"same",c};
  const up={status};
  if(status==="unused")Object.assign(up,{redeemedAt:null,redeemedBy:"",redeemedByName:""});
  tx.update(ref,up);
  tx.set(d.newLogRef(),{couponId:id,eventId:c.eventId,holderName:c.holderName,action:status==="void"?"voided":"reset",staffUid:d.uid,staffName:d.name||"",createdAt:d.ts()});
  return{status:"ok",c}})}
export const STATUS_BN={unused:"অব্যবহৃত",redeemed:"খাবার নেওয়া হয়েছে",void:"বাতিল"};
export function tally(list){
 const t={total:list.length,unused:0,redeemed:0,void:0};
 list.forEach(c=>{if(t[c.status]!==undefined)t[c.status]++});return t}
