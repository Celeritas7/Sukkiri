const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../staging/sukkiri-writer.js'),R=require('../staging/calendar-collection-cache.js'),M=require('../staging/synthetic-sdk.js'),Adapter=require('../staging/sukkiri-adapter.js');
const {A,B}=M,hex=n=>n.toString(16).padStart(32,'0'),stamp='2026-11-29T00:00:00Z';
const rule={id:'g1',label:'燃えるごみ',short:'燃',icon:'flame',color:'#123456',days:[1,4],weeks:[],extra:{keep:true}};
const target=(path,key='')=>({doc:'calapp_sukkiri',app:'cal',path,key});
function row(path,key,value,seq,deleted=false,owner=A){
 const t=target(path,key);
 return {protocol:'calendar.shared.v1',owner,target:t,revision:hex(seq),record:{user_id:owner,doc:t.doc,path,item_key:key,owner_app:t.app,value:C.clone(value),seq,updated_by:'cal',deleted_at:deleted?stamp:null,updated_at:stamp}};
}
function collection(path,status,records=[],owner=A){
 const max=records.length?Math.max(...records.map(s=>s.record.seq)):null;
 return {protocol:R.protocol,owner,consumer:'sukkiri',source_app:'cal',doc:'calapp_sukkiri',path,status,revision:max===null?null:hex(max),max_seq:max,records:C.clone(records)};
}
const scalar=(path,v,seq)=>collection(path,'scalar',[row(path,'',v,seq)]);
const deleted=(path,v,seq)=>collection(path,'deleted',[row(path,'',v,seq,true)]);
const memory=()=>{const data=new Map();return {data,fail:false,getItem:k=>data.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota exceeded');data.set(k,String(v));}};};
function locks(){const q=new Map();return {request(k,{signal},fn){const p=(q.get(k)||Promise.resolve()).catch(()=>{}).then(()=>{if(signal.aborted)throw Error('Account aborted');return fn();});q.set(k,p);return p;}};}
function fixture(){
 let owner=A,scope;const storage=memory(),l=locks(),responses=new Map(),calls=[],accounts=C.createAccounts(()=>owner);
 const bind=o=>{owner=o;scope=accounts.bind(o);return scope;};bind(A);
 const rpc=(s,n,a)=>{calls.push({owner:s.owner,name:n,args:C.clone(a)});const v=responses.get(s.owner+':'+a.p_path);return typeof v==='function'?v():Promise.resolve(v||{data:collection(a.p_path,'absent',[],s.owner),error:null});};
 const controller=(s=scope,lk=l)=>R.create({scope:s,storage,locks:lk,client:{rpc:(n,a)=>rpc(s,n,a)}});
 const reply=(path,v,o=A)=>responses.set(o+':'+path,{data:C.clone(v),error:null});
 const fail=(path,o=A)=>responses.set(o+':'+path,{data:null,error:{code:'NETWORK'}});
 const hub=()=>{const s=scope,sb={
  auth:{getSession:async()=>({data:{session:{user:{id:owner,is_anonymous:false},access_token:'token-'+owner}},error:null})},
  rpc:(name,args)=>{let headers={},signal;return {setHeader(k,v){headers[k]=v;return this;},abortSignal(v){signal=v;return this;},then(yes,no){return Promise.resolve().then(()=>{
   assert.equal(headers.Authorization,'Bearer token-'+s.owner);if(signal.aborted)throw Error('Account aborted');return rpc(s,name,args);
  }).then(yes,no);}};},from(){throw Error('Legacy grouped view must not be used');}
 };
 return Adapter.SukkiriHub(sb,{scope:s,storage,locks:l,privateStore:{get:async()=>null,put:async()=>{throw Error('Unexpected private write');}},project:()=>({cycles:[],garbage:[]})});};
 return {storage,l,calls,responses,bind,scope:()=>scope,controller,reply,fail,hub};
}
test('N5R-D1 exact practical scalars, explicit tombstones, false/empty values, and live legacy null garbage',()=>{
 for(const [path,v] of [['away',[]],['done',{}],['overrides',{'sk_c1|2026-11-29':'skip'}],['block',{urg:false}],['show',false],['wm',true],['garbage',[rule]]]){
  const a=collection(path,'absent'),b=scalar(path,v,1),d=deleted(path,v,2);
  assert.equal(R.project(R.check(a,A,path)),null);assert.deepEqual(R.project(R.check(b,A,path)),v);
  assert.equal(R.project(R.check(d,A,path)),null);
 }
 assert.deepEqual(R.project(R.check(scalar('garbage',null,3),A,'garbage')),[]);
 assert.deepEqual(R.project(R.check(scalar('garbage',[],3),A,'garbage')),[]);
 assert.throws(()=>R.project(R.check(scalar('away',null,3),A,'away')),/not safe/);
 const v=collection('garbage','items',[row('garbage','',[rule],5,true),row('garbage','g1',rule,4)]);
 assert.deepEqual(R.project(R.check(v,A,'garbage')),[rule]);
});
test('N5R-D1 owner legacy v1 cache is preserved, only exact newer or equal consistent evidence may supersede',async()=>{
 const f=fixture(),r=f.controller(),raw=C.canonical({owner:A,paths:{away:{seq:7,value:['2026-12-01']},show:{seq:5,value:false},wm:{seq:2,value:'wrong'}}});
 f.storage.setItem(r.legacyKey,raw);
 let state=r.current();assert.deepEqual(state.values,{away:['2026-12-01'],show:false});assert.equal(state.details.away.status,'legacy');
 assert.match(state.details.wm.note,/legacy cache held/);
 for(const v of [scalar('away',[],6),scalar('away',[],7),deleted('away',[],7),collection('away','absent')]){
  f.reply('away',v);assert.deepEqual((await r.refresh('away')).values.away,['2026-12-01']);assert.equal(f.storage.getItem(r.key('away')),null);
 }
 f.reply('show',scalar('show',false,5));state=await r.refresh('show');assert.equal(state.values.show,false);assert.equal(state.details.show.status,'scalar');
 f.reply('away',deleted('away',['2026-12-01'],8));state=await r.refresh('away');assert.equal(Object.hasOwn(state.values,'away'),false);assert.equal(state.details.away.status,'deleted');
 f.reply('wm',scalar('wm',true,9));assert.equal((await r.refresh('wm')).values.wm,true);
 assert.equal(f.storage.getItem(r.legacyKey),raw);const cold=f.controller().current();assert.equal(Object.hasOwn(cold.values,'away'),false);assert.equal(cold.details.away.status,'deleted');
 assert.equal(cold.values.show,false);
});
test('N5R-D1 path isolation: held transport does not block other paths or change the writer journal',async()=>{
 const f=fixture(),hub=f.hub(),before=C.canonical(await hub.writer.state()),seen=[];
 f.reply('show',scalar('show',false,2));f.reply('garbage',scalar('garbage',[rule],3));f.fail('done');
 let release,started,visible;const begun=new Promise(r=>started=r),held=new Promise(r=>release=r),ready=new Promise(r=>visible=r);
 f.responses.set(A+':away',async()=>{started();await held;return {data:scalar('away',['2026-12-01'],4),error:null};});
 const pull=hub.pullCalendar(s=>{seen.push(C.clone(s));if(s.values.show===false&&s.values.garbage?.length)visible();});
 await begun;await ready;assert.equal(hub.calendarCache().show,false);assert.deepEqual(hub.calendarCache().garbage,[rule]);assert.equal(Object.hasOwn(hub.calendarCache(),'away'),false);
 assert.match(hub.calendarState().details.done.note,/held/);
 assert.equal(C.canonical(await hub.writer.state()),before);release();const result=await pull;
 assert.deepEqual(result.away,['2026-12-01']);assert.equal(seen.at(-1).values.show,false);
 assert.equal(f.calls.length,7);assert.ok(f.calls.every(x=>x.name==='ga_calendar_collection_read'&&x.args.p_consumer==='sukkiri'));
});
test('N5R-D1 tombstone overlay removal survives failed reads, reload, physical absence and another account',async()=>{
 const f=fixture(),r=f.controller();f.reply('away',scalar('away',['2026-12-01'],1));f.reply('show',scalar('show',false,2));
 await r.refresh('away');await r.refresh('show');
 f.reply('away',deleted('away',['2026-12-01'],3));await r.refresh('away');const raw=f.storage.getItem(r.key('away'));
 for(const v of [collection('away','absent'),scalar('away',['2026-12-01'],1)]){
  f.reply('away',v);assert.equal(Object.hasOwn((await r.refresh('away')).values,'away'),false);
 }
 f.fail('away');await r.refresh('away');let cold=f.controller().current();
 assert.deepEqual(cold.values,{show:false});assert.equal(cold.details.away.status,'deleted');assert.equal(f.storage.getItem(r.key('away')),raw);
 f.bind(B);const b=f.controller();assert.deepEqual(b.current().values,{});
 f.reply('away',collection('away','scalar',[row('away','',['2026-12-02'],4,false,B)],B),B);assert.deepEqual((await b.refresh('away')).values.away,['2026-12-02']);
 f.bind(A);cold=f.controller().current();assert.deepEqual(cold.values,{show:false});assert.equal(cold.details.away.status,'deleted');
});
test('N5R-D1 mixed and unreviewed structures, invalid dates/maps, malformed identities and unsafe garbage remain held',async()=>{
 const f=fixture(),r=f.controller();f.reply('away',scalar('away',['2026-11-29'],1));f.reply('garbage',scalar('garbage',[rule],2));
 await r.refresh('away');await r.refresh('garbage');const raw=f.storage.getItem(r.key('garbage'));
 const bad=[
  collection('garbage','mixed',[row('garbage','',[rule],3),row('garbage','g1',rule,2,true)]),
  scalar('garbage',[{...rule,icon:'constructor'}],4),scalar('garbage',[{...rule,color:'red;display:none'}],4),
  scalar('garbage',[rule,rule],4),collection('garbage','items',[row('garbage','other',rule,4)]),
  {...scalar('garbage',[rule],4),owner:B},{...scalar('garbage',[rule],4),source_app:'sukkiri'},
  {...scalar('garbage',[rule],4),status:'deleted'}, {...scalar('garbage',[rule],4),max_seq:9},
  collection('garbage','items',[row('garbage','g1',rule,4),row('garbage','g1',rule,5)])
 ];
 for(const v of bad){f.reply('garbage',v);const result=await r.refresh('garbage');assert.deepEqual(result.values.garbage,[rule]);assert.match(result.details.garbage.note,/held/);assert.equal(f.storage.getItem(r.key('garbage')),raw);}
 f.reply('away',scalar('away',['2026-02-30'],7));assert.deepEqual((await r.refresh('away')).values.away,['2026-11-29']);
 f.reply('away',collection('away','unreviewed',[row('away','bad',[],8)]));assert.deepEqual((await r.refresh('away')).values.away,['2026-11-29']);
 f.reply('overrides',scalar('overrides',{one:'invalid'},9));assert.equal(Object.hasOwn((await r.refresh('overrides')).values,'overrides'),false);
 f.reply('done',scalar('done',{one:'true'},10));assert.equal(Object.hasOwn((await r.refresh('done')).values,'done'),false);
 assert.equal(f.storage.getItem(r.key('garbage')),raw);
});
test('N5R-D1 retained rows and versions prevent per-item regression, purge and same-sequence substitution across tabs',async()=>{
 const f=fixture(),a=f.controller(),b=f.controller(),one=row('garbage','g1',rule,1),two=row('garbage','g2',{...rule,id:'g2'},2);
 const old=collection('garbage','items',[one,two]);f.reply('garbage',old);await a.refresh('garbage');assert.deepEqual(b.current().values.garbage,[rule,two.record.value]);
 const newer=collection('garbage','items',[row('garbage','g1',rule,3,true),two]);f.reply('garbage',newer);await b.refresh('garbage');const raw=f.storage.getItem(a.key('garbage'));
 for(const v of [old,collection('garbage','items',[row('garbage','g2',two.record.value,4)]),
  collection('garbage','items',[row('garbage','g1',{...rule,label:'same clock'},3,true),two]),
  collection('garbage','items',[one,row('garbage','g2',two.record.value,5)]),
  collection('garbage','items',[...newer.records,row('garbage','g3',{...rule,id:'g3'},1)])]){
  f.reply('garbage',v);assert.deepEqual((await a.refresh('garbage')).values.garbage,[two.record.value]);assert.equal(f.storage.getItem(a.key('garbage')),raw);
 }
});
test('N5R-D1 storage refusal, corrupt new slot, byte bounds and missing Web Locks preserve original bytes',async()=>{
 const f=fixture(),a=f.controller(),legacy=C.canonical({owner:A,paths:{away:{seq:1,value:['2026-12-01']}}});f.storage.setItem(a.legacyKey,legacy);
 f.reply('away',scalar('away',['2026-12-01'],1));await a.refresh('away');const raw=f.storage.getItem(a.key('away'));
 f.reply('away',deleted('away',['2026-12-01'],2));f.storage.fail=true;assert.deepEqual((await a.refresh('away')).values.away,['2026-12-01']);f.storage.fail=false;
 assert.equal(f.storage.getItem(a.key('away')),raw);const unlocked=f.controller(f.scope(),{});assert.deepEqual((await unlocked.refresh('away')).values.away,['2026-12-01']);
 f.reply('done',scalar('done',{['日'.repeat(810000)]:true},3));
 const bounded=await a.refresh('done');assert.match(bounded.details.done.note,/local cache limit/);assert.equal(f.storage.getItem(a.key('done')),null);
 f.storage.setItem(a.key('away'),'{corrupt');
 const held=await a.refresh('away');assert.deepEqual(held.values.away,['2026-12-01']);assert.match(held.details.away.note,/cache held/);
 assert.equal(f.storage.getItem(a.key('away')),'{corrupt');
 const cold=f.controller().current();assert.equal(Object.hasOwn(cold.values,'away'),false);assert.match(cold.details.away.note,/cache held/);
 f.reply('show',scalar('show',false,4));assert.equal((await a.refresh('show')).values.show,false);
 assert.equal(f.storage.getItem(a.legacyKey),legacy);assert.equal(f.storage.getItem(a.key('away')),'{corrupt');
});
test('N5R-D1 delayed account scope cannot commit or render after A-B-A; fresh owner cache remains independent',async()=>{
 const f=fixture(),a=f.controller();f.reply('away',scalar('away',['2026-12-01'],1));await a.refresh('away');
 let release,started;const begun=new Promise(r=>started=r),held=new Promise(r=>release=r);
 f.responses.set(A+':away',async()=>{started();await held;return {data:deleted('away',['2026-12-01'],3),error:null};});
 const pending=a.refresh('away');await begun;
 f.reply('wm',scalar('wm',false,2));assert.equal((await a.refresh('wm')).values.wm,false);
 const raw=f.storage.getItem(a.key('away'));f.bind(B);const b=f.controller();assert.deepEqual(b.current().values,{});
 f.reply('away',collection('away','scalar',[row('away','',['2026-12-02'],4,false,B)],B),B);await b.refresh('away');
 f.bind(A);const back=f.controller();assert.deepEqual(back.current().values,{away:['2026-12-01'],wm:false});
 release();await assert.rejects(pending,/account changed/);assert.equal(f.storage.getItem(back.key('away')),raw);
});


test('R1R-CAP-B complete 1024 retained rows confirm; 1025 or candidate-35 read refusal preserves every tombstone and prior slot',async()=>{
 const f=fixture(),r=f.controller(),rows=Array.from({length:1023},(_,i)=>{
  const id='historic_'+String(i).padStart(4,'0');return row('garbage',id,{...rule,id},i+1,true);
 });
 rows.push(row('garbage','z_live',{...rule,id:'z_live'},1024));
 const at=collection('garbage','items',rows);f.reply('garbage',at);
 const confirmed=await r.refresh('garbage');
 assert.deepEqual(confirmed.values.garbage,[rows.at(-1).record.value]);assert.equal(confirmed.details.garbage.note,'confirmed');
 const raw=f.storage.getItem(r.key('garbage'));assert.deepEqual(JSON.parse(raw).collection,at);
 const over=collection('garbage','items',[...rows,row('garbage','zz_extra',{...rule,id:'zz_extra'},1025)]);
 f.reply('garbage',over);assert.match((await r.refresh('garbage')).details.garbage.note,/held:.*retained-row capacity/);
 assert.equal(f.storage.getItem(r.key('garbage')),raw);
 f.responses.set(A+':garbage',{data:null,error:{code:'22023',message:'calendar collection exceeds review limit'}});
 const held=await r.refresh('garbage');assert.match(held.details.garbage.note,/held:.*reviewed server capacity/);
 assert.deepEqual(held.values.garbage,confirmed.values.garbage);
 assert.equal(f.storage.getItem(r.key('garbage')),raw);assert.deepEqual(f.controller().current().values.garbage,confirmed.values.garbage);
 f.responses.set(A+':garbage',{data:null,error:{code:'22023',message:'different input error'}});
 assert.match((await r.refresh('garbage')).details.garbage.note,/held:.*unavailable/);
 assert.equal(f.storage.getItem(r.key('garbage')),raw);
});
test('R1R-CAP-B full canonical slot byte bound is inclusive and UTF-8, never a truncated projection',async()=>{
 // Synthetic response defense only: real candidate 35 additionally
 // enforces the independent raw row and snapshot envelope bounds.
 const f=fixture(),r=f.controller(),bytes=s=>new TextEncoder().encode(s).length;
 const slot=v=>C.canonical({version:1,owner:A,path:'done',collection:v});
 const prefix='日本語';
 const n=2400000-bytes(slot(scalar('done',{[prefix]:true},1)));assert.ok(n>0);
 const at=scalar('done',{[prefix+'x'.repeat(n)]:true},1);
 assert.equal(bytes(slot(at)),2400000);assert.ok(slot(at).length<2400000);
 f.reply('done',at);const confirmed=await r.refresh('done');assert.equal(confirmed.details.done.note,'confirmed');
 const raw=f.storage.getItem(r.key('done'));assert.equal(raw,slot(at));
 const over=scalar('done',{[prefix+'x'.repeat(n+1)]:true},2);
 assert.equal(bytes(slot(over)),2400001);f.reply('done',over);
 const held=await r.refresh('done');assert.match(held.details.done.note,/held:.*local cache limit/);
 assert.equal(f.storage.getItem(r.key('done')),raw);
 assert.deepEqual(held.values.done,confirmed.values.done);
 assert.deepEqual(f.controller().current().values.done,confirmed.values.done);
});
