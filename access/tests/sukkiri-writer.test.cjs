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
function privateMemory(){
 const data=new Map();return {data,fail:false,failCleanup:false,writes:0,
  async get(owner){return C.clone(data.get(owner)??null);},
  async put(record){if(this.fail||this.failCleanup&&record.pending===null)throw Error('private quota exceeded');this.writes++;data.set(record.owner,C.clone(record));}};
}
function fixture(){
 let owner=A,scope;const storage=memory(),privateStore=privateMemory(),l=locks(),server=M.server(memory()),accounts=C.createAccounts(()=>owner);
 const bind=o=>{owner=o;scope=accounts.bind(o);return scope;};bind(A);
 const writer=(s=scope,lk=l)=>C.createWriter({scope:s,storage,privateStore,locks:lk,project,newId:randomUUID,client:{rpc:(n,a)=>server.rpc(s.owner,n,a)}});
 return {storage,privateStore,l,server,bind,writer,scope:()=>scope};
}
async function edit(w,before,after){await w.capture(before,after);return (await w.state()).drafts.at(-1);}
async function review(w,d){return w.review(d.id,await w.inventory(d.path));}
async function prepare(w,d){return w.prepare(d.id,await review(w,d));}
const writes=f=>f.server.calls().filter(x=>x.name==='ga_calendar_shared_write');

test('N5C projects original scheduling fields only, does not publish defaults, private data, or unchanged palette shifts',async()=>{
 const f=fixture(),w=f.writer(),v=local();f.storage.setItem('sukkiri_v1','legacy private');f.storage.setItem('calapp_sukkiri','legacy shared');
 await w.capture(v,v);assert.equal((await w.state()).drafts.length,0);assert.equal(writes(f).length,0);
 const next={...v,points:110,log:[...v.log,{text:'done'}],cycles:[{...cycle,last:cycle.last+86400000,gaps:[1,2]}]};
 const d=await edit(w,v,next);assert.equal(d.path,'cycles');assert.deepEqual(Object.keys(d.desired.value).sort(),['anchor','color','every','id','kind','name','wk']);
 assert.equal(d.desired.value.anchor,'2026-11-28');assert.equal(d.desired.value.kind,'home');
 assert.deepEqual((await w.state()).local,next);assert.equal(f.storage.getItem('sukkiri_v1'),'legacy private');assert.equal(f.storage.getItem('calapp_sukkiri'),'legacy shared');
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
 const reload=f.writer();assert.deepEqual((await reload.state()).drafts[0].intent,p.intent);
 f.server.malformNextReply();await assert.rejects(()=>reload.run(d.id),/identity was not confirmed/);
 const result=await reload.run(d.id);assert.equal(result.result.replayed,true);assert.deepEqual(result.result.current,latest);
 await assert.rejects(()=>reload.resolve(d.id,C.clone(result),'confirm'),/Original displayed/);
 await reload.resolve(d.id,result,'confirm');assert.equal((await reload.state()).drafts.length,0);
 assert.equal(Object.keys(f.server.state().receipts).length,1);assert.ok(writes(f).every(x=>x.args.p_request_id===p.intent.requestId));
});
test('N5C unscheduled-only garbage changes stay local; live scalar holds ordinary item writes; mixed/tombstone rows block migration',async()=>{
 const f=fixture(),w=f.writer(),v=local(),d=await edit(w,v,{...v,garbage:[{...rule,days:[]}]});
 assert.equal(d.hold,true);await assert.rejects(()=>prepare(w,d),/held locally/);assert.equal(writes(f).length,0);
 const old=[project(v).garbage[0]];f.server.legacy(A,scalar,put(old));
 const configured={...v,garbage:[{...rule,days:[2]}]},d2=await edit(w,(await w.state()).local,configured);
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
 const d=await w.prepareMigration(inv);assert.equal(d.intent.change.op,'migrate_garbage');assert.deepEqual((await w.state()).local,v);
 f.server.loseNextReply();await assert.rejects(()=>w.run(d.id),/not confirmed/);
 const latest=f.server.legacy(A,g,put({...old[0],days:[3]}));const reloaded=f.writer(),r=await reloaded.run(d.id);
 assert.equal(r.result.replayed,true);assert.equal(r.result.applied_items.length,2);assert.deepEqual(r.result.applied_items.map(x=>x.record.value),old);
 assert.deepEqual(r.result.current.record.value,old);assert.ok(r.result.current.record.deleted_at);
 assert.deepEqual(r.currentInventory.records.find(x=>x.target.key==='g1'),latest);
 await reloaded.resolve(d.id,r,'confirm');assert.deepEqual((await reloaded.state()).local,v);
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
 const d=await edit(a,v,aNext);await assert.rejects(()=>b.capture(v,bNext),/Another tab changed/);assert.deepEqual((await a.state()).local,aNext);
 const raw=f.storage.getItem(a.storageKey),rv=await review(a,d);
 f.storage.fail=true;await assert.rejects(()=>a.prepare(d.id,rv),/quota/);assert.equal(f.storage.getItem(a.storageKey),raw);
 f.storage.fail=false;const noLock=f.writer(f.scope(),{});await assert.rejects(()=>noLock.capture(aNext,bNext),/Web Locks/);
 await prepare(a,d);const r=await a.run(d.id);await b.capture(aNext,{...aNext,points:130});
 await assert.rejects(()=>a.resolve(d.id,r,'confirm'),/Original displayed/);
 const retry=await a.run(d.id);await a.resolve(d.id,retry,'confirm');assert.equal((await a.state()).local.points,130);
 assert.equal(Object.keys(f.server.state().receipts).length,1);
});
test('N5C A-B-A invalidates late result and token; B cannot adopt original draft',async()=>{
 const f=fixture(),a=f.writer(),v=local(),d=await edit(a,v,{...v,cycles:[{...cycle,days:8}]}),p=await prepare(a,d);
 const h=f.server.holdNextWrite(),run=a.run(d.id);await h.begun;
 f.bind(B);assert.equal((await f.writer().state()).drafts.length,0);h.release();await assert.rejects(run,/account changed/);
 f.bind(A);const back=f.writer();assert.deepEqual((await back.state()).drafts[0].intent,p.intent);const r=await back.run(d.id);assert.equal(r.result.replayed,true);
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
 f.storage.setItem(w.storageKey,'{corrupt');await assert.rejects(()=>w.state());assert.equal(f.storage.getItem(w.storageKey),'{corrupt');
});

