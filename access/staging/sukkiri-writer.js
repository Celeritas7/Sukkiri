/* N5C preparation only: versioned Sukkiri scheduling, not private-state cloud sync. */
(function(root){
 'use strict';
 const protocol='calendar.shared.v1',doc='calapp_sukkiri',app='sukkiri';
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const hash=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
 const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const bytes=x=>new TextEncoder().encode(x).length;
 const has=(o,k)=>Object.hasOwn(o,k);
 const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>has(v,k));
 const timestamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
 const rejectionCodes=['invalid_value','invalid_put','duplicate_cycle','not_live_item','legacy_reconciliation','invalid_operation'];
 const rejectedResolutions=['rejected-local-only','rejected-corrected'];
 const sameItem=(a,b)=>a.path===b.path&&a.itemId===b.itemId;
 function rejectionHistory(s,d){return s.history.some(h=>rejectedResolutions.includes(h.resolution)&&sameItem(h.draft,d));}
 function canonical(x,max=36){
  function norm(v,d){
   if(d>max)throw Error('Sukkiri value is too deeply nested.');
   if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return v;
   if(Array.isArray(v))return v.map(x=>norm(x,d+1));
   if(obj(v))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,norm(v[k],d+1)]));
   throw Error('Sukkiri value is not plain JSON.');
  }
  return JSON.stringify(norm(x,0));
 }
 const clone=x=>JSON.parse(canonical(x)),same=(a,b)=>canonical(a)===canonical(b);
 function pgBytes(value){
  canonical(value,20);
  function str(s){
   for(let i=0;i<s.length;i++){
    const c=s.charCodeAt(i);if(c===0)throw Error('NUL not supported.');
    if(c>=0xd800&&c<=0xdbff){const n=s.charCodeAt(++i);if(!(n>=0xdc00&&n<=0xdfff))throw Error('Invalid Unicode.');}
    else if(c>=0xdc00&&c<=0xdfff)throw Error('Invalid Unicode.');
   }
   return bytes(JSON.stringify(s));
  }
  function count(v){
   if(v===null)return 4;if(typeof v==='string')return str(v);if(typeof v==='boolean')return v?4:5;
   if(typeof v==='number'){
    const s=JSON.stringify(v);if(!s.includes('e'))return s.length;
    const [m,e]=s.split('e'),neg=m.startsWith('-'),[w,f='']=(neg?m.slice(1):m).split('.'),digits=w+f,p=w.length+Number(e);
    return (neg?1:0)+(p<=0?2-p+digits.length:p>=digits.length?p:digits.length+1);
   }
   if(Array.isArray(v))return 2+Math.max(0,v.length-1)*2+v.reduce((n,x)=>n+count(x),0);
   return 2+Math.max(0,Object.keys(v).length-1)*2+Object.entries(v).reduce((n,[k,x])=>n+str(k)+2+count(x),0);
  }
  return count(value);
 }
 const target=(path,key)=>({doc,app,path,key});
 function validKey(k){return typeof k==='string'&&bytes(k)<=1024&&!/[\x00-\x1f\x7f]/.test(k);}
 function checkTarget(t){
  if(!obj(t)||Object.keys(t).length!==4||t.doc!==doc||t.app!==app||!validKey(t.key)||
   !(t.path==='garbage'||t.path==='cycles'&&t.key.startsWith('sk_')&&t.key.length>3))throw Error('Unreviewed Sukkiri target.');
  return t;
 }
 function checkValue(path,v){
  if(!obj(v)||!validKey(v.id)||!v.id)throw Error('Invalid Sukkiri item identity.');
  if(path==='cycles'){
   if(v.kind!=='home'||!v.id.startsWith('sk_')||typeof v.name!=='string'||!Number.isSafeInteger(v.every)||v.every<1||
    typeof v.anchor!=='string'||!(/^\d{4}-\d{2}-\d{2}$/.test(v.anchor)||v.anchor==='')||
    (has(v,'wk')&&typeof v.wk!=='boolean'))throw Error('Invalid Sukkiri home cycle.');
  }else if(path==='garbage'){
   if(typeof v.label!=='string'||!Array.isArray(v.days)||!v.days.every(n=>Number.isInteger(n)&&n>=0&&n<=6)||
    !Array.isArray(v.weeks)||!v.weeks.every(n=>Number.isInteger(n)&&n>=1&&n<=5))throw Error('Invalid garbage rule.');
  }else throw Error('Unreviewed Sukkiri path.');
  return v;
 }
 function checkChange(t,c,wire=false){
  checkTarget(t);
  if(!obj(c))throw Error('Invalid Sukkiri change.');
  if(c.op==='put'&&Object.keys(c).length===2&&has(c,'value')){
   checkValue(t.path,c.value);
   if(t.path==='cycles'&&t.key!==c.value.id&&t.key!=='sk_'+c.value.id||t.path==='garbage'&&(!t.key||t.key!==c.value.id))
    throw Error('Sukkiri item identity changed.');
  }else if(c.op==='remove'&&Object.keys(c).length===1&&t.key){/* explicit item deletion */}
  else if(c.op==='migrate_garbage'&&Object.keys(c).length===1&&t.path==='garbage'&&t.key===''){/* exact scalar conversion */}
  else throw Error('Unreviewed Sukkiri operation.');
  if(wire&&(pgBytes(c)>32768||pgBytes(t)>4096))throw Error('Sukkiri draft exceeds the JSONB input bound. Original work retained.');
  return c;
 }
 function checkSnapshot(s,owner,t){
  checkTarget(t);
  if(!obj(s)||s.protocol!==protocol||s.owner!==owner||!same(s.target,t))throw Error('Sukkiri snapshot identity was not confirmed.');
  if(s.record===null&&s.revision===null)return s;
  const r=s.record;
  if(!hash(s.revision)||!obj(r)||r.user_id!==owner||r.doc!==doc||r.path!==t.path||r.item_key!==t.key||r.owner_app!==app||
   !Number.isSafeInteger(r.seq)||r.seq<0||!has(r,'value')||!(r.deleted_at===null||typeof r.deleted_at==='string'))
   throw Error('Sukkiri row version was not confirmed.');
  return s;
 }
 function checkInventory(v,owner,path){
  if(!obj(v)||v.protocol!==protocol||v.owner!==owner||v.app!==app||v.path!==path||!Array.isArray(v.records))
   throw Error('Sukkiri inventory was not confirmed.');
  const seen=new Set();
  for(const s of v.records){
   checkSnapshot(s,owner,s.target);
   if(s.target.path!==path||s.record===null||seen.has(s.target.key))throw Error('Ambiguous Sukkiri inventory.');
   seen.add(s.target.key);
  }
  return v;
 }
 const live=s=>s?.record&&s.record.deleted_at===null;
 function migrationValues(s){
  if(!live(s)||s.target.path!=='garbage'||s.target.key!=='')throw Error('Review a live legacy garbage scalar.');
  const v=s.record.value===null?[]:s.record.value;
  if(!Array.isArray(v)||v.length>256||pgBytes(v)>32768)throw Error('Legacy garbage requires reconciliation.');
  const ids=new Set();for(const item of v){checkValue('garbage',item);if(ids.has(item.id))throw Error('Duplicate legacy garbage requires reconciliation.');ids.add(item.id);}
  if(v.length&&!v.some(g=>g.days.length))throw Error('Unscheduled legacy garbage requires reconciliation.');
  return v;
 }
 function checkRejection(r,owner,p,base){
  // Candidate 29: a terminal receipt is a precise envelope, never a
  // SQLSTATE or an inference from the absence of a successful receipt.
  if(!exact(r,['protocol','owner','target','request_id','expected_revision','change','status','replayed','rejection_code','rejected_revision','current'])||
   !rejectionCodes.includes(r.rejection_code)||r.rejected_revision!==p.expectedRevision||
   !exact(r.current,['protocol','owner','target','revision','record']))
   throw Error('Sukkiri rejection evidence was not confirmed.');
  checkSnapshot(r.current,owner,p.target);
  const row=r.current.record;
  if(row!==null&&(!exact(row,['user_id','doc','path','item_key','owner_app','value','seq','updated_by','deleted_at','updated_at'])||
    !(row.updated_by===null||typeof row.updated_by==='string')||!timestamp(row.updated_at)||
    !(row.deleted_at===null||timestamp(row.deleted_at))))
   throw Error('Sukkiri rejection current row was not confirmed.');
  if(!base||!r.replayed&&r.current.revision!==p.expectedRevision||
   r.current.revision===p.expectedRevision&&!same(r.current,base))
   throw Error('Sukkiri rejection original revision was not confirmed.');
  return r;
 }
 function checkResult(r,owner,p,base){
  if(!obj(r)||r.protocol!==protocol||r.owner!==owner||r.request_id!==p.requestId||!same(r.target,p.target)||
   r.expected_revision!==p.expectedRevision||!same(r.change,p.change)||typeof r.replayed!=='boolean')throw Error('Sukkiri save identity was not confirmed.');
  checkSnapshot(r.current,owner,p.target);
  if(r.status==='rejected')return checkRejection(r,owner,p,base);
  if(has(r,'rejection_code')||has(r,'rejected_revision'))throw Error('Sukkiri save outcome was not confirmed.');
  if(r.status==='conflict'){
   if(r.replayed||r.current.revision===p.expectedRevision||has(r,'applied_revision')||has(r,'applied_items'))
    throw Error('Sukkiri conflict was not confirmed.');
  }else if(r.status==='saved'){
   if(!hash(r.applied_revision)||r.applied_revision===p.expectedRevision||!Array.isArray(r.applied_items))throw Error('Sukkiri receipt was not confirmed.');
   const c=p.change;
   if(c.op==='migrate_garbage'){
    const expected=migrationValues(base);
    if(r.applied_items.length!==expected.length)throw Error('Sukkiri conversion receipt item count changed.');
    for(let i=0;i<expected.length;i++){
     const item=r.applied_items[i],t=target('garbage',expected[i].id);checkSnapshot(item,owner,t);
     if(!live(item)||item.record.updated_by!==app||!same(item.record.value,expected[i]))throw Error('Sukkiri conversion receipt item changed.');
    }
   }else if(r.applied_items.length)throw Error('Unexpected Sukkiri applied items.');
   if(!r.replayed){
    const a=r.current.record;
    if(r.applied_revision!==r.current.revision||!a||a.updated_by!==app||
     (c.op==='put'?a.deleted_at!==null||!same(a.value,c.value):a.deleted_at===null||!base.record||!same(a.value,base.record.value)))
     throw Error('Sukkiri mutation was not confirmed.');
   }
  }else throw Error('Sukkiri save outcome was not confirmed.');
  return r;
 }
 // The original adapter sends only scheduling fields. Keep private completion,
 // photo, purchase, log and timer data out of the shared protocol.
 function projection(s,dueKey,palette){
  const out={cycles:[],garbage:[]},seen=new Set();
  for(const [i,c] of (s.cycles||[]).entries()){
   const id='sk_'+c.id;
   if(typeof c.id!=='string'||!c.id||seen.has(id))throw Error('Duplicate or invalid home cycle.');
   seen.add(id);
   out.cycles.push(checkValue('cycles',{id,name:c.name,every:c.days,kind:'home',wk:!!c.wk,
    anchor:dueKey(c),color:c.color||(palette?palette[(i+4)%palette.length]:null)}));
  }
  seen.clear();
  for(const g of s.garbage||[]){
   if(typeof g.id!=='string'||!g.id||seen.has(g.id))throw Error('Duplicate or invalid garbage category.');
   seen.add(g.id);
   const value={id:g.id,label:g.jp?g.jp+' / '+g.label:g.label,days:clone(g.days),weeks:clone(g.weeks||[])};
   for(const k of ['short','icon','color'])if(g[k]!==undefined)value[k]=g[k];
   out.garbage.push(checkValue('garbage',value));
  }
  return out;
 }
 function diff(before,after,project){
  const a=project(before),b=project(after),out=[],configured=b.garbage.some(g=>g.days.length);
  for(const path of ['cycles','garbage']){
   const old=new Map(a[path].map(v=>[v.id,v])),next=new Map(b[path].map(v=>[v.id,v]));
   for(const [id,v0] of next){
    const prev=old.get(id),v=clone(v0);
    // Palette is based on position in the legacy adapter. Reordering/deleting
    // another cycle is not an edit of this cycle's fallback color.
    if(path==='cycles'&&prev){
     const x=before.cycles.find(c=>'sk_'+c.id===id),y=after.cycles.find(c=>'sk_'+c.id===id);
     if(!x?.color&&!y?.color)v.color=prev.color;
    }
    if(!prev||!same(prev,v))out.push({path,id,desired:{op:'put',value:v},before:prev||null,hold:path==='garbage'&&!configured});
   }
   for(const [id,prev] of old)if(!next.has(id))out.push({path,id,desired:{op:'remove'},before:prev,hold:path==='garbage'&&!configured});
  }
  return out;
 }
 function createAccounts(getOwner){
  let current=null;
  return {bind(owner){
   if(owner!==null&&!uuid(owner))throw Error('Verified Sukkiri owner required.');
   if(current?.owner===owner||current===null&&owner===null)return current;
   current?.stop();if(owner===null){current=null;return null;}
   const abort=new AbortController();current={owner,signal:abort.signal,stop(){abort.abort();},assert(){
    if(abort.signal.aborted||getOwner()!==owner)throw Error('Sukkiri account changed. Original work retained.');
   }};return current;
  }};
 }
 function accountClient(sb,scope){
  async function request(builder){
   scope.assert();const {data,error}=await sb.auth.getSession();scope.assert();
   const s=data?.session;if(error||!s||s.user?.id!==scope.owner||s.user?.is_anonymous||typeof s.access_token!=='string'||!s.access_token)
    throw Error('Original verified Sukkiri session required.');
   if(typeof builder.setHeader!=='function'||typeof builder.abortSignal!=='function')throw Error('Account-bound transport unavailable.');
   const r=await builder.setHeader('Authorization','Bearer '+s.access_token).abortSignal(scope.signal);scope.assert();return r;
  }
  return {rpc:(n,a)=>{scope.assert();return request(sb.rpc(n,a));}};
 }
 const MAX=240,SOFT=1200000,HARD=1500000;
 function createWriter({scope,client,storage,locks,project,newId=()=>crypto.randomUUID()}){
  const owner=scope.owner,key='sk-n5c-v1:'+owner,inventoryProof=new WeakMap(),reviewProof=new WeakMap(),resultProof=new WeakMap(),latestResult=new Map();
  const init=()=>({version:1,owner,local:null,drafts:[],history:[],bases:[]});
  function validateDraft(d){
   if(!obj(d)||d.owner!==owner||!uuid(d.id)||!['cycles','garbage'].includes(d.path)||!validKey(d.itemId)||
    typeof d.hold!=='boolean'||!obj(d.desired))throw Error('Saved Sukkiri draft requires review.');
   const canonicalTarget=target(d.path,d.itemId);
   checkChange(canonicalTarget,d.desired);
   if(d.desired.op==='put'&&d.desired.value.id!==d.itemId)throw Error('Saved Sukkiri draft identity changed.');
   if(d.before!==null)checkValue(d.path,d.before);
   if(d.before!==null&&d.before.id!==d.itemId)throw Error('Saved Sukkiri draft identity changed.');
   if(d.base!==null){
    checkSnapshot(d.base,owner,d.base.target);
    if(d.base.target.path!==d.path||d.base.target.key!==d.itemId&&!(d.path==='cycles'&&d.base.target.key==='sk_'+d.itemId))
     throw Error('Saved Sukkiri base identity changed.');
   }
   // Optional N5R-D2 evidence; old v1 drafts remain readable. A hold
   // records original provenance and is never cleared to bypass review.
   if(has(d,'release')){
    const e=d.release;
    if(!heldDeletion(d)||!d.intent||!live(d.base)||!obj(e)||
      Object.keys(e).length!==3||typeof e.attempted!=='boolean'||!has(e,'replacement')||!has(e,'localRule'))
     throw Error('Saved held deletion evidence requires review.');
    validateReplacement(d,e);
   }else if(d.hold&&d.intent)throw Error('Saved held deletion has no release evidence.');
   if(d.intent!==null){
    const p=d.intent;
    if(!obj(p)||!uuid(p.requestId)||p.owner!==owner||!d.base||!same(p.target,d.base.target)||p.expectedRevision!==d.base.revision||
     p.change.op!==d.desired.op)throw Error('Saved Sukkiri request requires review.');
    checkChange(p.target,p.change,true);
    if(p.change.op==='put'&&Object.keys(d.desired.value).some(k=>!has(p.change.value,k)||!same(p.change.value[k],d.desired.value[k])))
     throw Error('Saved Sukkiri request content changed.');
   }
  }
  function parse(raw){
   if(raw===null)return init();if(bytes(raw)>HARD)throw Error('Saved Sukkiri recovery exceeds its limit. Original bytes retained.');
   const s=JSON.parse(raw);
   if(!obj(s)||s.version!==1||s.owner!==owner||!(s.local===null||obj(s.local))||
    !Array.isArray(s.drafts)||!Array.isArray(s.history)||!Array.isArray(s.bases)||s.drafts.length+s.history.length>MAX)
    throw Error('Saved Sukkiri recovery requires review.');
   const ids=new Set(),active=new Set(),requests=new Set(),baseKeys=new Set();
   for(const b of s.bases){checkSnapshot(b,owner,b.target);const k=canonical(b.target);if(baseKeys.has(k))throw Error('Duplicate Sukkiri review.');baseKeys.add(k);}
   for(const d of [...s.drafts,...s.history.map(h=>{if(!obj(h)||!['saved','kept-current','rebased','local-only',...rejectedResolutions].includes(h.resolution))throw Error('Invalid Sukkiri history.');return h.draft;})]){
    validateDraft(d);if(ids.has(d.id))throw Error('Duplicate Sukkiri draft.');ids.add(d.id);
    if(d.intent){if(requests.has(d.intent.requestId))throw Error('Duplicate Sukkiri request.');requests.add(d.intent.requestId);}
   }
   const allDrafts=[...s.drafts,...s.history.map(h=>h.draft)];
   for(const h of s.history){
    if(rejectedResolutions.includes(h.resolution)){
     const corrected=h.resolution==='rejected-corrected';
     if(!exact(h,corrected?['draft','resolution','rejection','correctedDraftId']:['draft','resolution','rejection'])||
      !h.draft.intent||h.rejection?.status!=='rejected'||h.draft.release&&!h.draft.release.attempted)
      throw Error('Saved Sukkiri rejection history requires review.');
     checkResult(h.rejection,owner,h.draft.intent,h.draft.base);
     if(corrected){
      const n=allDrafts.find(x=>x.id===h.correctedDraftId);
      if(!n||n.id===h.draft.id||!sameItem(n,h.draft)||same(n.desired,h.draft.desired)||h.draft.desired.op==='migrate_garbage')
       throw Error('Saved Sukkiri corrected draft reference requires review.');
     }
    }else if(has(h,'rejection')||has(h,'correctedDraftId'))throw Error('Saved Sukkiri rejection history requires review.');
   }
   for(const d of s.drafts)if(d.intent){const k=canonical(d.intent.target);if(active.has(k))throw Error('Multiple prepared requests for one target.');active.add(k);}
   return s;
  }
  function raw(){scope.assert();return storage.getItem(key);}
  function state(){return parse(raw());}
  function save(s,previous,terminal=false){
   scope.assert();const encoded=canonical(s);parse(encoded);
   if(bytes(encoded)>(terminal?HARD:SOFT))throw Error('Sukkiri recovery storage is full. Original work retained.');
   if(raw()!==previous)throw Error('Sukkiri recovery changed in another tab. Original work retained.');
   storage.setItem(key,encoded);if(raw()!==encoded)throw Error('Sukkiri recovery was not durably saved.');
  }
  async function locked(work){scope.assert();if(!locks?.request)throw Error('Sukkiri saves paused: Web Locks are required.');
   return locks.request(key,{signal:scope.signal},async()=>{scope.assert();return work();});}
  function find(s,id){const d=s.drafts.find(x=>x.id===id);if(!d)throw Error('Sukkiri draft changed or already resolved.');return d;}
  function fresh(){const id=newId();if(!uuid(id))throw Error('Stable Sukkiri UUID required.');return id;}
  function make(e,base=null){return {id:fresh(),owner,path:e.path,itemId:e.id,desired:clone(e.desired),before:e.before===null?null:clone(e.before),hold:!!e.hold,base:base?clone(base):null,intent:null};}
  const fieldsMatch=(r,v)=>obj(r)&&obj(v)&&Object.keys(v).every(k=>has(r,k)&&same(r[k],v[k]));
  function captured(s,e){
   const candidates=s.bases.filter(b=>b.target.path===e.path&&
    (b.target.key===e.id||e.path==='cycles'&&b.target.key==='sk_'+e.id));
   if(candidates.length!==1)return null;
   const b=candidates[0];
   if(e.before===null)return b.record===null?b:null;
   return live(b)&&fieldsMatch(b.record.value,e.before)?b:null;
  }
  async function rpc(n,a){scope.assert();const r=await client.rpc(n,a);scope.assert();
   if(r?.error)throw Object.assign(Error('Sukkiri request not confirmed. Original draft retained.'),{code:r.error.code});return r?.data;}
  async function inventory(path){
   if(!['cycles','garbage'].includes(path))throw Error('Unreviewed Sukkiri path.');
   const prior=raw(),v=clone(checkInventory(await rpc('ga_calendar_shared_list',{p_app:app,p_path:path}),owner,path));
   inventoryProof.set(v,{encoded:canonical(v),raw:prior});return v;
  }
  function proved(v,requiredRaw){
   scope.assert();const p=inventoryProof.get(v);
   if(!p||p.encoded!==canonical(v))throw Error('Review the exact Sukkiri inventory first.');
   if(requiredRaw!==undefined&&p.raw!==requiredRaw)throw Error('Review current Sukkiri inventory again after the rejection or newer local work.');
   checkInventory(v,owner,v.path);
  }
  function garbageHold(v){return v.records.some(s=>s.target.key===''&&live(s));}
  function choose(d,v){
   proved(v);if(v.path!==d.path)throw Error('Wrong Sukkiri inventory.');
   if(d.path==='garbage'&&garbageHold(v))throw Error('Live legacy garbage requires reconciliation before item writes.');
   const candidates=v.records.filter(s=>s.target.key===d.itemId||d.path==='cycles'&&
    (s.target.key==='sk_'+d.itemId||s.record?.value?.id===d.itemId));
   if(candidates.length>1)throw Error('Ambiguous historical Sukkiri item identity; no automatic repair.');
   if(candidates.length){
    const b=candidates[0];
    if(b.record.value?.id!==d.itemId||d.path==='cycles'&&b.record.value?.kind!=='home'||
     d.path==='cycles'&&b.target.key!==d.itemId&&b.target.key!=='sk_'+d.itemId)
     throw Error('Historical Sukkiri item needs identity reconciliation.');
    return b;
   }
   return null;
  }
  function exactChange(d,b){
   if(d.desired.op==='remove'){
    if(!live(b))throw Error('Review an existing live Sukkiri item before removal.');
    return {op:'remove'};
   }
   if(d.desired.op==='migrate_garbage')return {op:'migrate_garbage'};
   // Retain fields not owned by the original adapter's projection.
   return {op:'put',value:{...(obj(b.record?.value)?b.record.value:{}),...d.desired.value}};
  }
  function heldDeletion(d){return d.hold===true&&d.path==='garbage'&&d.desired.op==='remove'&&d.before!==null;}
  function safeGarbageRule(v){
   checkValue('garbage',v);
   // Match the reviewed Calendar reader's renderable garbage shape.
   if(!/^[A-Za-z0-9_-]{1,200}$/.test(v.id)||
    (has(v,'short')&&typeof v.short!=='string')||
    !(v.icon==null||v.icon===''||['flame','recycle','bottle','can','paper','trash','leaf','box','battery','glass'].includes(v.icon))||
    !(v.color==null||typeof v.color==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.color)))
    throw Error('Replacement garbage schedule needs reconciliation before removal.');
   return v;
  }
  function validateReplacement(d,e){
   checkValue('garbage',e.localRule);safeGarbageRule(e.localRule);
   const b=e.replacement,t=target('garbage',e.localRule.id);
   checkSnapshot(b,owner,t);
   if(t.key===d.itemId||!live(b)||!e.localRule.days.length||
    !fieldsMatch(safeGarbageRule(b.record.value),e.localRule))
    throw Error('Held deletion replacement evidence was not confirmed.');
  }
  function releaseEvidence(s,d,v,b){
   if(!heldDeletion(d)||!live(b)||!s.local)throw Error('Unscheduled garbage change is held locally. Review a newly configured rule instead.');
   if(s.drafts.some(x=>x.id!==d.id&&x.path==='garbage'&&x.intent))
    throw Error('Resolve pending garbage requests before recovering a held deletion.');
   const local=project(s.local).garbage;
   if(local.some(g=>g.id===d.itemId))throw Error('Removed garbage category exists locally again; original deletion held for review.');
   const configured=local.filter(g=>g.days.length);
   if(!configured.length)throw Error('Unscheduled garbage deletion is held locally. Configure another category first.');
   if(garbageHold(v))throw Error('Live legacy garbage requires reconciliation before recovering a held deletion.');
   // The target is a reviewed live item. All other live rows must be
   // renderable with exact keys; a scalar tombstone is historical evidence.
   const other=v.records.filter(r=>r.target.key!==d.itemId&&live(r));
   for(const r of other){
    if(r.target.key!==r.record.value?.id)throw Error('Replacement garbage identity needs reconciliation.');
    safeGarbageRule(r.record.value);
   }
   // A local rule is not enough: publish and confirm it first. Do not
   // use a remote-only category or a stale local draft as a replacement.
   for(const r of other.slice().sort((a,b)=>a.target.key<b.target.key?-1:a.target.key>b.target.key?1:0)){
    const l=configured.find(g=>g.id===r.target.key&&fieldsMatch(r.record.value,g));
    if(!l||!r.record.value.days.length)continue;
    if(s.drafts.some(x=>x.id!==d.id&&x.path==='garbage'&&x.itemId===l.id))continue;
    const e={replacement:clone(r),localRule:clone(l)};
    validateReplacement(d,e);return e;
   }
   throw Error('Publish and confirm a different configured garbage category before recovering this held deletion.');
  }
  async function recheckRelease(s,d,base,evidence){
   const v=await inventory('garbage'),b=choose(d,v);
   if(!b||!same(b,base))throw Error('Held garbage deletion target changed. Review current rows again.');
   const e=releaseEvidence(s,d,v,b);
   if(!same(e,evidence))throw Error('Reviewed replacement garbage category changed. Review current rows again.');
   return e;
  }
  function ensureReady(s,d,b,change,release=null){
   if(d.intent||s.drafts.some(x=>x.id!==d.id&&x.intent&&same(x.intent.target,b.target)))throw Error('Resolve the original pending Sukkiri request first.');
   if(d.hold&&(!heldDeletion(d)||!release))throw Error('Unscheduled garbage change is held locally. Review a newly configured rule instead.');
   if(d.path==='garbage'&&s.drafts.some(x=>x.id!==d.id&&x.intent&&x.release))
    throw Error('Resolve the original recovered garbage deletion before preparing another garbage request.');
   if(d.path==='garbage'&&d.desired.op!=='migrate_garbage'&&!project(s.local||{}).garbage.some(g=>g.days.length))
    throw Error('No configured garbage weekdays; keep Calendar fallback intact.');
   checkChange(b.target,change,true);
   d.base=clone(b);d.intent={owner,target:clone(b.target),expectedRevision:b.revision,change:clone(change),requestId:fresh()};
   if(release)d.release={...clone(release),attempted:false};
  }
  function archive(s,d,resolution,proof){
   s.drafts=s.drafts.filter(x=>x.id!==d.id);const h={draft:clone(d),resolution};
   if(proof)h.proof={currentRevision:proof.current.revision,appliedRevision:proof.applied_revision??null,replayed:proof.replayed};
   s.history.push(h);
  }
  return {
   owner,scope,storageKey:key,state:()=>clone(state()),inventory,
   async capture(before,after){
    const a=clone(before),b=clone(after),edits=diff(a,b,project);
    return locked(async()=>{
     const previous=raw(),s=parse(previous);
     if(s.local!==null&&!same(s.local,a))throw Error('Another tab changed Sukkiri local work. Copy or review your unsaved changes; no overwrite.');
     for(const e of edits)s.drafts.push(make(e,captured(s,e)));
     s.local=b;save(s,previous);return clone(s);
    });
   },
   async stageItem(path,id,local){
    const a=clone(local),v=project(a)[path]?.find(x=>x.id===id);if(!v)throw Error('Select an existing local Sukkiri item.');
    return locked(async()=>{
     const previous=raw(),s=parse(previous);
     if(s.local!==null&&!same(s.local,a))throw Error('Local Sukkiri state changed in another tab.');
     const e={path,id,desired:{op:'put',value:v},before:v,hold:path==='garbage'&&!project(a).garbage.some(g=>g.days.length)};
     const d=make(e,captured(s,e));s.drafts.push(d);s.local=a;save(s,previous);return clone(d);
    });
   },
   async review(id,v){
    proved(v);const prior=raw(),s=parse(prior),d=find(s,id);if(d.intent)throw Error('Retry the original Sukkiri request.');
    const fresh=rejectionHistory(s,d);
    if(fresh)proved(v,prior);
    let b=choose(d,v);
    if(b===null){
     const t=target(d.path,d.itemId);
     b=clone(checkSnapshot(await rpc('ga_calendar_shared_read',{p_target:t}),owner,t));
     if(b.record!==null)throw Error('Sukkiri inventory changed. Review again.');
    }
    scope.assert();const p={id,base:clone(b),change:exactChange(d,b),desired:clone(d.desired),hold:d.hold};
    if(heldDeletion(d))p.release=releaseEvidence(state(),d,v,b);
    if(fresh&&raw()!==prior)throw Error('Review current Sukkiri inventory again after newer local work.');
    reviewProof.set(p,{encoded:canonical(p),raw:prior});return p;
   },
   async prepare(id,review){
    return locked(async()=>{
     const previous=raw(),s=parse(previous),d=find(s,id);
     const fresh=rejectionHistory(s,d);
     let b,change,release=null;
     if(fresh&&review===undefined)throw Error('Review current Sukkiri inventory after the rejection before preparing.');
     if(review!==undefined){
      const proof=reviewProof.get(review);
      if(!proof||proof.encoded!==canonical(review)||review.id!==id||!same(review.desired,d.desired))throw Error('Review the exact Sukkiri draft first.');
      if(fresh&&proof.raw!==previous)throw Error('Review current Sukkiri inventory again after the rejection or newer local work.');
      b=review.base;checkSnapshot(b,owner,b.target);change=exactChange(d,b);
      if(!same(change,review.change))throw Error('Reviewed Sukkiri payload changed.');
      if(heldDeletion(d)){
       if(!review.release)throw Error('Review the exact held garbage deletion and replacement first.');
       release=await recheckRelease(s,d,b,review.release);
      }
     }else{
      if(!d.base)throw Error('Review current Sukkiri inventory before preparing.');
      if(d.path==='garbage')throw Error('Review garbage inventory before each new request.');
      b=d.base;change=exactChange(d,b);
     }
     ensureReady(s,d,b,change,release);save(s,previous);return clone(d);
    });
   },
   async prepareMigration(v){
    proved(v);
    if(v.path!=='garbage'||v.records.length!==1||v.records[0].target.key!=='')throw Error('Mixed legacy garbage requires reconciliation.');
    const b=v.records[0];migrationValues(b);
    return locked(async()=>{
     proved(v);const previous=raw(),s=parse(previous);
     if(rejectionHistory(s,{path:'garbage',itemId:''}))proved(v,previous);
     if(s.drafts.some(d=>d.path==='garbage'&&d.intent))throw Error('Resolve pending garbage requests before scalar conversion.');
     const d=make({path:'garbage',id:'',desired:{op:'migrate_garbage'},before:null,hold:false},b);
     s.drafts.push(d);ensureReady(s,d,b,{op:'migrate_garbage'});save(s,previous);return clone(d);
    });
   },
   async resetHeldDeletion(id){
    return locked(async()=>{
     const previous=raw(),s=parse(previous),d=find(s,id);
     if(!d.release||d.release.attempted||!d.intent)throw Error('An attempted deletion requires its original exact result.');
     // No dispatch has occurred. Archive the exact prepared request and
     // require a new explicit review rather than silently reusing a UUID.
     archive(s,d,'rebased');
     s.drafts.push(make({path:d.path,id:d.itemId,desired:d.desired,before:d.before,hold:true}));
     save(s,previous);return clone(s);
    });
   },
   async run(id){
    return locked(async()=>{
     let previous=raw();const s=parse(previous),d=find(s,id);if(!d.intent)throw Error('Prepare the original Sukkiri request first.');
     latestResult.delete(id);
     if(d.release&&!d.release.attempted){
      const {replacement,localRule}=d.release;
      await recheckRelease(s,d,d.base,{replacement,localRule});
      // Persist the possibly-dispatched marker before sending. An
      // uncertain attempt must always retry the original immutable UUID.
      d.release.attempted=true;save(s,previous);previous=canonical(s);
     }
     const p=clone(d.intent),result=clone(checkResult(await rpc('ga_calendar_shared_write',{
      p_target:p.target,p_expected_revision:p.expectedRevision,p_change:p.change,p_request_id:p.requestId}),owner,p,d.base));
     let currentInventory=null;
     // A rejection does not prove conversion or authorize adopting item
     // rows. A new migration must review an independently fetched inventory.
     if(p.change.op==='migrate_garbage'&&result.status!=='rejected')currentInventory=await inventory('garbage');
     scope.assert();if(raw()!==previous)throw Error('Sukkiri recovery changed while saving. Retry the original request.');
     const displayed={result,currentInventory};resultProof.set(displayed,{raw:previous,id,encoded:canonical(displayed)});latestResult.set(id,displayed);return displayed;
    });
   },
   async resolve(id,displayed,action,correctedId){
    return locked(async()=>{
     const previous=raw(),s=parse(previous),d=find(s,id),proof=resultProof.get(displayed);
     if(!proof||latestResult.get(id)!==displayed||proof.raw!==previous||proof.id!==id||proof.encoded!==canonical(displayed)||!d.intent)
      throw Error('Original displayed Sukkiri result required. Retry the saved request.');
     const r=checkResult(displayed.result,owner,d.intent,d.base);
     if(r.status==='rejected'){
      if(!['keep-rejected','correct-rejected'].includes(action))throw Error('Review the definitive Sukkiri rejection before closing.');
      let corrected=null;
      if(action==='correct-rejected'){
       corrected=find(s,correctedId);
       if(corrected.id===d.id||corrected.intent||!sameItem(corrected,d)||same(corrected.desired,d.desired)||d.desired.op==='migrate_garbage')
        throw Error('Select a different unprepared corrected Sukkiri draft for this item.');
       checkChange(target(corrected.path,corrected.itemId),corrected.desired,true);
       // Held deletion provenance remains on the archived original; a
       // separate editor-created draft retains its own original hold.
      }else if(correctedId!==undefined)throw Error('Unreviewed Sukkiri correction choice.');
      s.drafts=s.drafts.filter(x=>x.id!==d.id);
      s.history.push({draft:clone(d),resolution:corrected?'rejected-corrected':'rejected-local-only',rejection:clone(r),
       ...(corrected?{correctedDraftId:corrected.id}:{})});
      save(s,previous,true);latestResult.delete(id);return clone(s);
     }
     if(correctedId!==undefined)throw Error('Unreviewed Sukkiri correction choice.');
     if(d.intent.change.op==='migrate_garbage')checkInventory(displayed.currentInventory,owner,'garbage');
     if(r.status==='saved'&&action==='confirm'){
      archive(s,d,'saved',r);
      if(d.path==='cycles'&&live(r.current)&&d.desired.op==='put'&&fieldsMatch(r.current.record.value,d.desired.value)&&
       !s.drafts.some(x=>x.path===d.path&&x.itemId===d.itemId)){
       const local=s.local&&project(s.local).cycles.find(x=>x.id===d.itemId);
       if(local&&fieldsMatch(r.current.record.value,local))
        s.bases=s.bases.filter(x=>!same(x.target,r.current.target)).concat([clone(r.current)]);
      }
     }else if(r.status==='conflict'&&action==='keep')archive(s,d,'kept-current',r);
     else if(r.status==='conflict'&&action==='reapply'&&d.desired.op!=='migrate_garbage'){
      archive(s,d,'rebased',r);
      // New explicit review is required; never silently bless the old draft.
      s.drafts.push(make({path:d.path,id:d.itemId,desired:d.desired,before:d.before,hold:d.hold}));
     }else throw Error('Unconfirmed Sukkiri request cannot be discarded or rebased.');
     save(s,previous,action!=='reapply');latestResult.delete(id);return clone(s);
    });
   },
   async localOnly(id){
    return locked(async()=>{const previous=raw(),s=parse(previous),d=find(s,id);
     if(d.intent)throw Error('Prepared Sukkiri request requires an exact result.');
     archive(s,d,'local-only');save(s,previous,true);return clone(s);
    });
   }
  };
 }
 const api={protocol,doc,app,uuid,target,canonical,clone,same,pgBytes,projection,diff,checkSnapshot,checkInventory,migrationValues,checkResult,createAccounts,accountClient,createWriter};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.SkN5C=api;
})(typeof globalThis!=='undefined'?globalThis:this);
