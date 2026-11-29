const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const C=require('../staging/sukkiri-writer.js'),M=require('../staging/synthetic-sdk.js'),R=require('../staging/calendar-collection-cache.js');
const {A,B}=M,cycle={id:'c1',name:'Clean 日本語',days:7,last:Date.parse('2026-11-20T00:00Z'),wk:true,gaps:[4,5]},
 rule={id:'g1',jp:'燃',label:'Burnable',short:'BURN',icon:'flame',color:'#123456',days:[1,4],weeks:[],note:'private note'};
const local=()=>({cycles:[C.clone(cycle)],garbage:[C.clone(rule)],points:100,log:[{text:'private log'}],areas:[{id:'bed',ideal:'private-photo'}],shop:[{id:'s1'}],timers:[{id:'t1'}],removedIds:[]});
const project=s=>C.projection(s,c=>new Date(c.last+c.days*86400000).toISOString().slice(0,10),['#123456','#234567','#345678','#456789','#567890']);
const put=value=>({op:'put',value}),remove={op:'remove'},t=C.target('cycles','sk_c1'),g=C.target('garbage','g1'),scalar=C.target('garbage','');
const memory=()=>{const data=new Map();return {data,fail:false,getItem:k=>data.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota exceeded');data.set(k,String(v));}};};
function locks(){const q=new Map();return {request(k,{signal},fn){const p=(q.get(k)||Promise.resolve()).catch(()=>{}).then(()=>{if(signal.aborted)throw Error('Sukkiri account changed.');return fn();});q.set(k,p);return p;}};}
function fixture(){
 let owner=A,scope;const storage=memory(),l=locks(),server=M.server(memory()),accounts=C.createAccounts(()=>owner);
 const bind=o=>{owner=o;scope=accounts.bind(o);return scope;};bind(A);
 const writer=(s=scope,lk=l)=>C.createWriter({scope:s,storage,locks:lk,project,newId:randomUUID,client:{rpc:(n,a)=>server.rpc(s.owner,n,a)}});
 return {storage,l,server,bind,writer,scope:()=>scope};
}
async function edit(w,before,after){await w.capture(before,after);return w.state().drafts.at(-1);}
async function review(w,d){return w.review(d.id,await w.inventory(d.path));}
async function prepare(w,d){return w.prepare(d.id,await review(w,d));}
const writes=f=>f.server.calls().filter(x=>x.name==='ga_calendar_shared_write');

test('N5C projects original scheduling fields only, does not publish defaults, private data, or unchanged palette shifts',async()=>{
 const f=fixture(),w=f.writer(),v=local();f.storage.setItem('sukkiri_v1','legacy private');f.storage.setItem('calapp_sukkiri','legacy shared');
 await w.capture(v,v);assert.equal(w.state().drafts.length,0);assert.equal(writes(f).length,0);
 const next={...v,points:110,log:[...v.log,{text:'done'}],cycles:[{...cycle,last:cycle.last+86400000,gaps:[1,2]}]};
 const d=await edit(w,v,next);assert.equal(d.path,'cycles');assert.deepEqual(Object.keys(d.desired.value).sort(),['anchor','color','every','id','kind','name','wk']);
 assert.equal(d.desired.value.anchor,'2026-11-28');assert.equal(d.desired.value.kind,'home');
 assert.deepEqual(w.state().local,next);assert.equal(f.storage.getItem('sukkiri_v1'),'legacy private');assert.equal(f.storage.getItem('calapp_sukkiri'),'legacy shared');
 const reordered={...v,cycles:[{...cycle,id:'c2'},cycle]};
 const removed={...v,cycles:[cycle]};
 assert.deepEqual(C.diff(reordered,removed,project).map(x=>[x.id,x.desired.op]),[['sk_c2','remove']]);
 assert.equal(writes(f).length,0);
});
test('N5C historical key and extra fields survive, stale reviewed version conflicts, new explicit review is required',async()=>{
 const f=fixture(),w=f.writer(),v=local(),old={...project(v).cycles[0],extra:{keep:'legacy'}},legacy=C.target('cycles','sk_sk_c1');
 const base=f.server.legacy(A,legacy,put(old));
 const d=await edit(w,v,{...v,cycles:[{...cycle,wk:false}]});
 const rv=await review(w,d);assert.equal(rv.base.target.key,legacy.key);assert.deepEqual(rv.change.value.extra,old.extra);
 const p=await w.prepare(d.id,rv);assert.equal(p.intent.expectedRevision,base.revision);assert.equal(p.intent.target.key,legacy.key);
 f.server.legacy(A,legacy,put({...old,name:'New remote'}));
 const c=await w.run(d.id);assert.equal(c.result.status,'conflict');assert.equal(c.result.current.record.value.name,'New remote');
 const st=await w.resolve(d.id,c,'reapply'),newDraft=st.drafts[0];assert.notEqual(newDraft.id,d.id);assert.equal(newDraft.intent,null);
 assert.deepEqual(st.history[0].draft.intent,p.intent);await assert.rejects(()=>w.prepare(newDraft.id),/Review current/);
 const replacement=await prepare(w,newDraft);assert.notEqual(replacement.intent.requestId,p.intent.requestId);
 const saved=await w.run(newDraft.id);assert.equal(saved.result.status,'saved');await w.resolve(newDraft.id,saved,'confirm');
 assert.equal(f.server.snapshot(A,legacy).record.value.wk,false);assert.deepEqual(f.server.snapshot(A,legacy).record.value.extra,old.extra);
 assert.equal(f.server.snapshot(A,t).record,null);
});
test('N5C historical duplicate and ambiguous raw ID hold, explicit removal never follows an inventory omission',async()=>{
 const f=fixture(),w=f.writer(),v=local(),d=await edit(w,v,{...v,cycles:[]});
 await assert.rejects(()=>review(w,d),/existing live/);
 const val=project(v).cycles[0],alias=C.target('cycles','sk_sk_c1');
 f.server.legacy(A,t,put({...val,id:'c1'}));await assert.rejects(()=>review(w,d),/identity reconciliation/);
 f.server.legacy(A,t,put(val));f.server.legacy(A,alias,put(val));await assert.rejects(()=>review(w,d),/Ambiguous historical/);
 assert.equal(writes(f).length,0);
 const f2=fixture(),w2=f2.writer();f2.server.legacy(A,alias,put(val));const d2=await edit(w2,v,{...v,cycles:[]});
 const p=await prepare(w2,d2);assert.equal(p.intent.target.key,alias.key);
 const saved=await w2.run(d2.id);assert.ok(saved.result.current.record.deleted_at);assert.deepEqual(saved.result.current.record.value,val);
 await w2.resolve(d2.id,saved,'confirm');assert.equal(f2.server.snapshot(A,t).record,null);
});
test('N5C exact pending retry after lost reply/reload returns latest row without overwriting, malformed proof is retained',async()=>{
 const f=fixture(),w=f.writer(),v=local(),d=await edit(w,v,{...v,cycles:[{...cycle,days:8}]});
 const p=await prepare(w,d);f.server.loseNextReply();await assert.rejects(()=>w.run(d.id),/not confirmed/);
 assert.equal(Object.keys(f.server.state().receipts).length,1);
 const latest=f.server.legacy(A,t,put({...p.intent.change.value,name:'New remote'}));
 const reload=f.writer();assert.deepEqual(reload.state().drafts[0].intent,p.intent);
 f.server.malformNextReply();await assert.rejects(()=>reload.run(d.id),/identity was not confirmed/);
 const result=await reload.run(d.id);assert.equal(result.result.replayed,true);assert.deepEqual(result.result.current,latest);
 await assert.rejects(()=>reload.resolve(d.id,C.clone(result),'confirm'),/Original displayed/);
 await reload.resolve(d.id,result,'confirm');assert.equal(reload.state().drafts.length,0);
 assert.equal(Object.keys(f.server.state().receipts).length,1);assert.ok(writes(f).every(x=>x.args.p_request_id===p.intent.requestId));
});
test('N5C unscheduled-only garbage changes stay local; live scalar holds ordinary item writes; mixed/tombstone rows block migration',async()=>{
 const f=fixture(),w=f.writer(),v=local(),d=await edit(w,v,{...v,garbage:[{...rule,days:[]}]});
 assert.equal(d.hold,true);await assert.rejects(()=>prepare(w,d),/held locally/);assert.equal(writes(f).length,0);
 const old=[project(v).garbage[0]];f.server.legacy(A,scalar,put(old));
 const configured={...v,garbage:[{...rule,days:[2]}]},d2=await edit(w,w.state().local,configured);
 await assert.rejects(()=>review(w,d2),/Live legacy garbage/);
 f.server.legacy(A,g,put(old[0]));f.server.legacy(A,g,remove);
 await assert.rejects(async()=>w.prepareMigration(await w.inventory('garbage')),/Mixed legacy/);
 assert.equal(writes(f).length,0);
});
test('N5C scalar conversion is exact and explicit; replay preserves later item edit and original raw scalar',async()=>{
 const f=fixture(),w=f.writer(),v=local(),old=[project(v).garbage[0],{...project(v).garbage[0],id:'g2',days:[],label:'Paper'}];
 await w.capture(v,v);f.server.legacy(A,scalar,put(old));
 const inv=await w.inventory('garbage');
 await assert.rejects(()=>w.prepareMigration(C.clone(inv)),/Review the exact/);
 const d=await w.prepareMigration(inv);assert.equal(d.intent.change.op,'migrate_garbage');assert.deepEqual(w.state().local,v);
 f.server.loseNextReply();await assert.rejects(()=>w.run(d.id),/not confirmed/);
 const latest=f.server.legacy(A,g,put({...old[0],days:[3]}));const reloaded=f.writer(),r=await reloaded.run(d.id);
 assert.equal(r.result.replayed,true);assert.equal(r.result.applied_items.length,2);assert.deepEqual(r.result.applied_items.map(x=>x.record.value),old);
 assert.deepEqual(r.result.current.record.value,old);assert.ok(r.result.current.record.deleted_at);
 assert.deepEqual(r.currentInventory.records.find(x=>x.target.key==='g1'),latest);
 await reloaded.resolve(d.id,r,'confirm');assert.deepEqual(reloaded.state().local,v);
 assert.equal(Object.keys(f.server.state().receipts).length,1);
});
test('N5C malformed/duplicate/unscheduled legacy scalars refuse conversion; explicit empty legacy retirement preserves fallback',async()=>{
 for(const value of [[{id:'g1'}],[project(local()).garbage[0],project(local()).garbage[0]],[{...project(local()).garbage[0],days:[]}]]) {
  const f=fixture(),w=f.writer();f.server.legacy(A,scalar,put(value));const inv=await w.inventory('garbage');
  await assert.rejects(()=>w.prepareMigration(inv),/Invalid garbage|Duplicate legacy|Unscheduled legacy/);assert.equal(writes(f).length,0);
 }
 const f=fixture(),w=f.writer();f.server.legacy(A,scalar,put([]));
 const d=await w.prepareMigration(await w.inventory('garbage'));const r=await w.run(d.id);
 assert.deepEqual(r.result.applied_items,[]);assert.deepEqual(r.result.current.record.value,[]);assert.ok(r.result.current.record.deleted_at);
 await w.resolve(d.id,r,'confirm');
});
test('N5C two tabs and storage refusal preserve original owner work, never send an unpersisted request',async()=>{
 const f=fixture(),a=f.writer(),b=f.writer(),v=local(),aNext={...v,cycles:[{...cycle,days:8}]},bNext={...v,points:120};
 await a.capture(v,v);
 const d=await edit(a,v,aNext);await assert.rejects(()=>b.capture(v,bNext),/Another tab changed/);assert.deepEqual(a.state().local,aNext);
 const raw=f.storage.getItem(a.storageKey),rv=await review(a,d);
 f.storage.fail=true;await assert.rejects(()=>a.prepare(d.id,rv),/quota/);assert.equal(f.storage.getItem(a.storageKey),raw);
 f.storage.fail=false;const noLock=f.writer(f.scope(),{});await assert.rejects(()=>noLock.capture(aNext,bNext),/Web Locks/);
 await prepare(a,d);const r=await a.run(d.id);await b.capture(aNext,{...aNext,points:130});
 await assert.rejects(()=>a.resolve(d.id,r,'confirm'),/Original displayed/);
 const retry=await a.run(d.id);await a.resolve(d.id,retry,'confirm');assert.equal(a.state().local.points,130);
 assert.equal(Object.keys(f.server.state().receipts).length,1);
});
test('N5C A-B-A invalidates late result and token; B cannot adopt original draft',async()=>{
 const f=fixture(),a=f.writer(),v=local(),d=await edit(a,v,{...v,cycles:[{...cycle,days:8}]}),p=await prepare(a,d);
 const h=f.server.holdNextWrite(),run=a.run(d.id);await h.begun;
 f.bind(B);assert.equal(f.writer().state().drafts.length,0);h.release();await assert.rejects(run,/account changed/);
 f.bind(A);const back=f.writer();assert.deepEqual(back.state().drafts[0].intent,p.intent);const r=await back.run(d.id);assert.equal(r.result.replayed,true);
 await back.resolve(d.id,r,'confirm');
 let owner=A,sessionOwner=A,release,started,headers,signal;const accounts=C.createAccounts(()=>owner),scope=accounts.bind(A);
 const begun=new Promise(r=>started=r),wait=new Promise(r=>release=r);
 const builder={setHeader(k,v){headers=[k,v];return this;},abortSignal(s){signal=s;return this;},then(yes,no){started();return wait.then(()=>yes({data:'old',error:null}),no);}};
 const sb={auth:{getSession:async()=>({data:{session:{user:{id:sessionOwner,is_anonymous:false},access_token:'token-'+sessionOwner}},error:null})},rpc:()=>builder};
 const c=C.accountClient(sb,scope),pending=c.rpc('ga_calendar_shared_read',{p_target:t});await begun;assert.deepEqual(headers,['Authorization','Bearer token-'+A]);
 owner=B;sessionOwner=B;accounts.bind(B);assert.equal(signal.aborted,true);owner=A;sessionOwner=A;accounts.bind(A);release();await assert.rejects(pending,/account changed/);
});
test('N5C Calendar cache continuity through N5R-D1: owner scope, older sequence, absence and malformed values',async()=>{
 const f=fixture(),r=R.create({scope:f.scope(),client:{rpc:(n,a)=>f.server.rpc(A,n,a)},storage:f.storage,locks:f.l});
 const legacy=C.canonical({owner:A,paths:{away:{seq:2,value:['2026-11-29']}}});
 f.storage.setItem(r.legacyKey,legacy);
 assert.deepEqual(r.current().values,{away:['2026-11-29']});
 // An absent Calendar path, even with another source's row, is not deletion.
 f.server.legacy(A,C.target('cycles','sk_other'),put({...project(local()).cycles[0],id:'sk_other'}));
 assert.deepEqual((await r.refresh('away')).values,{away:['2026-11-29']});
 const t={doc:'calapp_sukkiri',app:'cal',path:'away',key:''};
 f.server.legacy(A,t,put([]));
 const inconsistent=f.server.collection(A,'away');assert.equal(inconsistent.max_seq,2);
 assert.deepEqual((await r.refresh('away')).values,{away:['2026-11-29']});
 f.server.legacy(A,t,put('wrong'));assert.deepEqual((await r.refresh('away')).values,{away:['2026-11-29']});
 f.server.legacy(A,t,put(['2026-12-01']));
 assert.deepEqual((await r.refresh('away')).values,{away:['2026-12-01']});
 assert.equal(f.storage.getItem(r.legacyKey),legacy);
 f.bind(B);const other=R.create({scope:f.scope(),client:{rpc:(n,a)=>f.server.rpc(B,n,a)},storage:f.storage,locks:f.l});
 assert.deepEqual(other.current().values,{});
});
test('N5C JSONB bounds and corrupted pending slots refuse unsafe sends, preserve original bytes',async()=>{
 assert.equal(C.pgBytes(put('x'.repeat(32742))),32768);assert.equal(C.pgBytes(put('日'.repeat(10914))),32768);
 assert.equal(C.pgBytes(put('x'.repeat(32743))),32769);assert.throws(()=>C.pgBytes(put('\0')),/NUL/);
 const f=fixture(),w=f.writer(),v=local(),d=await edit(w,v,{...v,cycles:[{...cycle,name:'日'.repeat(11000)}]});
 const p=await review(w,d);await assert.rejects(()=>w.prepare(d.id,p),/input bound/);assert.equal(writes(f).length,0);
 f.storage.setItem(w.storageKey,'{corrupt');assert.throws(()=>w.state());assert.equal(f.storage.getItem(w.storageKey),'{corrupt');
});