async function heldFixture(){
 const f=fixture(),w=f.writer(),v=local(),old=project(v).garbage[0];
 f.server.legacy(A,g,put(old));
 await w.capture(v,{...v,garbage:[]});const original=(await w.state()).drafts[0];
 assert.equal(original.hold,true);assert.equal(original.desired.op,'remove');assert.equal(original.intent,null);
 const replacement={...rule,id:'g2',label:'Paper',days:[5],weeks:[2,4]};
 const add=async()=>{const before=(await w.state()).local;await w.capture(before,{...before,garbage:[replacement]});return (await w.state()).drafts.find(d=>d.itemId==='g2'&&d.desired.op==='put');};
 const publish=async()=>{const d=await add();await prepare(w,d);const result=await w.run(d.id);assert.equal(result.result.status,'saved');await w.resolve(d.id,result,'confirm');};
 return {f,w,v,old,original,replacement,g2:C.target('garbage','g2'),add,publish};
}
test('N5R-D2 originally held last-category deletion recovers only after publishing another configured local rule',async()=>{
 const {f,w,old,original,g2,add}=await heldFixture(),originalBytes=C.clone((await w.state()).drafts[0]);
 await assert.rejects(()=>review(w,original),/held locally/);
 const replacement=await add();
 await assert.rejects(()=>review(w,original),/Publish and confirm/);
 assert.deepEqual((await w.state()).drafts.find(d=>d.id===original.id),originalBytes);assert.equal(writes(f).length,0);
 const replacementIntent=await prepare(w,replacement);
 await assert.rejects(()=>review(w,original),/pending garbage requests/);
 const result=await w.run(replacement.id);
 // A committed reply is not enough while the local replacement intent
 // still awaits explicit confirmation.
 await assert.rejects(()=>review(w,original),/pending garbage requests/);
 await w.resolve(replacement.id,result,'confirm');
 const reviewed=await review(w,original);
 assert.deepEqual(reviewed.release.replacement,result.result.current);
 assert.deepEqual(reviewed.release.localRule,project((await w.state()).local).garbage[0]);
 assert.equal(reviewed.base.target.key,g.key);assert.deepEqual(reviewed.base.record.value,old);
 assert.deepEqual((await w.state()).drafts.find(d=>d.id===original.id),originalBytes);
 const prepared=await w.prepare(original.id,reviewed);
 assert.equal(prepared.id,original.id);assert.equal(prepared.hold,true);assert.equal(prepared.release.attempted,false);
 assert.deepEqual(prepared.before,original.before);assert.deepEqual(prepared.intent.change,{op:'remove',replacement:{key:'g2',revision:reviewed.release.replacement.revision}});assert.equal(prepared.intent.expectedRevision,reviewed.base.revision);
 assert.notEqual(prepared.intent.requestId,replacementIntent.intent.requestId);assert.equal(writes(f).length,1);
 const done=await w.run(original.id);assert.equal(done.result.status,'saved');assert.ok(done.result.current.record.deleted_at);assert.deepEqual(done.result.current.record.value,old);
 const final=await w.resolve(original.id,done,'confirm');assert.equal(final.drafts.length,0);assert.deepEqual(final.local.garbage,[{...rule,id:'g2',label:'Paper',days:[5],weeks:[2,4]}]);
 assert.equal(final.history.at(-1).draft.hold,true);assert.equal(final.history.at(-1).draft.release.attempted,true);
 assert.deepEqual(f.server.snapshot(A,g2),result.result.current);assert.equal(writes(f).length,2);
});
test('N5R-D2 replacement requires exact local and live remote schedule, not an unrelated row, pending draft, or mixed inventory',async()=>{
 const {f,w,original,replacement,g2,add}=await heldFixture(),d=await add(),projected=project((await w.state()).local).garbage[0];
 const raw=f.storage.getItem(w.storageKey);
 f.server.legacy(A,C.target('garbage','foreign'),put({...projected,id:'foreign'}));
 await assert.rejects(()=>review(w,original),/Publish and confirm/);
 f.server.legacy(A,g2,put({...projected,days:[]}));
 await assert.rejects(()=>review(w,original),/Publish and confirm/);
 f.server.legacy(A,g2,put(projected));
 await assert.rejects(()=>review(w,original),/Publish and confirm/); // unconfirmed replacement draft
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.equal(writes(f).length,0);
 await w.localOnly(d.id); // separately confirmed live remote data now matches local
 const reviewable=await review(w,original);assert.equal(reviewable.release.replacement.target.key,'g2');
 f.server.legacy(A,C.target('garbage','foreign'),put({...projected,id:'foreign',icon:'constructor'}));
 await assert.rejects(()=>review(w,original),/needs reconciliation/);
 f.server.legacy(A,C.target('garbage','foreign'),remove);
 f.server.legacy(A,scalar,put([projected]));
 await assert.rejects(()=>review(w,original),/Live legacy garbage/);
 f.server.legacy(A,scalar,remove);
 f.server.legacy(A,g2,put({...projected,days:[2]}));
 await assert.rejects(()=>review(w,original),/Publish and confirm/);
 const before=(await w.state()).local;await w.capture(before,{...before,garbage:[replacement,rule]});
 await assert.rejects(()=>review(w,original),/exists locally again/);
 assert.equal(writes(f).length,0);
});
test('N5R-D2 held deletion review is exact, stale replacement or target cannot prepare or replace the original draft',async()=>{
 const {f,w,original,g2,publish}=await heldFixture();await publish();
 const rv=await review(w,original),raw=f.storage.getItem(w.storageKey);
 await assert.rejects(()=>w.prepare(original.id,C.clone(rv)),/Review the exact/);
 const changed=C.clone(rv);changed.release.localRule.days=[0];await assert.rejects(()=>w.prepare(original.id,changed),/Review the exact/);
 const replacement=f.server.snapshot(A,g2).record.value;
 f.server.legacy(A,g2,put({...replacement,extra:{newer:true}}));
 await assert.rejects(()=>w.prepare(original.id,rv),/replacement garbage category changed/);
 assert.equal(f.storage.getItem(w.storageKey),raw);
 const refreshed=await review(w,original);
 f.server.legacy(A,g,put({...refreshed.base.record.value,label:'New remote category'}));
 await assert.rejects(()=>w.prepare(original.id,refreshed),/target changed/);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.equal(writes(f).length,1);
 const p=await prepare(w,original);assert.equal(p.intent.expectedRevision,f.server.snapshot(A,g).revision);assert.equal(p.release.replacement.record.value.extra.newer,true);
});
test('N5R-D2 first-send refusal keeps unsent preparation, explicit reopen retains history and creates a new reviewed UUID',async()=>{
 const {f,w,original,replacement,g2,publish}=await heldFixture();await publish();
 const p=await prepare(w,original),raw=f.storage.getItem(w.storageKey);
 const remote=f.server.snapshot(A,g2).record.value;
 f.server.legacy(A,g2,put({...remote,days:[0]}));
 await assert.rejects(()=>w.run(original.id),/Publish and confirm|replacement garbage category changed/);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.equal(writes(f).length,1);
 f.server.legacy(A,g2,put(remote));
 await assert.rejects(()=>w.run(original.id),/replacement garbage category changed/);
 const reopened=await w.resetHeldDeletion(original.id),fresh=reopened.drafts.find(d=>d.itemId==='g1');
 assert.notEqual(fresh.id,original.id);assert.equal(fresh.hold,true);assert.equal(fresh.intent,null);
 assert.deepEqual(reopened.history.at(-1).draft.intent,p.intent);assert.equal(reopened.history.at(-1).draft.release.attempted,false);
 const second=await prepare(w,fresh);assert.notEqual(second.intent.requestId,p.intent.requestId);
 // A local change also invalidates the unsent preparation.
 const before=(await w.state()).local;await w.capture(before,{...before,garbage:[{...replacement,days:[]}]});
 await assert.rejects(()=>w.run(fresh.id),/held locally/);
 assert.equal((await w.state()).drafts.find(d=>d.id===fresh.id).release.attempted,false);
 assert.equal(writes(f).length,1);
 await w.resetHeldDeletion(fresh.id);assert.equal((await w.state()).drafts.find(d=>d.itemId==='g1').hold,true);
});
test('N5R-D2 dispatch marker persists before write; lost reply reload retries same UUID even if replacement later changes',async()=>{
 const {f,w,original,g2,publish}=await heldFixture();await publish();
 const p=await prepare(w,original),bytes=f.storage.getItem(w.storageKey);
 f.storage.fail=true;await assert.rejects(()=>w.run(original.id),/quota/);f.storage.fail=false;
 assert.equal(f.storage.getItem(w.storageKey),bytes);assert.equal(writes(f).length,1);
 f.server.loseNextReply();await assert.rejects(()=>w.run(original.id),/not confirmed/);
 const reload=f.writer(),pending=(await reload.state()).drafts.find(d=>d.id===original.id);
 assert.equal(pending.release.attempted,true);assert.deepEqual(pending.intent,p.intent);
 assert.ok(f.server.snapshot(A,g).record.deleted_at);assert.equal(Object.keys(f.server.state().receipts).length,2);
 await assert.rejects(()=>reload.resetHeldDeletion(original.id),/attempted deletion/);
 await assert.rejects(()=>reload.localOnly(original.id),/Prepared Sukkiri request/);
 const replacement=f.server.snapshot(A,g2).record.value;
 f.server.legacy(A,g2,put({...replacement,days:[1]}));
 const before=(await reload.state()).local;await reload.capture(before,{...before,garbage:[{...before.garbage[0],days:[2]}]});
 const competing=(await reload.state()).drafts.find(d=>d.itemId==='g2');
 await assert.rejects(()=>prepare(reload,competing),/Resolve the original recovered/);
 const replay=await reload.run(original.id);assert.equal(replay.result.replayed,true);assert.equal(replay.result.request_id,p.intent.requestId);
 await reload.resolve(original.id,replay,'confirm');
 const sent=writes(f).filter(x=>x.args.p_target.key==='g1');assert.deepEqual(sent.map(x=>x.args.p_request_id),[p.intent.requestId,p.intent.requestId]);assert.ok(sent.every(x=>C.same(x.args.p_change,p.intent.change)));
 assert.equal(Object.keys(f.server.state().receipts).length,2);
 assert.equal(f.server.snapshot(A,g2).record.value.days[0],1);
});
test('N5R-D2 target race at dispatch produces conflict, and reapply is a new held draft requiring fresh review',async()=>{
 const {f,w,original,publish}=await heldFixture();await publish();
 const p=await prepare(w,original);let raced=false;
 const writer=C.createWriter({scope:f.scope(),storage:f.storage,privateStore:f.privateStore,locks:f.l,project,newId:randomUUID,client:{rpc:(n,a)=>{
  if(n==='ga_calendar_shared_write'&&!raced){raced=true;const v=f.server.snapshot(A,g).record.value;f.server.legacy(A,g,put({...v,label:'Concurrent remote edit'}));}
  return f.server.rpc(A,n,a);
 }}});
 const result=await writer.run(original.id);assert.equal(result.result.status,'conflict');assert.equal(result.result.current.record.value.label,'Concurrent remote edit');
 const resolved=await writer.resolve(original.id,result,'reapply'),d=resolved.drafts.find(x=>x.itemId==='g1');
 assert.equal(d.hold,true);assert.equal(d.intent,null);assert.notEqual(d.id,original.id);
 assert.deepEqual(resolved.history.at(-1).draft.intent,p.intent);
 await assert.rejects(()=>writer.prepare(d.id),/Review current/);
 const replacement=await prepare(writer,d);assert.notEqual(replacement.intent.requestId,p.intent.requestId);
 assert.equal(replacement.intent.expectedRevision,result.result.current.revision);
});
test('N5R-D2 recovery survives account re-entry without transferring proof or reusing a possibly dispatched request',async()=>{
 const {f,w,original,publish}=await heldFixture();await publish();
 const rv=await review(w,original);f.bind(B);const b=f.writer();assert.equal((await b.state()).drafts.length,0);
 await assert.rejects(()=>b.prepare(original.id,rv),/draft changed/);
 f.bind(A);const a=f.writer();await assert.rejects(()=>a.prepare(original.id,rv),/Review the exact/);
 const p=await prepare(a,original);
 const h=f.server.holdNextWrite(),run=a.run(original.id);await h.begun;
 f.bind(B);assert.equal((await f.writer().state()).drafts.length,0);
 h.release();await assert.rejects(run,/account changed/);
 f.bind(A);const back=f.writer(),pending=(await back.state()).drafts.find(d=>d.id===original.id);
 assert.deepEqual(pending.intent,p.intent);assert.equal(pending.release.attempted,true);
 const replay=await back.run(original.id);assert.equal(replay.result.replayed,true);await back.resolve(original.id,replay,'confirm');
});
test('N5R-D2 malformed release evidence and missing locks fail closed, ordinary held puts remain held',async()=>{
 const {f,w,original,publish}=await heldFixture();await publish();const p=await prepare(w,original),raw=f.storage.getItem(w.storageKey);
 const noLock=f.writer(f.scope(),{});await assert.rejects(()=>noLock.run(original.id),/Web Locks/);
 for(const alter of [d=>delete d.release,d=>{d.release.attempted='false';},d=>{d.release.replacement.owner=B;},d=>{d.release.localRule.days=[];}]){
  const s=JSON.parse(raw),d=s.drafts.find(x=>x.id===original.id);alter(d);f.storage.setItem(w.storageKey,C.canonical(s));const corrupt=f.storage.getItem(w.storageKey);
  await assert.rejects(()=>w.run(original.id));assert.equal(f.storage.getItem(w.storageKey),corrupt);f.storage.setItem(w.storageKey,raw);
 }
 assert.deepEqual((await w.state()).drafts.find(d=>d.id===original.id).intent,p.intent);
 assert.equal(writes(f).length,1);
 const f2=fixture(),w2=f2.writer(),v=local();const d=await edit(w2,v,{...v,garbage:[{...rule,days:[]}]});assert.equal(d.hold,true);
 await w2.capture((await w2.state()).local,{...v,garbage:[{...rule,days:[]},{...rule,id:'g2',days:[4]}]});
 await assert.rejects(()=>prepare(w2,d),/held locally/);assert.equal(writes(f2).length,0);
});

