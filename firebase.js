import { initializeApp } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
  updatePassword
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  getDoc as _getDoc,
  getDocs as _getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  where,
  runTransaction,
  onSnapshot as _onSnapshot,
  serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

import { firebaseConfig, ADMIN_EMAILS } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
  updatePassword
};

export {
  collection,doc,setDoc,updateDoc,addDoc,deleteDoc,
  query,orderBy,limit,where,runTransaction,serverTimestamp,writeBatch
};

export function isAdmin(user) {
  return !!user &&
    ADMIN_EMAILS
      .map(email => email.toLowerCase())
      .includes((user.email || "").toLowerCase());
}

/* ---- Hidden matches -------------------------------------------------------------------------
   The Admin can hide a match (Admin > "ম্যাচ দেখানো / লুকানো"). That sets publicHidden:true on the match and
   on the records tied to it. On the public pages below, any document carrying that flag is dropped from what the
   page reads, so the match disappears from every list, record and award at once. Admin pages are not filtered.
   (This is a display filter, not a privacy lock — the data itself stays in the database.) */
const PUBLIC_PAGES=new Set(["","index","matches","live","archive","scoreboard","player","records","stats","h2h","analysis","wagon","public-awards","season-awards"]);
const FILTER=PUBLIC_PAGES.has((location.pathname.split("/").pop()||"").replace(/\.html$/,""));
const hid=d=>{try{return !!d&&d.data().publicHidden===true}catch(e){return false}};
function viewSnap(snap){
  if(!FILTER||!snap)return snap;
  if(typeof snap.exists==="function")return hid(snap)?{exists:()=>false,data:()=>undefined,id:snap.id,ref:snap.ref,metadata:snap.metadata,get:()=>undefined}:snap;
  if(!snap.docs)return snap;
  const docs=snap.docs.filter(d=>!hid(d));
  if(docs.length===snap.docs.length)return snap;
  return{docs,size:docs.length,empty:docs.length===0,forEach:f=>docs.forEach(f),docChanges:o=>snap.docChanges(o).filter(c=>!hid(c.doc)),metadata:snap.metadata,query:snap.query};
}
export const getDoc=(ref)=>_getDoc(ref).then(viewSnap);
export const getDocs=(q)=>_getDocs(q).then(viewSnap);
export function onSnapshot(ref,...args){
  if(!FILTER)return _onSnapshot(ref,...args);
  let done=false;
  const mapped=args.map(a=>{
    if(!done&&typeof a==="function"){done=true;return s=>a(viewSnap(s));}
    if(!done&&a&&typeof a==="object"&&typeof a.next==="function"){done=true;return{...a,next:s=>a.next(viewSnap(s))};}
    return a;
  });
  return _onSnapshot(ref,...mapped);
}
