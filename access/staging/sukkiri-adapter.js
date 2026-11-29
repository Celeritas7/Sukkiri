/* N5C versioned adapter. The preview has no legacy shared writer or force-send path. */
(function(root){
 'use strict';
 const C=typeof module==='object'&&module.exports?require('./sukkiri-writer.js'):root.SkN5C;
 const blocked=()=>{throw Error('Legacy Sukkiri shared writes disabled. Review the saved draft.');};
 function readCalendarRows(rows){
  if(!Array.isArray(rows))throw Error('Calendar shared read unavailable.');
  const out={};
  for(const r of rows){
   if(r?.owner_app!=='cal'||!['away','done','overrides','block','show','wm','garbage'].includes(r.path))continue;
   if(Object.hasOwn(out,r.path)||!Number.isSafeInteger(r.seq)||r.seq<0||r.items!=null&&r.scalar!=null)
    throw Error('Ambiguous Calendar shared read.');
   const v=r.items??r.scalar;
   if(v===null||v===undefined)continue;
   const map=v&&typeof v==='object'&&!Array.isArray(v);
   if(r.path==='away'&&(!Array.isArray(v)||!v.every(x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)))||
    ['show','wm'].includes(r.path)&&typeof v!=='boolean'||
    ['done','block','overrides'].includes(r.path)&&(!map||!Object.values(v).every(x=>r.path==='overrides'?['before','after','due','skip'].includes(x):typeof x==='boolean'))||
    r.path==='garbage'&&(!Array.isArray(v)||!v.every(g=>g&&typeof g.id==='string'&&typeof g.label==='string'&&Array.isArray(g.days)&&g.days.every(n=>Number.isInteger(n)&&n>=0&&n<=6)&&Array.isArray(g.weeks)&&g.weeks.every(n=>Number.isInteger(n)&&n>=1&&n<=5))))
    throw Error('Malformed Calendar shared value.');
   out[r.path]={seq:r.seq,value:C.clone(v)};
  }
  return out;
 }
 function mergeCalendar(old,updates){
  const next=C.clone(old);
  for(const [path,v] of Object.entries(updates)){
   const b=next[path];
   if(b&&b.seq>v.seq)continue;
   if(b&&b.seq===v.seq&&!C.same(b.value,v.value))throw Error('Calendar shared sequence is inconsistent.');
   next[path]=C.clone(v);
  }
  return next;
 }
 function SukkiriHub(sb,opts){
  const {scope,storage,locks,project}=opts,client=C.accountClient(sb,scope);
  const writer=C.createWriter({scope,client,storage,locks,project,newId:opts.newId});
  const key='sk-n5c-calendar-read-v1:'+scope.owner;
  function cache(){
   scope.assert();const raw=storage.getItem(key);
   if(raw===null)return {};
   const v=JSON.parse(raw);
   if(!v||v.owner!==scope.owner||!v.paths||typeof v.paths!=='object'||Array.isArray(v.paths))throw Error('Calendar cache requires review.');
   return readCalendarRows(Object.entries(v.paths).map(([path,x])=>({path,owner_app:'cal',seq:x.seq,scalar:x.value})));
  }
  async function pullCalendar(){
   scope.assert();const {data,error}=await client.remote();scope.assert();
   if(error)throw Error('Calendar shared read unavailable; cached values retained.');
   const updates=readCalendarRows(data);
   if(!locks?.request)throw Error('Calendar cache paused: Web Locks required.');
   return locks.request(key,{signal:scope.signal},async()=>{
    scope.assert();const previous=storage.getItem(key),next=mergeCalendar(cache(),updates);
    if(storage.getItem(key)!==previous)throw Error('Calendar cache changed during review.');
    const encoded=C.canonical({owner:scope.owner,paths:next});if(new TextEncoder().encode(encoded).length>262144)throw Error('Calendar cache requires review.');
    storage.setItem(key,encoded);scope.assert();return Object.fromEntries(Object.entries(next).map(([p,x])=>[p,C.clone(x.value)]));
   });
  }
  return {writer,pullCalendar,calendarCache:()=>Object.fromEntries(Object.entries(cache()).map(([p,x])=>[p,C.clone(x.value)])),
   hub:{put:blocked,remove:blocked},syncCycles:blocked,syncGarbage:blocked};
 }
 const api={SukkiriHub,readCalendarRows,mergeCalendar};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.SkN5CAdapter=api;
})(typeof globalThis!=='undefined'?globalThis:this);