test('N5R-F2 exact rejection is permanent across lost reply, reload, and changed current row; uncertainty is not terminal',async()=>{
 const f=fixture(),w=f.writer(),v=local(),d=await edit(w,v,{...v,cycles:[{...cycle,days:8}]});
 const p=await prepare(w,d),raw=f.storage.getItem(w.storageKey),before=f.server.state();
 f.server.failNextWrite('22023');await assert.rejects(()=>w.run(d.id),/not confirmed/);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(f.server.state(),before);
 f.server.rejectNextWrite('invalid_value');f.server.loseNextReply();await assert.rejects(()=>w.run(d.id),/not confirmed/);
 const server=f.server.state();assert.equal(server.seq,before.seq);assert.deepEqual(server.rows,before.rows);assert.deepEqual(server.receipts,before.receipts);
 assert.equal(Object.keys(server.rejections).length,1);assert.equal(f.storage.getItem(w.storageKey),raw);
 const latest=f.server.legacy(A,t,put({...p.intent.change.value,name:'New remote'}));
 const reload=f.writer();assert.deepEqual((await reload.state()).drafts[0].intent,p.intent);
 f.server.malformNextReply();await assert.rejects(()=>reload.run(d.id),/identity was not confirmed/);
 const proof=await reload.run(d.id);assert.equal(proof.result.status,'rejected');assert.equal(proof.result.replayed,true);assert.deepEqual(proof.result.current,latest);
 assert.equal(proof.result.rejected_revision,p.intent.expectedRevision);assert.equal(proof.currentInventory,null);
 await assert.rejects(()=>reload.resolve(d.id,C.clone(proof),'keep-rejected'),/Original displayed/);
 await assert.rejects(()=>reload.resolve(d.id,proof,'confirm'),/definitive/);
 await assert.rejects(()=>reload.localOnly(d.id),/Prepared Sukkiri request/);
 f.storage.fail=true;await assert.rejects(()=>reload.resolve(d.id,proof,'keep-rejected'),/quota/);assert.equal(f.storage.getItem(w.storageKey),raw);f.storage.fail=false;
 const closed=await reload.resolve(d.id,proof,'keep-rejected');
 assert.deepEqual(closed.history.at(-1),{draft:p,resolution:'rejected-local-only',rejection:proof.result});
 assert.deepEqual(closed.local,(await w.state()).local);assert.equal(closed.drafts.length,0);
 assert.deepEqual((await f.writer().state()),closed);assert.ok(writes(f).every(x=>x.args.p_request_id===p.intent.requestId));
});
test('N5R-F2 malformed rejection fields and contradictory outcomes cannot authorize archival',async()=>{
 const f=fixture(),w=f.writer(),v=local(),d=await edit(w,v,{...v,cycles:[{...cycle,days:8}]});
 f.server.legacy(A,t,put(project(v).cycles[0]));const p=await prepare(w,d);
 f.server.rejectNextWrite('invalid_value');const {result}=await w.run(d.id);
 assert.equal(result.replayed,false);const raw=f.storage.getItem(w.storageKey);
 for(const alter of [r=>delete r.rejection_code,r=>{r.rejection_code='unknown';},r=>{r.owner=B;},r=>{r.target.key='other';},r=>{r.request_id=randomUUID();},
  r=>{r.expected_revision=null;},r=>{r.rejected_revision=null;},r=>{r.change.value.every=99;},r=>{r.replayed='false';},
  r=>{r.applied_revision=p.base.revision;},r=>{r.applied_items=[];},r=>{r.current.owner=B;},r=>{r.current.extra=true;},
  r=>{r.current.record.updated_at='bad';},r=>{r.current.record.value.name='Changed without revision';},r=>{r.current.revision='f'.repeat(32);}]){
  const malformed=C.clone(result);alter(malformed);assert.throws(()=>C.checkResult(malformed,A,p.intent,p.base));
 }
 for(const alter of [h=>delete h.rejection,h=>{h.rejection.rejection_code='unknown';},h=>{h.rejection.change.value.every=99;}]){
  const st=JSON.parse(raw);st.drafts=[];st.history.push({draft:p,resolution:'rejected-local-only',rejection:result});alter(st.history.at(-1));
  f.storage.setItem(w.storageKey,C.canonical(st));const corrupt=f.storage.getItem(w.storageKey);await assert.rejects(()=>w.state());assert.equal(f.storage.getItem(w.storageKey),corrupt);f.storage.setItem(w.storageKey,raw);
 }
 f.server.failNextWrite('42501');await assert.rejects(()=>w.run(d.id),/not confirmed/);
 await assert.rejects(()=>w.resolve(d.id,{result,currentInventory:null},'keep-rejected'),/Original displayed/);
 assert.equal(f.storage.getItem(w.storageKey),raw);
});
test('N5R-F2 correction keeps independent local draft and requires fresh inventory, review, and UUID',async()=>{
 const f=fixture(),w=f.writer(),v=local();f.server.legacy(A,t,put(project(v).cycles[0]));
 const d=await edit(w,v,{...v,cycles:[{...cycle,days:8}]});const p=await prepare(w,d);
 f.server.rejectNextWrite('invalid_value');const original=await w.run(d.id);
 const before=(await w.state()).local,after={...before,cycles:[{...cycle,days:9}],points:111};
 const n=await edit(w,before,after);const oldInventory=await w.inventory('cycles'),oldReview=await w.review(n.id,oldInventory);
 await assert.rejects(()=>w.resolve(d.id,original,'correct-rejected',n.id),/Original displayed/);
 const replay=await w.run(d.id);const closed=await w.resolve(d.id,replay,'correct-rejected',n.id);
 assert.deepEqual(closed.drafts,[n]);assert.deepEqual(closed.local,after);
 assert.deepEqual(closed.history.at(-1),{draft:p,resolution:'rejected-corrected',rejection:replay.result,correctedDraftId:n.id});
 await assert.rejects(()=>w.prepare(n.id),/Review current/);
 await assert.rejects(()=>w.prepare(n.id,oldReview),/Review current/);
 await assert.rejects(()=>w.review(n.id,oldInventory),/Review current/);
 const next=await prepare(w,n);assert.notEqual(next.intent.requestId,p.intent.requestId);assert.equal(next.intent.change.value.every,9);
 const result=await w.run(n.id);assert.equal(result.result.status,'saved');await w.resolve(n.id,result,'confirm');
 assert.deepEqual((await f.writer().state()).local,after);assert.equal((await f.writer().state()).history.at(-2).correctedDraftId,n.id);
});
test('N5R-F2 held deletion rejection retains original hold, attempted marker and exact replacement across reload',async()=>{
 const {f,w,original,g2,publish}=await heldFixture();await publish();
 const p=await prepare(w,original),before=(await w.state()).local;f.server.rejectNextWrite('legacy_reconciliation');f.server.loseNextReply();
 await assert.rejects(()=>w.run(original.id),/not confirmed/);
 const pending=(await w.state()).drafts.find(x=>x.id===original.id);assert.equal(pending.release.attempted,true);assert.deepEqual(pending.intent,p.intent);
 const replacement=f.server.snapshot(A,g2).record.value;f.server.legacy(A,g2,put({...replacement,days:[0]}));
 const reload=f.writer();await assert.rejects(()=>reload.resetHeldDeletion(original.id),/attempted deletion/);
 const proof=await reload.run(original.id);assert.equal(proof.result.status,'rejected');assert.equal(proof.result.replayed,true);
 const closed=await reload.resolve(original.id,proof,'keep-rejected');assert.deepEqual(closed.history.at(-1).draft,pending);
 assert.deepEqual(closed.history.at(-1).rejection,proof.result);assert.deepEqual(closed.local,before);
 assert.equal(f.server.snapshot(A,g).record.deleted_at,null);assert.equal(f.server.snapshot(A,g2).record.value.days[0],0);
});
test('N5R-F2 rejected legacy migration is not conversion and requires a freshly reviewed inventory for a new request',async()=>{
 const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
 f.server.legacy(A,scalar,put(project(v).garbage));const inv=await w.inventory('garbage'),d=await w.prepareMigration(inv);
 f.server.legacy(A,g,put(project(v).garbage[0]));const result=await w.run(d.id);
 assert.equal(result.result.status,'rejected');assert.equal(result.result.rejection_code,'legacy_reconciliation');assert.equal(result.currentInventory,null);
 assert.equal(f.server.snapshot(A,scalar).record.deleted_at,null);assert.equal(Object.keys(f.server.state().receipts).length,0);
 await assert.rejects(()=>w.resolve(d.id,result,'confirm'),/definitive/);
 f.server.purge(A,g);const stale=await w.inventory('garbage');
 const closed=await w.resolve(d.id,result,'keep-rejected');assert.deepEqual(closed.local,v);assert.deepEqual(closed.history.at(-1).rejection,result.result);
 await assert.rejects(()=>w.prepareMigration(stale),/Review current/);
 const fresh=await w.prepareMigration(await w.inventory('garbage'));assert.notEqual(fresh.intent.requestId,d.intent.requestId);
 const saved=await w.run(fresh.id);assert.equal(saved.result.status,'saved');await w.resolve(fresh.id,saved,'confirm');
 assert.ok(f.server.snapshot(A,scalar).record.deleted_at);
});
test('N5R-F2 concurrent tabs, account switches and failed retry invalidate exact displayed recovery choices',async()=>{
 const f=fixture(),a=f.writer(),b=f.writer(),v=local(),d=await edit(a,v,{...v,cycles:[{...cycle,days:8}]});
 const p=await prepare(a,d);f.server.rejectNextWrite('invalid_value');const proof=await a.run(d.id);
 f.server.failNextWrite('22023');await assert.rejects(()=>a.run(d.id),/not confirmed/);await assert.rejects(()=>a.resolve(d.id,proof,'keep-rejected'),/Original displayed/);
 const next=await a.run(d.id);await b.capture((await b.state()).local,{...b.state().local,points:123});
 await assert.rejects(()=>a.resolve(d.id,next,'keep-rejected'),/Original displayed/);
 const h=f.server.holdNextWrite(),run=a.run(d.id);await h.begun;f.bind(B);assert.equal((await f.writer().state()).drafts.length,0);h.release();await assert.rejects(run,/account changed/);
 f.bind(A);const reload=f.writer();assert.deepEqual((await reload.state()).drafts[0].intent,p.intent);
 await assert.rejects(()=>reload.resolve(d.id,next,'keep-rejected'),/Original displayed/);
 const replay=await reload.run(d.id);await reload.resolve(d.id,replay,'keep-rejected');assert.equal((await reload.state()).local.points,123);
});

test('N5R-G1 large private photos do not consume the bounded recovery journal or rewrite private bytes during RPC recovery',async()=>{
 const f=fixture(),w=f.writer(),v=local();
 const big={...v,areas:[{id:'bed',ideal:'data:image/jpeg;base64,'+'a'.repeat(1800000)}],log:[...v.log,{text:'completion history'}]};
 await w.capture(v,big);
 const raw=f.storage.getItem(w.storageKey),j=JSON.parse(raw);
 assert.equal(j.version,2);assert.ok(j.privateRef);assert.equal(Object.hasOwn(j,'local'),false);assert.ok(raw.length<1000);assert.ok(!raw.includes('base64'));
 assert.deepEqual((await f.writer().state()).local,big);
 const next={...big,cycles:[{...cycle,days:8}]},d=await edit(w,big,next);
 const count=f.privateStore.writes,privateRecord=C.clone(f.privateStore.data.get(A));
 const p=await prepare(w,d);f.server.rejectNextWrite('invalid_value');f.server.loseNextReply();
 await assert.rejects(()=>w.run(d.id),/not confirmed/);
 const reload=f.writer(),proof=await reload.run(d.id);assert.equal(proof.result.status,'rejected');
 await reload.resolve(d.id,proof,'keep-rejected');
 assert.equal(f.privateStore.writes,count);assert.deepEqual(f.privateStore.data.get(A),privateRecord);
 assert.deepEqual((await reload.state()).local,next);assert.deepEqual((await reload.state()).history.at(-1).draft.intent,p.intent);
 assert.ok(f.storage.getItem(w.storageKey).length<10000);
 assert.ok(writes(f).every(x=>!JSON.stringify(x).includes('base64')));
});
test('N5R-G1 lossless inline v1 migration retains all requests, held provenance, rejection history and private records',async()=>{
 const {f,w,original,publish}=await heldFixture();await publish();
 const p=await prepare(w,original);f.server.rejectNextWrite('legacy_reconciliation');const proof=await w.run(original.id);await w.resolve(original.id,proof,'keep-rejected');
 const d=await w.stageItem('cycles','sk_c1',(await w.state()).local);await prepare(w,d);
 const legacy=await w.state();legacy.local.areas=[{id:'bed',ideal:'data:image/jpeg;base64,'+'b'.repeat(1300000)}];
 const originalBytes=C.canonical(legacy);f.privateStore.data.delete(A);f.storage.setItem(w.storageKey,originalBytes);
 const reload=f.writer();assert.equal((await reload.inspectStorage()).status,'legacy');assert.deepEqual(await reload.state(),legacy);
 await assert.rejects(()=>reload.run(d.id),/transition requires review/);
 f.privateStore.fail=true;await assert.rejects(()=>reload.resumeStorage(),/private quota/);f.privateStore.fail=false;
 assert.equal(f.storage.getItem(w.storageKey),originalBytes);assert.equal(f.privateStore.data.has(A),false);
 f.storage.fail=true;await assert.rejects(()=>reload.resumeStorage(),/quota/);f.storage.fail=false;
 assert.equal(f.storage.getItem(w.storageKey),originalBytes);assert.equal((await reload.inspectStorage()).status,'staged');
 const staged=await reload.exportStorageTransition();assert.equal(staged.previous,originalBytes);
 assert.deepEqual(JSON.parse(staged.snapshot.data),legacy.local);
 const resumed=await f.writer().resumeStorage();assert.equal(resumed.status,'ready');assert.deepEqual(resumed.state,legacy);
 assert.equal(JSON.parse(f.storage.getItem(w.storageKey)).version,2);
 assert.deepEqual((await f.writer().state()).history,legacy.history);
 assert.deepEqual((await f.writer().state()).history.find(h=>h.resolution==='rejected-local-only').draft.intent,p.intent);
 assert.deepEqual((await f.writer().state()).drafts,legacy.drafts);
});
test('N5R-G1 private quota refusal and journal quota refusal preserve committed state and exact staged capture',async()=>{
 const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
 const raw=f.storage.getItem(w.storageKey),record=C.clone(f.privateStore.data.get(A));
 const next={...v,cycles:[{...cycle,days:9}],areas:[{id:'bed',ideal:'x'.repeat(1600000)}]};
 f.privateStore.fail=true;await assert.rejects(()=>w.capture(v,next),/private quota/);f.privateStore.fail=false;
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(f.privateStore.data.get(A),record);
 f.storage.fail=true;await assert.rejects(()=>w.capture(v,next),/quota/);f.storage.fail=false;
 const reload=f.writer(),staged=await reload.exportStorageTransition();
 assert.equal((await reload.inspectStorage()).status,'staged');assert.deepEqual((await reload.state()).local,v);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(JSON.parse(staged.snapshot.data),next);
 await assert.rejects(()=>reload.capture(v,{...v,points:999}),/transition requires review/);
 const final=await reload.capture(v,next);assert.deepEqual(final.local,next);
 assert.deepEqual(final.drafts,JSON.parse(staged.next).drafts);assert.equal((await reload.inspectStorage()).status,'ready');
 assert.equal(writes(f).length,0);
});
test('N5R-G1 interrupted cleanup, missing or corrupt private records and missing journal fail closed',async()=>{
 const f=fixture(),w=f.writer(),v=local(),next={...v,cycles:[{...cycle,days:9}]};
 f.privateStore.failCleanup=true;const saved=await w.capture(v,next);
 assert.deepEqual(saved.local,next);assert.equal((await w.inspectStorage()).status,'cleanup');
 const d=saved.drafts[0],raw=f.storage.getItem(w.storageKey);
 await assert.rejects(()=>review(w,d),/transition requires review/);
 assert.equal((await w.resumeStorage()).status,'cleanup');f.privateStore.failCleanup=false;
 assert.equal((await f.writer().resumeStorage()).status,'ready');assert.equal(f.storage.getItem(w.storageKey),raw);
 const record=C.clone(f.privateStore.data.get(A));
 f.privateStore.data.delete(A);await assert.rejects(()=>w.state(),/missing/);assert.equal(f.storage.getItem(w.storageKey),raw);
 f.privateStore.data.set(A,{...record,current:{...record.current,data:C.canonical({...next,points:999})}});
 await assert.rejects(()=>w.state(),/integrity/);
 f.privateStore.data.set(A,record);f.storage.data.delete(w.storageKey);
 await assert.rejects(()=>w.state(),/disagree/);assert.deepEqual(f.privateStore.data.get(A),record);
 f.storage.setItem(w.storageKey,raw);assert.deepEqual(await w.state(),saved);assert.equal(writes(f).length,0);
});
test('N5R-G1 owner switch during private transaction never publishes another owner or loses staged bytes',async()=>{
 const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
 const raw=f.storage.getItem(w.storageKey),next={...v,points:222,areas:[{id:'bed',ideal:'private-A'}]};
 const putRecord=f.privateStore.put.bind(f.privateStore);let release,started;
 const begun=new Promise(r=>started=r),gate=new Promise(r=>release=r);
 f.privateStore.put=async record=>{await putRecord(record);if(record.pending){started();await gate;}};
 const pending=w.capture(v,next);await begun;f.bind(B);assert.equal((await f.writer().state()).local,null);release();
 await assert.rejects(pending,/account changed/);assert.equal(f.storage.getItem(w.storageKey),raw);
 f.privateStore.put=putRecord;f.bind(A);const back=f.writer();assert.equal((await back.inspectStorage()).status,'staged');
 const recovered=await back.resumeStorage();assert.deepEqual(recovered.state.local,next);assert.equal(writes(f).length,0);
 f.bind(B);assert.equal((await f.writer().state()).local,null);assert.equal(f.privateStore.data.has(B),false);
});

test('N5R-G1 a lost local completion after journal commit confirms only the exact unchanged capture',async()=>{
 const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
 const after={...v,cycles:[{...cycle,days:10}],points:150};
 const putRecord=f.privateStore.put.bind(f.privateStore);let release,started;
 const begun=new Promise(r=>started=r),gate=new Promise(r=>release=r);
 f.privateStore.put=async record=>{await putRecord(record);if(record.pending===null){started();await gate;}};
 const interrupted=w.capture(v,after);await begun;
 const committed=f.storage.getItem(w.storageKey),record=C.clone(f.privateStore.data.get(A));
 f.bind(B);assert.equal((await f.writer().state()).local,null);release();await assert.rejects(interrupted,/account changed/);
 f.privateStore.put=putRecord;f.bind(A);const back=f.writer(),stored=await back.state();
 assert.deepEqual(stored.local,after);assert.equal(stored.drafts.length,1);assert.equal((await back.inspectStorage()).status,'ready');
 const count=f.privateStore.writes;assert.deepEqual(await back.capture(v,after),stored);
 assert.equal(f.storage.getItem(w.storageKey),committed);assert.deepEqual(f.privateStore.data.get(A),record);assert.equal(f.privateStore.writes,count);
 await assert.rejects(()=>back.capture({...v,points:99},after),/Another tab changed/);
 await prepare(back,stored.drafts[0]);
 await assert.rejects(()=>back.capture(v,after),/Another tab changed/);
 assert.equal((await back.state()).drafts.length,1);assert.equal(writes(f).length,0);
});
test('N5R-G1 shared journal bounds remain independent; corrupted transition cannot replace original evidence',async()=>{
 const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
 const raw=f.storage.getItem(w.storageKey),record=C.clone(f.privateStore.data.get(A)),count=f.privateStore.writes;
 await assert.rejects(()=>w.capture(v,{...v,cycles:[{...cycle,name:'s'.repeat(1300000)}]}),/recovery storage is full/);
 assert.equal(f.privateStore.writes,count);assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(f.privateStore.data.get(A),record);
 await assert.rejects(()=>w.capture(v,{...v,cycles:Array.from({length:241},(_,i)=>({...cycle,id:'n'+i}))}),/recovery requires review/);
 assert.equal(f.privateStore.writes,count);assert.equal(f.storage.getItem(w.storageKey),raw);
 const next={...v,cycles:[{...cycle,days:8}]};
 f.storage.fail=true;await assert.rejects(()=>w.capture(v,next),/quota/);f.storage.fail=false;
 const staged=C.clone(f.privateStore.data.get(A));const tampered=C.clone(staged);tampered.pending.snapshot.source.beforeDigest='f'.repeat(64);f.privateStore.data.set(A,tampered);
 await assert.rejects(()=>w.resumeStorage(),/integrity/);assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(f.privateStore.data.get(A),tampered);
 f.privateStore.data.set(A,staged);
 const other=C.clone(staged);const j=JSON.parse(other.pending.next);j.drafts[0].desired.value.every=17;other.pending.next=C.canonical(j);f.privateStore.data.set(A,other);
 await assert.rejects(()=>w.resumeStorage(),/identity/);assert.equal(f.storage.getItem(w.storageKey),raw);
 f.privateStore.data.set(A,staged);const final=await w.resumeStorage();assert.deepEqual(final.state.local,next);
 assert.deepEqual(final.state.drafts,JSON.parse(staged.pending.next).drafts);assert.equal(writes(f).length,0);
});

const guardFor=s=>({op:'remove',replacement:{key:s.target.key,revision:s.revision}});
async function ordinaryFixture(){
 const f=fixture(),w=f.writer(),v=local(),replacement={...rule,id:'g2',label:'Paper',days:[5]},before={...v,garbage:[rule,replacement]};
 const [first,second]=project(before).garbage,g2=C.target('garbage','g2');
 f.server.legacy(A,g,put(first));const confirmed=f.server.legacy(A,g2,put(second));
 const d=await edit(w,before,{...before,garbage:[replacement]});
 assert.equal(d.hold,false);
 return {f,w,d,confirmed,replacement,g2};
}
// Construct the exact pre-A2 journal format, not a caller migration. The
// committed private reference remains unchanged by historical preparation.
function oldBare(f,w,p,attempted,held){
 const j=JSON.parse(f.storage.getItem(w.storageKey)),d=j.drafts.find(x=>x.id===p.id);
 d.intent.change={op:'remove'};
 if(held){delete d.release.protocol;d.release.attempted=attempted;}
 else delete d.release;
 f.storage.setItem(w.storageKey,C.canonical(j));return C.clone(d);
}
test('R1R-A2 ordinary garbage removal requires the exact distinct replacement and durable attempted marker',async()=>{
 const {f,w,d,confirmed,replacement,g2}=await ordinaryFixture();
 f.server.legacy(A,g2,put({...confirmed.record.value,days:[]}));
 await assert.rejects(()=>review(w,d),/Publish and confirm/);assert.equal(writes(f).length,0);
 const restored=f.server.legacy(A,g2,put(confirmed.record.value)),rv=await review(w,d);
 assert.deepEqual(rv.change,guardFor(restored));assert.deepEqual(rv.release.replacement,restored);
 const p=await w.prepare(d.id,rv);assert.equal(p.hold,false);assert.equal(p.release.protocol,'calendar.garbage.guard.v1');
 assert.deepEqual(p.intent.change,guardFor(restored));assert.equal(p.release.attempted,false);
 const raw=f.storage.getItem(w.storageKey);f.storage.fail=true;await assert.rejects(()=>w.run(d.id),/quota/);f.storage.fail=false;
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.equal(writes(f).length,0);
 const result=await w.run(d.id);assert.equal(result.result.status,'saved');assert.deepEqual(result.result.change,p.intent.change);
 const closed=await w.resolve(d.id,result,'confirm');assert.equal(closed.history.at(-1).draft.hold,false);
 assert.equal(closed.history.at(-1).draft.release.attempted,true);assert.deepEqual(closed.local.garbage,[replacement]);
 assert.deepEqual(f.server.snapshot(A,g2),restored);
});
test('R1R-A2 replacement changes at dispatch, rejection survives lost reply and explicit reopen retains hold, exact evidence and fresh UUID',async()=>{
 const {f,w,original,g2,publish}=await heldFixture();await publish();
 const p=await prepare(w,original),localBefore=(await w.state()).local,other=f.writer();
 const h=f.server.holdNextDispatch(),pending=w.run(original.id);await h.begun;
 const marked=(await other.state()).drafts.find(d=>d.id===original.id);
 assert.equal(marked.release.attempted,true);assert.deepEqual(marked.intent,p.intent);
 const replacement=f.server.snapshot(A,g2);f.server.legacy(A,g2,remove);
 f.server.loseNextReply();h.release();await assert.rejects(pending,/not confirmed/);
 assert.equal(f.server.snapshot(A,g).record.deleted_at,null);
 const reload=f.writer();await assert.rejects(()=>reload.resetHeldDeletion(original.id),/attempted deletion/);
 f.server.malformNextReply();await assert.rejects(()=>reload.run(original.id),/identity was not confirmed/);
 const result=await reload.run(original.id);assert.equal(result.result.status,'rejected');assert.equal(result.result.rejection_code,'replacement_changed');assert.equal(result.result.replayed,true);
 assert.deepEqual(result.result.change,p.intent.change);
 const raw=f.storage.getItem(w.storageKey);
 await assert.rejects(()=>reload.resolve(original.id,C.clone(result),'review-removal-again'),/Original displayed/);
 f.storage.fail=true;await assert.rejects(()=>reload.resolve(original.id,result,'review-removal-again'),/quota/);f.storage.fail=false;
 assert.equal(f.storage.getItem(w.storageKey),raw);
 const oldInv=await reload.inventory('garbage');
 const closed=await reload.resolve(original.id,result,'review-removal-again');
 const n=closed.drafts.find(d=>d.itemId===original.itemId);
 assert.notEqual(n.id,original.id);assert.equal(n.hold,true);assert.equal(n.intent,null);assert.equal(n.base,null);assert.equal(Object.hasOwn(n,'release'),false);
 assert.deepEqual(n.before,original.before);assert.deepEqual(n.desired,original.desired);assert.deepEqual(closed.local,localBefore);
 assert.deepEqual(closed.history.at(-1),{draft:marked,resolution:'rejected-removal-reopened',rejection:result.result,correctedDraftId:n.id});
 await assert.rejects(()=>reload.review(n.id,oldInv),/Review current Sukkiri inventory again/);
 await assert.rejects(()=>review(reload,n),/Publish and confirm/);
 const restored=f.server.legacy(A,g2,put(replacement.record.value)),fresh=await prepare(reload,n);
 assert.notEqual(fresh.intent.requestId,p.intent.requestId);assert.deepEqual(fresh.intent.change,guardFor(restored));
 const saved=await reload.run(n.id);assert.equal(saved.result.status,'saved');await reload.resolve(n.id,saved,'confirm');
 assert.deepEqual((await f.writer().state()).local,localBefore);
 const originalRejection=f.server.state().rejections[A+':'+p.intent.requestId];assert.equal(originalRejection.reason,'replacement_changed');
 assert.deepEqual(originalRejection.envelope.change,p.intent.change);assert.equal(Object.hasOwn(f.server.state().receipts,A+':'+p.intent.requestId),false);
 assert.equal(writes(f).filter(x=>x.args.p_request_id===p.intent.requestId).length,3);
});
test('R1R-A2 old held bare preparations proven unsent must reopen without dispatch; old ordinary unmarked intents retry exact bare payload',async()=>{
 const {f,w,original,publish}=await heldFixture();await publish();
 const p=await prepare(w,original),old=oldBare(f,w,p,false,true),raw=f.storage.getItem(w.storageKey);
 assert.deepEqual((await f.writer().state()).drafts.find(x=>x.id===old.id),old);
 await assert.rejects(()=>w.run(old.id),/Reopen this unsent legacy/);assert.equal(writes(f).length,1);assert.equal(f.storage.getItem(w.storageKey),raw);
 const reopened=await w.resetHeldDeletion(old.id),fresh=reopened.drafts.find(x=>x.itemId===old.itemId);
 assert.deepEqual(reopened.history.at(-1).draft,old);assert.equal(fresh.hold,true);
 const p2=await prepare(w,fresh);assert.notEqual(p2.intent.requestId,old.intent.requestId);assert.ok(p2.intent.change.replacement);
 const {f:f2,w:w2,d}=await ordinaryFixture(),prepared=await prepare(w2,d),bare=oldBare(f2,w2,prepared,false,false);
 await assert.rejects(()=>w2.resetHeldDeletion(d.id),/attempted deletion/);
 const proof=await w2.run(d.id);assert.equal(proof.result.rejection_code,'replacement_required');assert.deepEqual(proof.result.change,remove);
 assert.deepEqual(writes(f2)[0].args.p_change,remove);assert.equal(writes(f2)[0].args.p_request_id,bare.intent.requestId);
 const next=await w2.resolve(d.id,proof,'review-removal-again'),n=next.drafts[0];
 assert.equal(n.hold,false);assert.equal(n.intent,null);assert.deepEqual(next.history.at(-1).draft,bare);
 const np=await prepare(w2,n);assert.ok(np.intent.change.replacement);assert.notEqual(np.intent.requestId,bare.intent.requestId);
});
test('R1R-A2 candidate 29 attempted bare receipt and rejected outcomes remain exact across upgrade and account switch',async()=>{
 for(const rejected of [false,true]){
  const {f,w,original,g2,publish}=await heldFixture();await publish();
  const p=await prepare(w,original),old=oldBare(f,w,p,true,true),intent=old.intent;
  f.server.useCandidate29(true);
  if(rejected)f.server.rejectNextWrite('legacy_reconciliation');
  const previous=await f.server.rpc(A,'ga_calendar_shared_write',{p_target:intent.target,p_expected_revision:intent.expectedRevision,p_change:intent.change,p_request_id:intent.requestId});
  assert.equal(previous.data.status,rejected?'rejected':'saved');f.server.useCandidate29(false);
  f.server.legacy(A,g2,remove);
  f.bind(B);assert.equal((await f.writer().state()).drafts.length,0);f.bind(A);
  const back=f.writer(),proof=await back.run(old.id);
  assert.equal(proof.result.replayed,true);assert.deepEqual(proof.result.change,remove);assert.equal(proof.result.request_id,intent.requestId);
  const before=(await back.state()).local,closed=await back.resolve(old.id,proof,rejected?'keep-rejected':'confirm');
  assert.deepEqual(closed.history.at(-1).draft,old);assert.deepEqual(closed.local,before);
 }
});
test('R1R-A2 malformed guard, missing or mismatched replacement snapshot and forged cross-operation codes fail closed',async()=>{
 const {f,w,d}=await ordinaryFixture(),p=await prepare(w,d),raw=f.storage.getItem(w.storageKey);
 for(const mutate of [
  x=>delete x.release,x=>delete x.intent.change.replacement,x=>delete x.release.protocol,
  x=>x.intent.change.replacement.revision='f'.repeat(32),
  x=>x.intent.change.replacement.key=x.itemId,x=>x.intent.change.replacement.owner=B,
  x=>x.release.replacement.record.user_id=B,x=>x.release.localRule.days=[]
 ]){
  const j=JSON.parse(raw),x=j.drafts.find(x=>x.id===d.id);mutate(x);f.storage.setItem(w.storageKey,C.canonical(j));const corrupt=f.storage.getItem(w.storageKey);
  await assert.rejects(()=>w.run(d.id));assert.equal(f.storage.getItem(w.storageKey),corrupt);assert.equal(writes(f).length,0);
 }
 f.storage.setItem(w.storageKey,raw);
 const v=(await w.state()).local,cd=await edit(w,v,{...v,cycles:[{...cycle,days:8}]});
 await prepare(w,cd);f.server.rejectNextWrite('replacement_changed');
 await assert.rejects(()=>w.run(cd.id),/rejection evidence was not confirmed/);
 assert.deepEqual((await w.state()).drafts.find(x=>x.id===d.id).intent,p.intent);
});
test('R1R-A2 guarded first send stale local review and concurrent generation never substitute another replacement or lose evidence',async()=>{
 const {f,w,d,confirmed,g2}=await ordinaryFixture(),rv=await review(w,d),v=(await w.state()).local;
 await f.writer().capture(v,{...v,points:124});await assert.rejects(()=>w.prepare(d.id,rv),/Review current Sukkiri inventory again/);
 const p=await prepare(w,d);f.server.legacy(A,g2,put({...confirmed.record.value,extra:'new metadata'}));
 await assert.rejects(()=>w.run(d.id),/replacement garbage category changed/);assert.equal(writes(f).length,0);
 const reopened=await w.resetHeldDeletion(d.id),n=reopened.drafts.find(x=>x.itemId===d.itemId);
 assert.equal(n.hold,false);assert.deepEqual(reopened.history.at(-1).draft.intent,p.intent);
 const next=await prepare(w,n),h=f.server.holdNextDispatch(),running=w.run(n.id);await h.begun;
 f.bind(B);assert.equal((await f.writer().state()).drafts.length,0);
 f.server.legacy(A,g2,remove);h.release();await assert.rejects(running,/account changed/);
 f.bind(A);const back=f.writer();assert.deepEqual((await back.state()).drafts.find(x=>x.id===n.id).intent,next.intent);
 const proof=await back.run(n.id);assert.equal(proof.result.rejection_code,'replacement_changed');assert.equal(proof.result.replayed,true);
 await back.resolve(n.id,proof,'keep-rejected');assert.equal((await back.state()).local.points,124);
});


// R1R-B2: publication constraints deliberately remain distinct from
// the old structural contract used by local journals and old receipts.
test('R1R-B2 Calendar boundary matrix checks newly published values, not arbitrary private fields',()=>{
 const v=local(),cv=project(v).cycles[0],gv=project(v).garbage[0];
 for(const value of [
  {...cv,every:1,anchor:'',color:null},{...cv,every:36500,anchor:'2028-02-29',color:'#ABCd1234'},
  {...cv,id:'sk_'+'x'.repeat(197),anchor:'0001-01-01',color:'#aBc'}
 ])assert.deepEqual(C.checkPublishValue('cycles',value),value);
 for(const value of [
  {...cv,every:36501},{...cv,anchor:'2026-02-30'},{...cv,anchor:'0000-01-01'},
  {...cv,id:'sk_日本語'},{...cv,id:'sk_bad key'},{...cv,id:'sk_'+'x'.repeat(198)},
  {...cv,color:'red'},{...cv,color:'#12345'},{...cv,color:4}
 ])assert.throws(()=>C.checkPublishValue('cycles',value),/Not publishable/);
 const missing={...gv};delete missing.short;delete missing.icon;delete missing.color;
 for(const value of [missing,{...gv,short:'',icon:'',color:null,days:[]},{...gv,icon:null,color:'#AbC8',extra:{keep:'日本語'}}])
  assert.deepEqual(C.checkPublishValue('garbage',value),value);
 for(const value of [
  {...gv,id:'日本語'},{...gv,id:'bad key'},{...gv,id:'x'.repeat(201)},{...gv,short:null},{...gv,short:3},
  {...gv,icon:'constructor'},{...gv,icon:3},{...gv,color:'#12345'},{...gv,color:4}
 ])assert.throws(()=>C.checkPublishValue('garbage',value),/Not publishable/);
});
test('R1R-B2 invalid local edit and explicit stage survive cold reopen, quota and local-only archive; no request UUID created',async()=>{
 const f=fixture(),w=f.writer(),v=local();
 const invalid={...v,cycles:[{...cycle,days:36501}],areas:[{id:'bed',ideal:'private photo bytes'}],points:123};
 const d=await edit(w,v,invalid);assert.equal(d.desired.value.every,36501);assert.equal(d.intent,null);
 const raw=f.storage.getItem(w.storageKey),beforePrivate=C.clone(f.privateStore.data.get(A));
 await assert.rejects(()=>review(w,d),/Not publishable.*36500/);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(f.privateStore.data.get(A),beforePrivate);
 f.bind(B);assert.equal((await f.writer().state()).local,null);f.bind(A);
 const back=f.writer();assert.deepEqual((await back.state()).local,invalid);
 assert.deepEqual((await back.state()).drafts[0],d);
 const staged=await back.stageItem('cycles',d.itemId,invalid);
 await assert.rejects(()=>review(back,staged),/Not publishable.*36500/);
 assert.equal((await back.state()).drafts.length,2);assert.equal(writes(f).length,0);
 f.storage.fail=true;const retained=f.storage.getItem(w.storageKey);
 await assert.rejects(()=>back.localOnly(d.id),/quota/);f.storage.fail=false;
 assert.equal(f.storage.getItem(w.storageKey),retained);
 await back.localOnly(d.id);await back.localOnly(staged.id);
 const fixed={...invalid,cycles:[{...invalid.cycles[0],days:36500}]},n=await edit(back,invalid,fixed);
 const p=await prepare(back,n);assert.equal(p.intent.change.value.every,36500);
 const result=await back.run(n.id);assert.equal(result.result.status,'saved');await back.resolve(n.id,result,'confirm');
 const closed=await f.writer().state();assert.deepEqual(closed.local,fixed);
 assert.deepEqual(closed.history[0].draft,d);assert.equal(closed.history[0].resolution,'local-only');
 assert.equal(closed.history[0].draft.intent,null);assert.equal(writes(f).length,1);
});
test('R1R-B2 captured revision fast path cannot prepare invalid new value; previous base and UUID remain unchanged',async()=>{
 const f=fixture(),w=f.writer(),v=local(),good={...v,cycles:[{...cycle,days:8}]};
 const d=await edit(w,v,good),p=await prepare(w,d),saved=await w.run(d.id);
 await w.resolve(d.id,saved,'confirm');
 const bad={...good,cycles:[{...good.cycles[0],color:'orange'}]},n=await edit(w,good,bad);
 assert.deepEqual(n.base,saved.result.current);
 const before=await w.state(),raw=f.storage.getItem(w.storageKey);
 await assert.rejects(()=>w.prepare(n.id),/Not publishable.*color/);
 await assert.rejects(()=>review(w,n),/Not publishable.*color/);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(await w.state(),before);
 assert.equal(writes(f).length,1);assert.equal(before.history[0].draft.intent.requestId,p.intent.requestId);
});
test('R1R-B2 review validates merged wire payload including retained legacy presentation fields and preserves opaque extras',async()=>{
 const f=fixture(),w=f.writer(),v=local(),gLocal=C.clone(rule);delete gLocal.short;delete gLocal.icon;
 const start={...v,garbage:[gLocal]},value=project(start).garbage[0];
 const bad=f.server.legacy(A,g,put({...value,short:null,icon:'constructor',opaque:{keep:'日本語'}}));
 const next={...start,garbage:[{...gLocal,days:[5]}]},d=await edit(w,start,next);
 assert.equal(C.publicationIssue(g,d.desired),null);
 const raw=f.storage.getItem(w.storageKey);
 await assert.rejects(()=>review(w,d),/Not publishable.*short label/);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual((await w.state()).local,next);
 assert.deepEqual(f.server.snapshot(A,g),bad);assert.equal(writes(f).length,0);
 const repaired=f.server.legacy(A,g,put({...bad.record.value,short:'紙',icon:'paper'}));
 const reviewable=await review(w,d);
 assert.equal(reviewable.base.revision,repaired.revision);assert.equal(reviewable.change.value.short,'紙');assert.equal(reviewable.change.value.icon,'paper');
 assert.deepEqual(reviewable.change.value.opaque,{keep:'日本語'});assert.deepEqual(reviewable.change.value.days,[5]);
 const p=await w.prepare(d.id,reviewable);assert.deepEqual(p.intent.change,reviewable.change);
 const result=await w.run(d.id);assert.equal(result.result.status,'saved');await w.resolve(d.id,result,'confirm');
 assert.deepEqual((await w.state()).local,next);assert.equal(writes(f).length,1);
});
test('R1R-B2 invalid scalar conversion is blocked before preparation, exact original bytes retained; corrected reviewed scalar can convert',async()=>{
 const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
 const first=project(v).garbage[0],second={...first,id:'g2',short:null,days:[3]};
 const bad=f.server.legacy(A,scalar,put([first,second]));
 const inventory=await w.inventory('garbage'),raw=f.storage.getItem(w.storageKey);
 assert.match(C.publicationIssue(scalar,{op:'migrate_garbage'},bad),/Not publishable.*short label/);
 await assert.rejects(()=>w.prepareMigration(inventory),/Not publishable.*short label/);
 assert.equal(f.storage.getItem(w.storageKey),raw);assert.deepEqual(f.server.snapshot(A,scalar),bad);
 assert.equal((await w.state()).drafts.length,0);assert.equal(writes(f).length,0);
 const revised=[first,{...second,short:'紙',icon:'paper',opaque:'exact'}];
 f.server.legacy(A,scalar,put(revised));
 const d=await w.prepareMigration(await w.inventory('garbage')),result=await w.run(d.id);
 assert.equal(result.result.status,'saved');assert.deepEqual(result.result.applied_items.map(x=>x.record.value),revised);
 await w.resolve(d.id,result,'confirm');assert.deepEqual((await w.state()).local,v);
});
function installHistoricalIntent(f,w,d,base,change){
 // Exact previous writer format; no new marker or re-encoding of intent
 // during the actual upgraded reader/retry path.
 const j=JSON.parse(f.storage.getItem(w.storageKey)),entry=j.drafts.find(x=>x.id===d.id);
 entry.base=C.clone(base);entry.intent={owner:A,target:C.clone(base.target),expectedRevision:base.revision,change:C.clone(change),requestId:randomUUID()};
 f.storage.setItem(w.storageKey,C.canonical(j));return C.clone(entry);
}
test('R1R-B2 pre-31 invalid prepared puts retain bytes and exact old saved or new rejected outcome across reload',async()=>{
 for(const committed of [true,false]){
  const f=fixture(),w=f.writer(),v=local(),bad={...v,cycles:[{...cycle,days:36501}]},d=await edit(w,v,bad);
  const base=f.server.snapshot(A,t),old=installHistoricalIntent(f,w,d,base,d.desired),p=old.intent;
  if(committed){
   f.server.useCandidate30(true);
   const prior=await f.server.rpc(A,'ga_calendar_shared_write',{p_target:p.target,p_expected_revision:p.expectedRevision,p_change:p.change,p_request_id:p.requestId});
   assert.equal(prior.data.status,'saved');f.server.useCandidate30(false);
  }
  const raw=f.storage.getItem(w.storageKey);
  f.bind(B);assert.equal((await f.writer().state()).local,null);f.bind(A);const back=f.writer();
  assert.deepEqual((await back.state()).drafts[0],old);assert.equal(f.storage.getItem(w.storageKey),raw);
  f.server.loseNextReply();await assert.rejects(()=>back.run(d.id),/not confirmed/);
  assert.equal(f.storage.getItem(w.storageKey),raw);
  const result=await back.run(d.id);assert.equal(result.result.replayed,true);assert.deepEqual(result.result.change,p.change);assert.equal(result.result.request_id,p.requestId);
  assert.equal(result.result.status,committed?'saved':'rejected');
  if(!committed)assert.equal(result.result.rejection_code,'invalid_value');
  await back.resolve(d.id,result,committed?'confirm':'keep-rejected');
  const history=(await back.state()).history.at(-1);
  assert.deepEqual(history.draft,old);assert.deepEqual((await back.state()).local,bad);
  if(!committed)assert.deepEqual(history.rejection,result.result);
  const n=await edit(back,bad,{...bad,cycles:[{...bad.cycles[0],days:9}]});
  const corrected=await prepare(back,n);assert.notEqual(corrected.intent.requestId,p.requestId);
  const proof=await back.run(n.id);assert.equal(proof.result.status,'saved');await back.resolve(n.id,proof,'confirm');
  assert.ok(writes(f).filter(x=>x.args.p_request_id===p.requestId).every(x=>C.same(x.args.p_change,p.change)));
 }
});
test('R1R-B2 historical scalar conversion receipts replay even if original item no longer passes new publication validation',async()=>{
 for(const committed of [true,false]){
  const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
  const old=[{...project(v).garbage[0],icon:'constructor'}],base=f.server.legacy(A,scalar,put(old));
  // Seed exactly the old prepared scalar draft without applying the
  // new publication gate to historical recovery.
  const j=JSON.parse(f.storage.getItem(w.storageKey)),d={id:randomUUID(),owner:A,path:'garbage',itemId:'',desired:{op:'migrate_garbage'},before:null,hold:false,base,
   intent:{owner:A,target:scalar,expectedRevision:base.revision,change:{op:'migrate_garbage'},requestId:randomUUID()}};
  j.drafts.push(d);f.storage.setItem(w.storageKey,C.canonical(j));const raw=f.storage.getItem(w.storageKey);
  if(committed){
   f.server.useCandidate30(true);
   const result=await f.server.rpc(A,'ga_calendar_shared_write',{p_target:scalar,p_expected_revision:base.revision,p_change:d.intent.change,p_request_id:d.intent.requestId});
   assert.equal(result.data.status,'saved');f.server.useCandidate30(false);
  }
  const back=f.writer();assert.deepEqual((await back.state()).drafts[0],d);assert.equal(f.storage.getItem(w.storageKey),raw);
  const result=await back.run(d.id);assert.equal(result.result.status,committed?'saved':'rejected');
  if(committed){assert.equal(result.result.replayed,true);assert.deepEqual(result.result.applied_items.map(x=>x.record.value),old);}
  else{assert.equal(result.result.rejection_code,'invalid_value');assert.equal(result.currentInventory,null);assert.equal(f.server.snapshot(A,scalar).record.deleted_at,null);}
  await back.resolve(d.id,result,committed?'confirm':'keep-rejected');
  assert.deepEqual((await back.state()).history.at(-1).draft,d);assert.deepEqual((await back.state()).local,v);
 }
});


test('R1R-CAP-B exact capacity rejection is permanent, lost reply/offline reload retains draft and private work, fresh review uses a new UUID',async()=>{
 const f=fixture(),w=f.writer(),v=local(),next={...v,cycles:[{...cycle,days:8}],areas:[{id:'bed',ideal:'data:image/jpeg;base64,'+'x'.repeat(1300000)}]};
 f.server.legacy(A,t,put(project(v).cycles[0]));
 const d=await edit(w,v,next),p=await prepare(w,d),raw=f.storage.getItem(w.storageKey),before=f.server.state();
 const privateRecord=C.clone(f.privateStore.data.get(A)),privateWrites=f.privateStore.writes;
 // SQLSTATE alone is not an exact terminal outcome.
 f.server.failNextWrite('22023');await assert.rejects(()=>w.run(d.id),/not confirmed/);
 assert.deepEqual(f.server.state(),before);assert.equal(f.storage.getItem(w.storageKey),raw);
 f.server.rejectNextWrite('collection_capacity');f.server.loseNextReply();
 await assert.rejects(()=>w.run(d.id),/not confirmed/);
 const rejected=f.server.state();
 assert.equal(rejected.seq,before.seq);assert.deepEqual(rejected.rows,before.rows);assert.deepEqual(rejected.receipts,before.receipts);
 assert.equal(Object.keys(rejected.rejections).length,1);assert.equal(f.storage.getItem(w.storageKey),raw);
 f.bind(B);assert.equal((await f.writer().state()).local,null);
 f.bind(A);const back=f.writer();assert.deepEqual((await back.state()).drafts[0],p);
 f.server.offline(true);await assert.rejects(()=>back.run(d.id),/not confirmed/);
 assert.equal(f.storage.getItem(back.storageKey),raw);assert.deepEqual((await back.state()).local,next);
 f.server.offline(false);f.server.malformNextReply();await assert.rejects(()=>back.run(d.id),/identity was not confirmed/);
 const shown=await back.run(d.id);
 assert.equal(shown.result.status,'rejected');assert.equal(shown.result.replayed,true);
 assert.equal(shown.result.rejection_code,'collection_capacity');assert.equal(shown.result.rejected_revision,p.intent.expectedRevision);
 assert.equal(shown.currentInventory,null);assert.deepEqual(shown.result.current,p.base);
 for(const alter of [r=>{r.owner=B;},r=>{r.target.key='sk_other';},r=>{r.request_id=randomUUID();},r=>{r.change.value.every=9;},
  r=>{r.rejected_revision=null;},r=>{r.replayed='true';},r=>{r.applied_items=[];},r=>{r.current.record.value.name='changed';},r=>{r.rejection_code='unknown_capacity';}]){
  const wrong=C.clone(shown.result);alter(wrong);assert.throws(()=>C.checkResult(wrong,A,p.intent,p.base));
 }
 await assert.rejects(()=>back.resolve(d.id,C.clone(shown),'keep-rejected'),/Original displayed/);
 await assert.rejects(()=>back.resolve(d.id,shown,'confirm'),/definitive/);
 await assert.rejects(()=>back.localOnly(d.id),/Prepared Sukkiri request/);
 f.storage.fail=true;await assert.rejects(()=>back.resolve(d.id,shown,'keep-rejected'),/quota/);f.storage.fail=false;
 assert.equal(f.storage.getItem(back.storageKey),raw);assert.deepEqual((await back.state()).drafts[0],p);
 const closed=await back.resolve(d.id,shown,'keep-rejected');
 assert.deepEqual(closed.history.at(-1),{draft:p,resolution:'rejected-local-only',rejection:shown.result});
 assert.deepEqual(closed.local,next);assert.deepEqual(closed.drafts,[]);
 assert.deepEqual(await f.writer().state(),closed);assert.deepEqual(f.privateStore.data.get(A),privateRecord);
 assert.equal(f.privateStore.writes,privateWrites);assert.deepEqual(f.server.state(),rejected);
 const calls=writes(f);assert.ok(calls.every(x=>x.args.p_request_id===p.intent.requestId&&C.same(x.args.p_change,p.intent.change)));
 // Re-stage only by explicit local action. This does not imply capacity
 // was freed or authorize automatic retry of the rejected UUID.
 const n=await back.stageItem('cycles','sk_c1',closed.local);
 await assert.rejects(()=>back.prepare(n.id),/Review current/);
 const fresh=await prepare(back,n);assert.notEqual(fresh.intent.requestId,p.intent.requestId);
 assert.equal(writes(f).length,calls.length);assert.deepEqual((await back.state()).history.at(-1),closed.history.at(-1));
});
test('R1R-CAP-B capacity refusal of scalar conversion keeps the live scalar and exact rejected request, never adopts an inventory',async()=>{
 const f=fixture(),w=f.writer(),v=local();await w.capture(v,v);
 const original=f.server.legacy(A,scalar,put(project(v).garbage));
 const d=await w.prepareMigration(await w.inventory('garbage'));
 const before=f.server.state();
 f.server.rejectNextWrite('collection_capacity');f.server.loseNextReply();
 await assert.rejects(()=>w.run(d.id),/not confirmed/);
 const cold=f.writer(),proof=await cold.run(d.id);
 assert.equal(proof.result.status,'rejected');assert.equal(proof.result.replayed,true);assert.equal(proof.result.rejection_code,'collection_capacity');
 assert.equal(proof.currentInventory,null);assert.deepEqual(f.server.snapshot(A,scalar),original);
 assert.deepEqual(f.server.state().rows,before.rows);assert.deepEqual(f.server.state().receipts,before.receipts);assert.equal(f.server.state().seq,before.seq);
 const closed=await cold.resolve(d.id,proof,'keep-rejected');
 assert.deepEqual(closed.local,v);assert.deepEqual(closed.history.at(-1).draft,d);assert.deepEqual(closed.history.at(-1).rejection,proof.result);
});
test('R1R-CAP-B capacity refusal of guarded deletion preserves attempted guard, original live rule and private removal',async()=>{
 const {f,w,original,publish}=await heldFixture();await publish();
 const p=await prepare(w,original),localBefore=(await w.state()).local,before=f.server.state();
 f.server.rejectNextWrite('collection_capacity');f.server.loseNextReply();
 await assert.rejects(()=>w.run(original.id),/not confirmed/);
 const cold=f.writer(),pending=(await cold.state()).drafts.find(x=>x.id===original.id);
 assert.equal(pending.release.attempted,true);assert.deepEqual(pending.intent,p.intent);
 const proof=await cold.run(original.id);assert.equal(proof.result.replayed,true);assert.equal(proof.result.rejection_code,'collection_capacity');
 await assert.rejects(()=>cold.resolve(original.id,proof,'review-removal-again'),/Review the original rejected removal/);
 assert.deepEqual(f.server.state().rows,before.rows);assert.equal(f.server.state().seq,before.seq);assert.deepEqual(f.server.state().receipts,before.receipts);
 const closed=await cold.resolve(original.id,proof,'keep-rejected');
 assert.deepEqual(closed.local,localBefore);assert.deepEqual(closed.history.at(-1).draft,pending);assert.deepEqual(closed.history.at(-1).rejection,proof.result);
});
