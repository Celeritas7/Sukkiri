import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../.n5c-stage/',import.meta.url));
const out=fileURLToPath(new URL('../n5c-shots/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const f=path.resolve(root,'.'+new URL(req.url,'http://127.0.0.1').pathname);
  const file=f===path.resolve(root)?path.join(root,'index.html'):f;
  if(!file.startsWith(root)||!types[path.extname(file)])throw Error('outside preview');
  const body=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]});res.end(body);
 }catch(e){res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();
await mkdir(out,{recursive:true});
const action=(p,n,id)=>p.locator('[data-action="'+n+'"]'+(id===undefined?'':'[data-item="'+id+'"]'));
const state=p=>p.evaluate(()=>SkN5CPreview.writer.state());
const writes=p=>p.evaluate(()=>SkN5CPreview.fixture.calls().filter(x=>x.name==='ga_calendar_shared_write'));
const idle=p=>p.waitForFunction(()=>!!SkN5CPreview.app&&!SkN5CPreview.context.initializing&&!SkN5CPreview.context.busy&&!SkN5CPreview.context.flight&&!SkN5CPreview.context.recoveryFlight);
const click=async(p,n,id)=>{await action(p,n,id).click();await idle(p);if(n==='pull')await p.waitForFunction(()=>!SkN5CPreview.context.readFlight);};
async function prepare(p,id){await click(p,'review-draft',id);await click(p,'prepare-reviewed',id);}
async function pageFor(ctx,width,entry='index.html'){
 const p=await ctx.newPage();await p.setViewportSize({width,height:844});
 await p.clock.setFixedTime(new Date('2026-11-29T03:00:00Z'));
 const errors=[],external=[],consoleErrors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});p.on('dialog',d=>d.accept());
 await p.route('**/*',r=>{if(new URL(r.request().url()).origin===base)return r.continue();external.push(r.request().url());return r.abort();});
 await p.goto(base+'/'+entry,{waitUntil:'load'});await p.waitForFunction(()=>typeof SkN5CPreview==='object');await idle(p);
 return {p,errors,external,consoleErrors};
}
try{
 const ctx=await browser.newContext({serviceWorkers:'block'}),{p,errors,external}=await pageFor(ctx,360);
 await p.evaluate(()=>{
  localStorage.setItem('sukkiri_v1','{"private":"legacy original"}');
  localStorage.setItem('calapp_sukkiri','{"shared":"legacy original"}');
  localStorage.setItem('akatsuki_seen_sukkiri','legacy hash cache');
 });
 // Guest uses the real callback but cannot prepare any request or adopt legacy data.
 await click(p,'weekend','c1');assert.equal(await p.evaluate(()=>SkN5CPreview.writer),null);
 assert.equal((await writes(p)).length,0);
 await p.locator('#sign-a').click();await idle(p);
 const ids=await p.evaluate(()=>({A:SkN5CPreview.fixture.A,B:SkN5CPreview.fixture.B}));
 await p.evaluate(()=>{
  const P=SkN5CPreview,F=P.fixture,app=P.app,C=SkN5C;
  const value=C.projection(app.state,c=>app.dkey(app.dueAt(c).getTime()),app.CAL_COL).cycles.find(v=>v.id==='sk_c1');
  F.legacy(F.A,C.target('cycles','sk_sk_c1'),{op:'put',value:{...value,extra:{keep:'legacy'}}});
  F.legacy(F.A,{doc:'calapp_sukkiri',app:'cal',path:'away',key:''},{op:'put',value:['2026-12-01']});
  F.legacy(F.A,{doc:'calapp_sukkiri',app:'sukkiri',path:'away',key:'foreign'},{op:'put',value:[]});
 });
 await click(p,'force');assert.equal((await state(p)).drafts.length,0);assert.equal((await writes(p)).length,0);
 await click(p,'pull');assert.deepEqual(await p.evaluate(()=>SkN5CPreview.app.awayDays()),['2026-12-01']);
 await click(p,'weekend','c1');let d=(await state(p)).drafts[0];assert.equal(d.itemId,'sk_c1');
 assert.equal(d.desired.value.kind,'home');assert.equal(d.desired.value.wk,false);
 assert.equal(Object.hasOwn(d.desired.value,'last'),false);assert.equal((await writes(p)).length,0);
 await prepare(p,d.id);const original=(await state(p)).drafts[0].intent;
 assert.equal(original.target.key,'sk_sk_c1');assert.deepEqual(original.change.value.extra,{keep:'legacy'});
 await p.evaluate(()=>SkN5CPreview.fixture.loseNextReply());await click(p,'send',d.id);
 assert.match(await p.locator('#status').textContent(),/not confirmed/);
 assert.equal(Object.keys(await p.evaluate(()=>SkN5CPreview.fixture.state().receipts)).length,1);
 await p.reload({waitUntil:'load'});await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(p);
 d=(await state(p)).drafts[0];assert.deepEqual(d.intent,original);
 await click(p,'send',d.id);await click(p,'confirm',d.id);
 assert.equal((await state(p)).drafts.length,0);assert.equal((await writes(p))[0].args.p_request_id,original.requestId);
 assert.deepEqual(await p.evaluate(()=>SkN5CPreview.app.awayDays()),['2026-12-01']);
 // A real local garbage control creates a draft but a live legacy scalar holds writes.
 await p.evaluate(()=>{
  const P=SkN5CPreview,F=P.fixture,app=P.app,C=SkN5C;
  const values=C.projection(app.state,c=>app.dkey(app.dueAt(c).getTime()),app.CAL_COL).garbage;
  F.legacy(F.A,C.target('garbage',''),{op:'put',value:values});
 });
 await click(p,'garbage-day','g1:1');let gd=(await state(p)).drafts.find(x=>x.path==='garbage');assert.ok(gd);
 await click(p,'review-draft',gd.id);assert.match(await p.locator('#status').textContent(),/Live legacy garbage/);
 await click(p,'force');await click(p,'migrate');
 const m=(await state(p)).drafts.find(x=>x.desired.op==='migrate_garbage'),mIntent=m.intent;
 const beforePrivate=(await state(p)).local;
 await p.evaluate(()=>SkN5CPreview.fixture.loseNextReply());await click(p,'send',m.id);
 await p.evaluate(()=>{
  const F=SkN5CPreview.fixture,t=SkN5C.target('garbage','g1'),v=F.snapshot(F.A,t).record.value;
  F.legacy(F.A,t,{op:'put',value:{...v,label:'New remote after conversion'}});
 });
 await p.reload({waitUntil:'load'});await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(p);
 assert.deepEqual((await state(p)).drafts.find(x=>x.id===m.id).intent,mIntent);
 await click(p,'send',m.id);
 const result=await p.evaluate(id=>SkN5CPreview.context.results.get(id),m.id);
 assert.equal(result.result.replayed,true);assert.ok(result.result.current.record.deleted_at);assert.equal(result.result.applied_items.length,5);
 assert.equal(result.currentInventory.records.find(x=>x.target.key==='g1').record.value.label,'New remote after conversion');
 await click(p,'confirm',m.id);assert.deepEqual((await state(p)).local,beforePrivate);
 // Ordinary per-item review after conversion uses its actual current version.
 await prepare(p,gd.id);await click(p,'send',gd.id);await click(p,'confirm',gd.id);
 assert.equal((await state(p)).drafts.length,0);
 // Actual completion handler keeps points/log private and projects only the due date.
 const prior=(await state(p)).local.points;
 await click(p,'done','c2');const done=(await state(p)).drafts.find(x=>x.itemId==='sk_c2');assert.ok(done);
 assert.equal((await state(p)).local.points,prior+10);assert.equal(Object.hasOwn(done.desired.value,'points'),false);
 await prepare(p,done.id);const pending=(await state(p)).drafts.find(x=>x.id===done.id).intent;
 await p.evaluate(()=>{window.n5cHeld=SkN5CPreview.fixture.holdNextWrite();});
 await action(p,'send',done.id).click();await p.evaluate(()=>window.n5cHeld.begun);
 await p.locator('#sign-b').click();await idle(p);await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.B);await idle(p);
 assert.equal((await state(p)).drafts.length,0);assert.deepEqual(await p.evaluate(()=>SkN5CPreview.app.awayDays()),[]);
 await p.evaluate(()=>window.n5cHeld.release());
 await p.locator('#sign-a').click();await idle(p);await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(p);
 assert.deepEqual((await state(p)).drafts.find(x=>x.id===done.id).intent,pending);
 await click(p,'send',done.id);await click(p,'confirm',done.id);
 // Separate tabs cannot replace a newer private state or silently adopt it.
 const other=await pageFor(ctx,1280),q=other.p;await q.locator('#sign-a').click();await idle(q);
 await click(p,'weekend','c3');await click(q,'weekend','c4');
 assert.match(await q.locator('#status').textContent(),/Another tab changed/);
 assert.equal(await q.evaluate(()=>SkN5CPreview.context.unsaved.length),1);
 assert.ok((await state(p)).drafts.some(x=>x.itemId==='sk_c3'));assert.equal((await state(p)).drafts.some(x=>x.itemId==='sk_c4'),false);
 assert.deepEqual(await p.evaluate(()=>['sukkiri_v1','calapp_sukkiri','akatsuki_seen_sukkiri'].map(k=>localStorage.getItem(k))),['{"private":"legacy original"}','{"shared":"legacy original"}','legacy hash cache']);
 for(const [pg,w] of [[p,360],[q,1280]]){
  assert.equal(await pg.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  await pg.screenshot({path:path.join(out,'n5c-'+w+'.png'),fullPage:false});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(other.errors,[]);assert.deepEqual(external,[]);assert.deepEqual(other.external,[]);
 console.log('PASS N5C copied Sukkiri callbacks: force review, completion, garbage migration/replay, A-B-A, stale tabs, 360/1280 px, no page errors or external requests');
 await ctx.close();
 // N5R-D1: same-owner legacy read-cache continuity and exact collection
 // evidence. No private/cloud backup or actual hosted requests.
 const readCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const left=await pageFor(readCtx,360),x=left.p;
  const info=await x.evaluate(()=>{
   const P=SkN5CPreview,F=P.fixture,C=SkN5C,app=P.app,T=(path,key='')=>({doc:C.doc,app:'cal',path,key});
   const day=app.dkey(app.dueAt(app.state.cycles.find(c=>c.id==='c1')).getTime());
   const away=F.legacy(F.A,T('away'),{op:'put',value:[day]}),show=F.legacy(F.A,T('show'),{op:'put',value:false});
   const rule={id:'cal_g1',label:'Calendar fallback 日本語',short:'CAL',icon:'trash',color:'#123456',days:[0,1,2,3,4,5,6],weeks:[]};
   const garbage=F.legacy(F.A,T('garbage'),{op:'put',value:[rule]});
   const legacy=C.canonical({owner:F.A,paths:{away:{seq:away.record.seq,value:[day]},show:{seq:show.record.seq,value:false},garbage:{seq:garbage.record.seq,value:[rule]}}});
   localStorage.setItem('sk-n5c-calendar-read-v1:'+F.A,legacy);localStorage.setItem('calapp_sukkiri','legacy unscoped original');
   F.offline(true);return {day,legacy,rule};
  });
  await x.locator('#sign-a').click();await idle(x);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[info.day]);
  assert.match(await x.locator('[data-calendar-path="away"]').textContent(),/legacy/);
  assert.ok((await x.locator('#calendar-effective').textContent()).includes('Clothes wash'));
  assert.equal(await x.evaluate(()=>SkN5CPreview.context.calendar.show),false);
  // A real local save makes the Sukkiri rules unscheduled; read fallback
  // must remain a projection, not become a shared or private rule.
  await x.evaluate(async()=>{const a=SkN5CPreview.app;await a.save({garbage:a.state.garbage.map(g=>({...g,days:[]}))});});
  await idle(x);assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.gcats()),[info.rule]);
  const journal=await state(x);assert.equal(journal.drafts.length,5);assert.ok(journal.drafts.every(d=>d.path==='garbage'&&d.hold&&!d.intent));
  await click(x,'pull');assert.match(await x.locator('[data-calendar-path="away"]').textContent(),/held/);
  await x.evaluate(()=>SkN5CPreview.fixture.offline(false));await click(x,'pull');
  assert.match(await x.locator('[data-calendar-path="away"]').textContent(),/scalar.*confirmed/);
  assert.deepEqual(await state(x),journal);
  const awayKey='sk-n5r-d1-calendar-v1:'+ids.A+':away',garbageKey='sk-n5r-d1-calendar-v1:'+ids.A+':garbage';
  const stored=await x.evaluate(k=>[localStorage.getItem(k.a),localStorage.getItem(k.g)],{a:awayKey,g:garbageKey});
  assert.ok(stored.every(Boolean));
  await x.evaluate(()=>SkN5CPreview.fixture.offline(true));await x.reload({waitUntil:'load'});await x.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(x);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[info.day]);assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.gcats()),[info.rule]);
  assert.deepEqual(await state(x),journal);
  await x.locator('#sign-b').click();await idle(x);assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[]);assert.equal(await x.evaluate(()=>Object.hasOwn(SkN5CPreview.context.calendar,'show')),false);
  await x.locator('#sign-a').click();await idle(x);assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[info.day]);
  // Hold a read for an explicit away tombstone; all other paths and
  // the user's focused input remain usable while that transport waits.
  await x.locator('#cycle-name').fill('Unsubmitted private input');
  await x.evaluate(()=>{
   const P=SkN5CPreview,F=P.fixture,T=(path,key='')=>({doc:'calapp_sukkiri',app:'cal',path,key});
   F.offline(false);F.legacy(F.A,T('away'),{op:'remove'});
   F.legacy(F.A,T('show'),{op:'put',value:true});
   const old=F.collection(F.A,'garbage').records[0].record.value;
   F.legacy(F.A,T('garbage'),{op:'put',value:[{...old[0],label:'Updated Calendar fallback'}]});
   F.overrideCollection(F.A,'done',{data:null,error:{code:'NETWORK'}});
   window.n5rdHeld=F.holdNextRemote('away');window.n5rdPull=P.app.pullCalAway();
  });
  await x.evaluate(()=>window.n5rdHeld.begun);
  await x.waitForFunction(()=>SkN5CPreview.context.calendar.show===true&&SkN5CPreview.app.gcats().some(g=>g.label==='Updated Calendar fallback')&&SkN5CPreview.context.calendarDetails.done.note.includes('held'));
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[info.day]);
  assert.equal(await x.locator('#cycle-name').inputValue(),'Unsubmitted private input');
  assert.ok((await x.locator('#calendar-effective').textContent()).includes('Updated Calendar fallback'));
  assert.deepEqual(await state(x),journal);
  await x.evaluate(()=>window.n5rdHeld.release());await x.evaluate(()=>window.n5rdPull);
  await x.waitForFunction(()=>SkN5CPreview.context.calendarDetails.away.status==='deleted'&&!SkN5CPreview.context.readFlight);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[]);
  assert.equal(await x.locator('#calendar-effective > p').first().textContent(),'Away-day clashes: 0');
  assert.equal(await x.locator('#cycle-name').inputValue(),'Unsubmitted private input');
  const deletionBytes=await x.evaluate(k=>localStorage.getItem(k),awayKey);
  // A late response from the original A epoch cannot resurrect the
  // away overlay after B and a new A session have bound.
  await x.evaluate(day=>{
   const P=SkN5CPreview,F=P.fixture,t={doc:'calapp_sukkiri',app:'cal',path:'away',key:''};
   F.legacy(F.A,t,{op:'put',value:[day]});
   window.n5rdOld=F.holdNextRemote('away');window.n5rdOldPull=P.app.pullCalAway();
  },info.day);
  await x.evaluate(()=>window.n5rdOld.begun);
  await x.locator('#sign-b').click();await idle(x);assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[]);
  await x.locator('#sign-a').click();await idle(x);await x.evaluate(()=>window.n5rdOld.release());await x.evaluate(()=>window.n5rdOldPull);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[]);
  assert.equal(await x.evaluate(k=>localStorage.getItem(k),awayKey),deletionBytes);
  // Physical purge and mixed garbage preserve confirmed evidence.
  await x.evaluate(()=>{
   const F=SkN5CPreview.fixture,T=(path,key='')=>({doc:'calapp_sukkiri',app:'cal',path,key});
   F.purge(F.A,T('away'));
   const v=F.collection(F.A,'garbage').records[0].record.value[0];F.legacy(F.A,T('garbage','cal_g1'),{op:'put',value:v});
  });
  await click(x,'pull');
  assert.match(await x.locator('[data-calendar-path="away"]').textContent(),/deleted.*absent: retained/);
  assert.match(await x.locator('[data-calendar-path="garbage"]').textContent(),/held/);
  assert.equal(await x.evaluate(()=>SkN5CPreview.app.gcats()[0].label),'Updated Calendar fallback');
  await x.evaluate(()=>{
   const F=SkN5CPreview.fixture,T=(path,key='')=>({doc:'calapp_sukkiri',app:'cal',path,key});
   F.legacy(F.A,T('garbage'),{op:'remove'});F.legacy(F.A,T('garbage','cal_g1'),{op:'remove'});
  });
  await click(x,'pull');assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.gcats()),[]);
  assert.match(await x.locator('[data-calendar-path="garbage"]').textContent(),/deleted/);
  assert.equal(await x.evaluate(()=>SkN5CPreview.context.calendar.show),true);
  // Same-owner cold reload and a second tab retain tombstones rather than
  // adopting the untouched legacy v1 cache again.
  await x.evaluate(()=>SkN5CPreview.fixture.offline(true));await x.reload({waitUntil:'load'});await x.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(x);
  const right=await pageFor(readCtx,1280),y=right.p;
  await y.evaluate(()=>{SkN5CPreview.fixture.offline(true);SkN5CPreview.bind(SkN5CPreview.fixture.A);});
  for(const page of [x,y]){
   assert.deepEqual(await page.evaluate(()=>SkN5CPreview.app.awayDays()),[]);assert.deepEqual(await page.evaluate(()=>SkN5CPreview.app.gcats()),[]);
   assert.equal(await page.evaluate(()=>SkN5CPreview.context.calendar.show),true);
   assert.deepEqual(await state(page),journal);
   assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('sk-n5c-calendar-read-v1:'+SkN5CPreview.fixture.A),localStorage.getItem('calapp_sukkiri')]),[info.legacy,'legacy unscoped original']);
   assert.equal((await writes(page)).length,0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  }
  await x.screenshot({path:path.join(out,'n5r-d1-read-mobile.png'),fullPage:false});
  await y.screenshot({path:path.join(out,'n5r-d1-read-desktop.png'),fullPage:false});
  assert.deepEqual(left.errors,[]);assert.deepEqual(right.errors,[]);assert.deepEqual(left.external,[]);assert.deepEqual(right.external,[]);
  console.log('PASS N5R-D1 legacy cache, away clash deletion, fallback overlay, independent held read, input continuity, A-B-A, cold reload, zero shared writes');
 }finally{await readCtx.close();}
 // N5R-D2: use the original garbage actions to delete the last configured
 // category, add and publish a replacement, and explicitly recover the hold.
 const heldCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const left=await pageFor(heldCtx,360),x=left.p;
  await x.locator('#sign-a').click();await idle(x);
  await x.evaluate(()=>{
   const P=SkN5CPreview,F=P.fixture,app=P.app,C=SkN5C;
   localStorage.setItem('sukkiri_v1','original unscoped private bytes');localStorage.setItem('calapp_sukkiri','original shared bytes');
   const g=C.projection(app.state,c=>app.dkey(app.dueAt(c).getTime()),app.CAL_COL).garbage.find(x=>x.id==='g1');
   F.legacy(F.A,C.target('garbage','g1'),{op:'put',value:{...g,legacyExtra:{keep:'original'}}});
  });
  const others=await x.evaluate(()=>SkN5CPreview.app.state.garbage.filter(g=>g.id!=='g1').map(g=>g.id));
  for(const id of others){
   await click(x,'delete-garbage',id);
   const draft=(await state(x)).drafts.find(d=>d.itemId===id);
   assert.equal(draft.hold,false);await click(x,'local-only',draft.id);
  }
  await click(x,'delete-garbage','g1');let original=(await state(x)).drafts.find(d=>d.itemId==='g1');
  assert.equal(original.hold,true);assert.equal(original.desired.op,'remove');assert.equal(original.intent,null);
  await click(x,'review-draft',original.id);assert.match(await x.locator('#status').textContent(),/held locally/);
  assert.equal(await action(x,'prepare-reviewed',original.id).count(),0);assert.equal((await writes(x)).length,0);
  // Add a real new category and configure a weekday.
  await x.locator('#garbage-label').fill('Replacement paper 日本語');
  await click(x,'add-garbage');
  const newId=await x.evaluate(()=>SkN5CPreview.app.state.garbage[0].id);
  assert.notEqual(newId,'g1');
  const unconfigured=(await state(x)).drafts.find(d=>d.itemId===newId);assert.equal(unconfigured.hold,true);
  await click(x,'garbage-day',newId+':5');
  const configured=(await state(x)).drafts.find(d=>d.itemId===newId&&!d.hold);
  assert.ok(configured);await click(x,'local-only',unconfigured.id);
  await click(x,'review-draft',original.id);assert.match(await x.locator('#status').textContent(),/Publish and confirm/);
  await prepare(x,configured.id);
  await click(x,'review-draft',original.id);assert.match(await x.locator('#status').textContent(),/pending garbage requests/);
  await click(x,'send',configured.id);await click(x,'confirm',configured.id);
  assert.equal((await writes(x)).length,1);
  assert.deepEqual((await state(x)).drafts.find(d=>d.id===original.id),original);
  await click(x,'review-draft',original.id);
  const card=()=>x.locator('[data-draft="'+original.id+'"]');
  let exact=(await card().locator('pre').allTextContents()).map(JSON.parse).find(v=>v.release&&v.base);
  assert.equal(exact.base.target.key,'g1');assert.deepEqual(exact.base.record.value.legacyExtra,{keep:'original'});
  assert.equal(exact.release.replacement.target.key,newId);assert.deepEqual(exact.release.localRule.days,[5]);
  await click(x,'prepare-reviewed',original.id);
  const first=(await state(x)).drafts.find(d=>d.id===original.id);
  assert.equal(first.hold,true);assert.equal(first.release.attempted,false);
  assert.equal((await writes(x)).length,1);
  // A newer remote version invalidates the unsent preparation; explicit
  // reopen retains its original UUID and does not send it.
  await x.evaluate(id=>{
   const F=SkN5CPreview.fixture,t=SkN5C.target('garbage',id),v=F.snapshot(F.A,t).record.value;
   F.legacy(F.A,t,{op:'put',value:{...v,reviewChange:'new remote metadata'}});
  },newId);
  await click(x,'send',original.id);assert.match(await x.locator('#status').textContent(),/replacement garbage category changed/);
  assert.deepEqual((await state(x)).drafts.find(d=>d.id===original.id),first);
  assert.equal((await writes(x)).length,1);
  await click(x,'reset-held-deletion',original.id);
  const reopened=await state(x);assert.deepEqual(reopened.history.at(-1).draft.intent,first.intent);
  original=reopened.drafts.find(d=>d.itemId==='g1');assert.equal(original.hold,true);assert.equal(original.intent,null);
  await prepare(x,original.id);
  const pending=(await state(x)).drafts.find(d=>d.id===original.id);assert.notEqual(pending.intent.requestId,first.intent.requestId);
  const privateBefore=(await state(x)).local;
  // Keep a screenshot of the exact review evidence and unsent request.
  await x.screenshot({path:path.join(out,'n5r-d2-held-review-mobile.png'),fullPage:true});
  await x.evaluate(()=>SkN5CPreview.fixture.loseNextReply());await click(x,'send',original.id);
  assert.match(await x.locator('#status').textContent(),/not confirmed/);
  assert.equal((await state(x)).drafts.find(d=>d.id===original.id).release.attempted,true);
  await x.locator('#sign-b').click();await idle(x);assert.equal((await state(x)).drafts.length,0);
  assert.equal(await x.locator('[data-draft="'+original.id+'"]').count(),0);
  await x.locator('#sign-a').click();await idle(x);await x.reload({waitUntil:'load'});await x.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(x);
  const retained=(await state(x)).drafts.find(d=>d.id===original.id);
  assert.deepEqual(retained.intent,pending.intent);assert.equal(retained.release.attempted,true);
  assert.equal(await action(x,'reset-held-deletion',original.id).count(),0);
  // A later remote change cannot alter the immutable retry.
  await x.evaluate(id=>{
   const F=SkN5CPreview.fixture,t=SkN5C.target('garbage',id),v=F.snapshot(F.A,t).record.value;
   F.legacy(F.A,t,{op:'put',value:{...v,days:[4],label:'Newer remote replacement'}});
  },newId);
  await click(x,'send',original.id);
  const result=await x.evaluate(id=>SkN5CPreview.context.results.get(id),original.id);
  assert.equal(result.result.replayed,true);assert.equal(result.result.request_id,pending.intent.requestId);
  assert.ok(result.result.current.record.deleted_at);assert.deepEqual(result.result.current.record.value.legacyExtra,{keep:'original'});
  const shown=(await card().locator('pre').allTextContents()).map(JSON.parse).find(v=>v.result);
  assert.deepEqual(shown,result);await click(x,'confirm',original.id);
  const closed=await state(x);assert.equal(closed.drafts.length,0);assert.deepEqual(closed.local,privateBefore);
  assert.deepEqual(closed.history.at(-1).draft.intent,pending.intent);assert.equal(closed.history.at(-1).draft.release.attempted,true);
  assert.equal(await x.evaluate(id=>SkN5CPreview.fixture.snapshot(SkN5CPreview.fixture.A,SkN5C.target('garbage',id)).record.value.label,newId),'Newer remote replacement');
  assert.equal(Object.keys(await x.evaluate(()=>SkN5CPreview.fixture.state().receipts)).length,2);
  assert.deepEqual(await x.evaluate(()=>[localStorage.getItem('sukkiri_v1'),localStorage.getItem('calapp_sukkiri')]),['original unscoped private bytes','original shared bytes']);
  const right=await pageFor(heldCtx,1280),y=right.p;await y.locator('#sign-a').click();await idle(y);
  assert.deepEqual(await state(y),closed);
  for(const page of [x,y])assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  await y.screenshot({path:path.join(out,'n5r-d2-retained-history-desktop.png'),fullPage:false});
  assert.deepEqual(left.errors,[]);assert.deepEqual(right.errors,[]);assert.deepEqual(left.external,[]);assert.deepEqual(right.external,[]);
  console.log('PASS N5R-D2 actual garbage actions, replacement confirmation, exact review, stale unsent reopen, immutable lost-reply retry, account isolation and retained private history');
 }finally{await heldCtx.close();}



 // N5R-F2: use original cycle callbacks and the actual recovery controls.
 const rejectionCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const {p:x,errors,external}=await pageFor(rejectionCtx,360);
  await x.locator('#sign-a').click();await idle(x);
  await click(x,'weekend','c1');const d=(await state(x)).drafts[0];
  await prepare(x,d.id);const original=(await state(x)).drafts[0].intent;
  await x.evaluate(()=>SkN5CPreview.fixture.failNextWrite('22023'));await click(x,'send',d.id);
  assert.match(await x.locator('#status').textContent(),/not confirmed/);
  assert.equal(await action(x,'keep-rejected',d.id).count(),0);
  await x.evaluate(()=>{SkN5CPreview.fixture.rejectNextWrite('invalid_value');SkN5CPreview.fixture.loseNextReply();});
  await click(x,'send',d.id);assert.match(await x.locator('#status').textContent(),/not confirmed/);
  await x.reload({waitUntil:'load'});await x.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(x);
  assert.deepEqual((await state(x)).drafts[0].intent,original);
  await x.evaluate(()=>SkN5CPreview.fixture.malformNextReply());await click(x,'send',d.id);
  assert.equal(await action(x,'keep-rejected',d.id).count(),0);
  await click(x,'send',d.id);assert.equal(await action(x,'keep-rejected',d.id).count(),1);
  assert.equal(await action(x,'confirm',d.id).count(),0);assert.equal(await action(x,'reapply',d.id).count(),0);
  const proof=await x.evaluate(id=>SkN5CPreview.context.results.get(id),d.id);
  assert.equal(proof.result.status,'rejected');assert.equal(proof.result.replayed,true);
  const card=x.locator('[data-draft="'+d.id+'"]');
  assert.deepEqual((await card.locator('pre').allTextContents()).map(JSON.parse).find(v=>v.result),proof);
  await x.screenshot({path:path.join(out,'n5r-f2-definitive-rejection-mobile.png'),fullPage:true});
  await click(x,'weekend','c1');const corrected=(await state(x)).drafts.find(n=>n.id!==d.id);
  assert.ok(corrected);const privateBefore=(await state(x)).local;
  await click(x,'review-draft',corrected.id);
  await click(x,'correct-rejected',d.id);assert.match(await x.locator('#status').textContent(),/Original displayed/);
  await click(x,'send',d.id);await click(x,'correct-rejected',d.id);
  const closed=await state(x);assert.deepEqual(closed.local,privateBefore);assert.deepEqual(closed.drafts,[corrected]);
  assert.equal(closed.history.at(-1).resolution,'rejected-corrected');assert.equal(closed.history.at(-1).correctedDraftId,corrected.id);
  assert.equal(closed.history.at(-1).draft.intent.requestId,original.requestId);
  assert.equal(await action(x,'prepare-captured',corrected.id).count(),0);assert.equal(await action(x,'prepare-reviewed',corrected.id).count(),0);
  await prepare(x,corrected.id);const next=(await state(x)).drafts[0].intent;
  assert.notEqual(next.requestId,original.requestId);await click(x,'send',corrected.id);await click(x,'confirm',corrected.id);
  assert.equal((await state(x)).drafts.length,0);assert.deepEqual((await state(x)).local,privateBefore);
  assert.equal(Object.keys(await x.evaluate(()=>SkN5CPreview.fixture.state().rejections)).length,1);
  await x.locator('#sign-b').click();await idle(x);assert.equal((await state(x)).history.length,0);
  await x.locator('#sign-a').click();await idle(x);assert.equal((await state(x)).history.at(-2).resolution,'rejected-corrected');
  assert.equal(await x.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS N5R-F2 actual extracted cycle controls, exact rejection recovery, uncertain and malformed responses, reload, fresh correction and owner isolation');
 }finally{await rejectionCtx.close();}


 // N5R-G1 real IndexedDB + owner journal. The extracted component save
 // entry point stores a large photo; the actual production renderer is G2.
 const privateCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const {p:x,errors,external}=await pageFor(privateCtx,360);
  await x.locator('#sign-a').click();await idle(x);
  await x.evaluate(async()=>{
   const P=SkN5CPreview,app=P.app;
   await P.save(app,{areas:[{id:'bed',ideal:'data:image/jpeg;base64,'+'a'.repeat(1800000)}]});
  });await idle(x);
  const info=await x.evaluate(async()=>{
   const P=SkN5CPreview,w=P.writer,s=await w.state(),raw=localStorage.getItem(w.storageKey);
   return {length:s.local.areas[0].ideal.length,journalLength:raw.length,version:JSON.parse(raw).version,key:w.storageKey};
  });
  assert.ok(info.length>1800000);assert.ok(info.journalLength<1000);assert.equal(info.version,2);
  await click(x,'weekend','c1');const d=(await state(x)).drafts[0];await prepare(x,d.id);
  await x.evaluate(()=>SkN5CPreview.fixture.rejectNextWrite('invalid_value'));await click(x,'send',d.id);await click(x,'keep-rejected',d.id);
  assert.equal((await state(x)).local.areas[0].ideal.length,info.length);
  assert.equal((await state(x)).history.at(-1).resolution,'rejected-local-only');
  // Fail the bounded journal write after a durable private stage. Reload
  // without the RAM queue: exact transition is still recoverable.
  const previous=await x.evaluate(k=>localStorage.getItem(k),info.key);
  await x.evaluate(async k=>{
   const P=SkN5CPreview,original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(this===localStorage&&key===k)throw new DOMException('test quota','QuotaExceededError');return original.call(this,key,value);};
   try{await P.save(P.app,{points:321});}finally{Storage.prototype.setItem=original;}
  },info.key);await idle(x);
  assert.match(await x.locator('#status').textContent(),/not confirmed/);
  assert.equal(await x.evaluate(k=>localStorage.getItem(k),info.key),previous);
  assert.equal(await action(x,'resume-private').count(),1);
  await x.reload({waitUntil:'load'});await x.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);await idle(x);
  assert.equal((await x.evaluate(()=>SkN5CPreview.writer.inspectStorage())).status,'staged');
  await click(x,'resume-private');
  assert.equal((await state(x)).local.points,321);assert.equal((await state(x)).local.areas[0].ideal.length,info.length);
  const other=await pageFor(privateCtx,1280),y=other.p;await y.locator('#sign-a').click();await idle(y);
  assert.equal((await state(y)).local.areas[0].ideal.length,info.length);assert.equal((await state(y)).local.points,321);
  await x.locator('#sign-b').click();await idle(x);assert.equal((await state(x)).local,null);
  await x.locator('#sign-a').click();await idle(x);assert.equal((await state(x)).local.points,321);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(other.errors,[]);assert.deepEqual(other.external,[]);
  console.log('PASS N5R-G1 real IndexedDB photo separation, exact rejection history, quota-staged cold recovery and owner isolation');
 }finally{await privateCtx.close();}


 // G2 exercises real DOM events in the full original DC template. The
 // support.js React wrapper, not the extracted synchronous shim, owns
 // component construction, commits, event dispatch and unmounting.
 const runtimeCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const {p:x,errors,external,consoleErrors}=await pageFor(runtimeCtx,1280,'runtime.html');
  const original=(name,selector='')=>x.locator('#runtime-host [data-g2-action="'+name+'"]'+selector).first();
  // Due tasks sit in area folders on Today; open the closed ones when a
  // target row is not shown.
  const unfold=async()=>{for(let i=0;i<6;i++){const f=x.locator('#runtime-host [data-area-toggle][aria-expanded="false"]').first();if(!(await f.count()))break;await f.click();await idle(x);}};
  const actual=async(name,selector='')=>{if(!(await original(name,selector).count()))await unfold();await original(name,selector).click();await idle(x);};
  // Screens off the bottom bar are reached through More; a cycle's weekend
  // switch lives in its ⋯ sheet.
  const nav=async id=>{if(!(await original('goNav','[data-id="'+id+'"]').isVisible()))await actual('goNav','[data-id="more"]');await actual('goNav','[data-id="'+id+'"]');};
  const weekend=async id=>{if(!(await x.locator('#runtime-host [data-menu-for="'+id+'"]').count()))await unfold();await x.locator('#runtime-host [data-menu-for="'+id+'"]').click();await idle(x);await actual('toggleWk','[data-id="'+id+'"]');};
  await x.locator('#sign-a').click();await idle(x);
  assert.equal(await x.evaluate(()=>React.version),'18.3.1');
  assert.equal(await x.evaluate(()=>typeof SkN5CComponent),'undefined');
  assert.ok(await x.evaluate(()=>SkN5CPreview.app instanceof DCLogic&&SkN5CPreview.app.__host instanceof React.Component));
  assert.equal(await x.locator('#runtime-host .sc-has-error').count(),0);
  const mounted=await x.evaluate(()=>SkN5CPreview.runtimeStats());assert.ok(mounted.mounted>=2&&mounted.unmounted>=1);
  await nav('settings');await actual('pushNow');assert.equal((await writes(x)).length,0);
  await x.waitForFunction(()=>SkN5CPreview.context.inventory.cycles&&SkN5CPreview.context.inventory.garbage&&!SkN5CPreview.context.recoveryFlight);
  await nav('today');
  // Real event bindings and React commits: change the original cycle form
  // twice rapidly, then add a cycle and complete another one.
  const name=x.locator('#runtime-host [data-field="cycleName"]'),days=x.locator('#runtime-host [data-field="cycleDays"]');
  await name.fill('Actual runtime cycle 日本語');await days.fill('9');
  await actual('addCycle');
  let s=await state(x),added=s.local.cycles.find(c=>c.name==='Actual runtime cycle 日本語');
  assert.ok(added);assert.equal(added.days,9);assert.equal(s.drafts.filter(d=>d.itemId==='sk_'+added.id).length,1);
  const points=s.local.points;await actual('markDone','[data-id="c2"]');
  s=await state(x);assert.equal(s.local.points,points+10);assert.ok(s.local.log.some(l=>l.kind==='done'));
  const done=s.drafts.find(d=>d.itemId==='sk_c2');await prepare(x,done.id);
  await x.evaluate(()=>SkN5CPreview.fixture.loseNextReply());await click(x,'send',done.id);
  const pending=(await state(x)).drafts.find(d=>d.id===done.id).intent;
  await x.reload({waitUntil:'load'});await idle(x);
  assert.deepEqual((await state(x)).drafts.find(d=>d.id===done.id).intent,pending);
  await click(x,'send',done.id);await click(x,'confirm',done.id);
  // An actual garbage-tab action reaches the same journal.
  await nav('garbage');await actual('toggleGDay','[data-id="g1"][data-d="1"]');
  const gd=(await state(x)).drafts.find(d=>d.path==='garbage'&&d.itemId==='g1');
  assert.ok(gd);await prepare(x,gd.id);
  await x.evaluate(()=>SkN5CPreview.fixture.rejectNextWrite('invalid_value'));await click(x,'send',gd.id);
  assert.equal(await action(x,'keep-rejected',gd.id).count(),1);await click(x,'keep-rejected',gd.id);
  assert.equal((await state(x)).history.at(-1).resolution,'rejected-local-only');
  // Actual photo picker + FileReader/Image/canvas compression. Hold only
  // the completed image result across an actual React unmount/account swap.
  await nav('checkin');
  await x.evaluate(()=>{
   const app=SkN5CPreview.app,compress=app.compress.bind(app);let release,started;
   const wait=new Promise(r=>release=r),begun=new Promise(r=>started=r);
   window.g2Photo={release,begun};app.compress=async file=>{const url=await compress(file);started();await wait;return url;};
  });
  const png=await x.evaluate(()=>{const c=document.createElement('canvas');c.width=16;c.height=16;const g=c.getContext('2d');g.fillStyle='#61795b';g.fillRect(0,0,16,16);return c.toDataURL('image/png').split(',')[1];});
  const choosePhoto=async kind=>{
   const [chooser]=await Promise.all([x.waitForEvent('filechooser'),original('pickPhoto','[data-area="bed"][data-kind="'+kind+'"]').click()]);
   await chooser.setFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  };
  await choosePhoto('ideal');
  await x.evaluate(()=>window.g2Photo.begun);
  const old=await x.evaluate(()=>SkN5CPreview.runtimeStats());
  await x.locator('#sign-b').click();await idle(x);
  assert.equal((await state(x)).local,null);assert.equal(await action(x,'attach-late-photo').count(),0);
  await x.evaluate(()=>window.g2Photo.release());await x.waitForTimeout(50);
  assert.equal((await state(x)).local,null);assert.equal(await action(x,'attach-late-photo').count(),0);
  assert.ok((await x.evaluate(()=>SkN5CPreview.runtimeStats())).unmounted>old.unmounted);
  await x.locator('#sign-a').click();await idle(x);
  await action(x,'attach-late-photo','bed:ideal').waitFor({state:'visible'});
  assert.equal((await state(x)).local.areas.find(a=>a.id==='bed').ideal,null);
  await click(x,'attach-late-photo','bed:ideal');
  const photo=(await state(x)).local.areas.find(a=>a.id==='bed').ideal;assert.ok(photo.startsWith('data:image/jpeg;base64,'));
  assert.equal(await action(x,'attach-late-photo').count(),0);
  const idealTile=x.locator('#runtime-host [data-area="bed"][data-kind="ideal"][title*="Locked"]');
  assert.equal(await idealTile.count(),1);
  assert.ok((await idealTile.evaluate(e=>getComputedStyle(e).backgroundImage)).includes(photo));
  assert.equal(await x.evaluate(async url=>{const img=new Image();img.src=url;await img.decode();return img.naturalWidth;},photo),16);
  await choosePhoto('current');
  await x.waitForFunction(()=>!!SkN5CPreview.app.state.areas.find(a=>a.id==='bed').current);await idle(x);
  const current=(await state(x)).local.areas.find(a=>a.id==='bed').current;
  const currentTile=x.locator('#runtime-host [data-area="bed"][data-kind="current"]');
  assert.equal(await currentTile.count(),1);
  assert.ok((await currentTile.evaluate(e=>getComputedStyle(e).backgroundImage)).includes(current));
  // Cold offline reload uses committed private IndexedDB, not seed or a shim.
  await x.evaluate(()=>SkN5CPreview.fixture.offline(true));await x.reload({waitUntil:'load'});await idle(x);
  assert.equal((await state(x)).local.areas.find(a=>a.id==='bed').ideal,photo);
  assert.equal(await idealTile.count(),1);
  assert.ok((await idealTile.evaluate(e=>getComputedStyle(e).backgroundImage)).includes(photo));
  assert.equal(await currentTile.count(),1);
  assert.ok((await currentTile.evaluate(e=>getComputedStyle(e).backgroundImage)).includes(current));
  await x.evaluate(()=>SkN5CPreview.fixture.offline(false));
  // Delayed read from A must not render into B or a new A generation.
  await x.evaluate(()=>{
   const F=SkN5CPreview.fixture;F.legacy(F.A,{doc:'calapp_sukkiri',app:'cal',path:'away',key:''},{op:'put',value:['2026-12-01']});
   window.g2Read=F.holdNextRemote('away');void SkN5CPreview.app.pullCalAway();
  });
  await x.evaluate(()=>window.g2Read.begun);
  await x.locator('#sign-b').click();await idle(x);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),[]);
  await x.evaluate(()=>window.g2Read.release());
  await x.locator('#sign-a').click();await idle(x);
  await click(x,'pull');assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),['2026-12-01']);
  // Genuine async local persistence refusal surfaces in original alert and
  // retains the pending edit. No shared write before storage confirmation.
  await nav('today');
  const writesBefore=(await writes(x)).length;
  await x.evaluate(()=>{const key=SkN5CPreview.writer.storageKey,original=Storage.prototype.setItem;
   window.g2Restore=()=>{Storage.prototype.setItem=original;};
   Storage.prototype.setItem=function(k,v){if(this===localStorage&&k===key)throw new DOMException('test quota','QuotaExceededError');return original.call(this,k,v);};
  });
  await weekend('c1');
  assert.match(await x.locator('#status').textContent(),/not confirmed/);
  assert.match(await x.locator('#runtime-host').textContent(),/Local save not confirmed/);
  assert.equal((await writes(x)).length,writesBefore);
  await x.evaluate(()=>{
   window.g2Restore();const w=SkN5CPreview.writer,original=w.resumeStorage.bind(w);
   let release,started;const gate=new Promise(r=>release=r),begun=new Promise(r=>started=r);
   window.g2Resume={release,begun};w.resumeStorage=async()=>{const v=await original();started();await gate;return v;};
  });
  await action(x,'resume-private').click();await x.evaluate(()=>window.g2Resume.begun);
  // React remains interactive during the durable commit. A later edit
  // must not be overwritten by the previous transition's completion.
  await name.fill('Edit during recovery');
  await x.evaluate(()=>window.g2Resume.release());await idle(x);
  assert.equal((await state(x)).local.form.cycleName,'Edit during recovery');
  assert.equal(await name.inputValue(),'Edit during recovery');
  assert.ok(!(await x.locator('#runtime-host').textContent()).includes('Local save not confirmed'));
  assert.ok((await state(x)).drafts.some(d=>d.itemId==='sk_c1'));
  assert.equal((await writes(x)).length,writesBefore);
  assert.equal(await x.locator('#runtime-host .sc-has-error').count(),0);
  await x.screenshot({path:path.join(out,'n5r-g2-actual-runtime-desktop.png'),fullPage:false});
  await x.setViewportSize({width:390,height:844});await x.screenshot({path:path.join(out,'n5r-g2-actual-runtime-mobile.png'),fullPage:false});
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(consoleErrors,[]);
  console.log('PASS N5R-G2 unchanged DC runtime + React, original DOM actions, real commit/unmount, photo compression/account recovery, lost reply, rejection, cache and quota recovery');
 }finally{await runtimeCtx.close();}

 // C4-R-C: a previous visit's transient feedback must not be displayed as
 // current confirmation. Restoring the view must not rewrite durable work.
 const noticeCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const {p:x,errors,external,consoleErrors}=await pageFor(noticeCtx,390,'runtime.html');
  const original=(name,selector='')=>x.locator('#runtime-host [data-g2-action="'+name+'"]'+selector).first();
  // Due tasks sit in area folders on Today; open the closed ones when a
  // target row is not shown.
  const unfold=async()=>{for(let i=0;i<6;i++){const f=x.locator('#runtime-host [data-area-toggle][aria-expanded="false"]').first();if(!(await f.count()))break;await f.click();await idle(x);}};
  const actual=async(name,selector='')=>{if(!(await original(name,selector).count()))await unfold();await original(name,selector).click();await idle(x);};
  // Screens off the bottom bar are reached through More; a cycle's weekend
  // switch lives in its ⋯ sheet.
  const nav=async id=>{if(!(await original('goNav','[data-id="'+id+'"]').isVisible()))await actual('goNav','[data-id="more"]');await actual('goNav','[data-id="'+id+'"]');};
  const weekend=async id=>{if(!(await x.locator('#runtime-host [data-menu-for="'+id+'"]').count()))await unfold();await x.locator('#runtime-host [data-menu-for="'+id+'"]').click();await idle(x);await actual('toggleWk','[data-id="'+id+'"]');};
  const durable=()=>x.evaluate(async()=>({
   slots:Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])),
   privateA:await SkN5C.createPrivateStore().get(SkN5CPreview.fixture.A),
   privateB:await SkN5C.createPrivateStore().get(SkN5CPreview.fixture.B)
  }));
  await x.locator('#sign-a').click();await idle(x);await nav('today');
  await weekend('c1');
  const pendingDraft=(await state(x)).drafts.find(d=>d.itemId==='sk_c1');
  await prepare(x,pendingDraft.id);
  await x.evaluate(()=>SkN5CPreview.fixture.loseNextReply());await click(x,'send',pendingDraft.id);
  await weekend('c2');
  const rejected=(await state(x)).drafts.find(d=>d.itemId==='sk_c2');
  await prepare(x,rejected.id);
  await x.evaluate(()=>SkN5CPreview.fixture.rejectNextWrite('invalid_value'));await click(x,'send',rejected.id);
  await click(x,'keep-rejected',rejected.id);
  await x.evaluate(()=>{
   const F=SkN5CPreview.fixture;
   F.legacy(F.A,{doc:'calapp_sukkiri',app:'cal',path:'away',key:''},{op:'put',value:['2026-12-01']});
  });
  await click(x,'pull');
  await actual('markDone','[data-id="c3"]');
  const notice=await x.evaluate(()=>SkN5CPreview.app.state.notice);
  assert.match(notice,/Nice work/);
  await x.evaluate(()=>SkN5CPreview.app.save({screen:'checkin',inspectError:'Earlier visit inspection failure'}));await idle(x);
  const saved=await state(x),before=await durable();
  assert.equal(saved.local.notice,notice);assert.equal(saved.local.inspectError,'Earlier visit inspection failure');
  assert.equal(saved.history.at(-1).resolution,'rejected-local-only');
  assert.ok(saved.drafts.find(d=>d.id===pendingDraft.id).intent);
  const cleared=async()=>{
   assert.deepEqual(await x.evaluate(()=>({notice:SkN5CPreview.app.state.notice,error:SkN5CPreview.app.state.inspectError})),{notice:'',error:''});
   assert.ok(!(await x.locator('#runtime-host').textContent()).includes(notice));
   assert.ok(!(await x.locator('#runtime-host').textContent()).includes('Earlier visit inspection failure'));
  };
  await x.evaluate(()=>SkN5CPreview.fixture.offline(true));await x.reload({waitUntil:'load'});await idle(x);
  await cleared();assert.deepEqual(await state(x),saved);assert.deepEqual(await durable(),before);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.context.editorLocal),saved.local);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.app.awayDays()),['2026-12-01']);
  await x.locator('#sign-b').click();await idle(x);await cleared();
  assert.equal((await state(x)).local,null);assert.deepEqual(await durable(),before);
  await x.locator('#sign-a').click();await idle(x);await cleared();
  assert.deepEqual(await state(x),saved);assert.deepEqual(await durable(),before);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.context.editorLocal),saved.local);
  // The first new save compares against the retained raw snapshot, even
  // though its old transient fields are absent from the rendered view.
  await nav('today');await actual('markDone','[data-id="c4"]');
  const after=await state(x);assert.equal(after.local.points,saved.local.points+10);
  assert.deepEqual(after.history,saved.history);
  assert.deepEqual(after.drafts.find(d=>d.id===pendingDraft.id).intent,saved.drafts.find(d=>d.id===pendingDraft.id).intent);
  assert.equal(await x.evaluate(()=>SkN5CPreview.context.unsaved.length),0);
  assert.match(await x.locator('#runtime-host').textContent(),/Nice work! \+10 points/);
  assert.equal((await writes(x)).length,0);
  const beforeFade=await durable();
  await x.waitForFunction(()=>SkN5CPreview.app.state.notice==='');
  assert.deepEqual(await durable(),beforeFade);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(consoleErrors,[]);
  console.log('PASS C4-R-C actual runtime transient feedback cleared on cold reload and A-B-A, exact stored work/cache/receipts retained, first save and current notice expiry preserved');
 }finally{await noticeCtx.close();}


 // R1R-A2: actual original garbage DOM removal, candidate-30 synthetic
 // transport race, reload, explicit guarded re-review and exact send.
 const guardCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const {p:x,errors,external,consoleErrors}=await pageFor(guardCtx,1280,'runtime.html');
  await x.locator('#sign-a').click();await idle(x);
  const original=(name,sel='')=>x.locator('#runtime-host [data-g2-action="'+name+'"]'+sel).first();
  const initial=await x.evaluate(()=>{
   const P=SkN5CPreview,F=P.fixture,app=P.app;
   const values=SkN5C.projection(app.state,c=>app.dkey(app.dueAt(c).getTime()),app.CAL_COL).garbage;
   const first=F.legacy(F.A,SkN5C.target('garbage','g1'),{op:'put',value:values.find(x=>x.id==='g1')});
   const second=F.legacy(F.A,SkN5C.target('garbage','g2'),{op:'put',value:values.find(x=>x.id==='g2')});
   return {first,second};
  });
  await original('goNav','[data-id="garbage"]').click();await idle(x);
  await original('deleteGCat','[data-id="g1"]').click();await idle(x);
  let d=(await state(x)).drafts.find(x=>x.itemId==='g1');assert.equal(d.hold,false);
  await prepare(x,d.id);const p=(await state(x)).drafts.find(x=>x.id===d.id);
  assert.deepEqual(p.intent.change,{op:'remove',replacement:{key:'g2',revision:initial.second.revision}});
  assert.equal(p.release.attempted,false);assert.equal((await writes(x)).length,0);
  await x.evaluate(()=>{window.guardRace=SkN5CPreview.fixture.holdNextDispatch();});
  await action(x,'send',d.id).click();await x.evaluate(()=>window.guardRace.begun);
  const marked=(await state(x)).drafts.find(x=>x.id===d.id);assert.equal(marked.release.attempted,true);
  const privateBefore=(await state(x)).local;
  await x.evaluate(()=>{
   const F=SkN5CPreview.fixture;F.legacy(F.A,SkN5C.target('garbage','g2'),{op:'remove'});
   F.loseNextReply();window.guardRace.release();
  });await idle(x);
  assert.match(await x.locator('#status').textContent(),/not confirmed/);
  await x.reload({waitUntil:'load'});await idle(x);
  assert.deepEqual((await state(x)).drafts.find(x=>x.id===d.id),marked);
  await click(x,'send',d.id);const shown=await x.evaluate(id=>SkN5CPreview.context.results.get(id),d.id);
  assert.equal(shown.result.rejection_code,'replacement_changed');assert.equal(shown.result.replayed,true);
  assert.deepEqual(shown.result.change,p.intent.change);assert.equal(shown.result.current.record.deleted_at,null);
  await click(x,'review-removal-again',d.id);
  let st=await state(x);assert.deepEqual(st.local,privateBefore);
  assert.deepEqual(st.history.at(-1).draft,marked);assert.deepEqual(st.history.at(-1).rejection,shown.result);
  const n=st.drafts.find(x=>x.itemId==='g1');assert.notEqual(n.id,d.id);assert.equal(n.intent,null);assert.equal(n.hold,false);
  await click(x,'review-draft',n.id);assert.match(await x.locator('#status').textContent(),/Publish and confirm/);
  assert.equal(await action(x,'prepare-reviewed',n.id).count(),0);
  const restored=await x.evaluate(v=>{const F=SkN5CPreview.fixture;return F.legacy(F.A,SkN5C.target('garbage','g2'),{op:'put',value:v});},initial.second.record.value);
  await prepare(x,n.id);const fresh=(await state(x)).drafts.find(x=>x.id===n.id);
  assert.notEqual(fresh.intent.requestId,p.intent.requestId);assert.deepEqual(fresh.intent.change,{op:'remove',replacement:{key:'g2',revision:restored.revision}});
  await x.screenshot({path:path.join(out,'r1r-a2-guarded-removal.png'),fullPage:false});
  await click(x,'send',n.id);await click(x,'confirm',n.id);
  st=await state(x);assert.deepEqual(st.local,privateBefore);assert.equal(st.drafts.length,0);
  assert.deepEqual((await writes(x)).map(x=>x.args.p_change),[p.intent.change,fresh.intent.change]); // reload starts a fresh transport call log
  assert.equal(await x.evaluate(()=>SkN5CPreview.fixture.snapshot(SkN5CPreview.fixture.A,SkN5C.target('garbage','g1')).record.deleted_at!==null),true);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.fixture.snapshot(SkN5CPreview.fixture.A,SkN5C.target('garbage','g2'))),restored);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(consoleErrors,[]);
  console.log('PASS R1R-A2 actual runtime ordinary garbage removal, exact replacement race rejection, cold reload and explicit guarded re-review');
 }finally{await guardCtx.close();}


 // R1R-B2: invalid real component input remains a durable local draft,
 // including after offline reload. Only a reviewed renderable value
 // receives a shared request UUID. Test-only transport, real UI/runtime.
 const validationCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const {p:x,errors,external,consoleErrors}=await pageFor(validationCtx,1280,'runtime.html');
  await x.locator('#sign-a').click();await idle(x);
  const original=(name,sel='')=>x.locator('#runtime-host [data-g2-action="'+name+'"]'+sel).first();
  const add=async(label,days)=>{
   await x.locator('#runtime-host [data-field="cycleName"]').fill(label);await idle(x);
   await x.locator('#runtime-host [data-field="cycleDays"]').fill(String(days));await idle(x);
   await original('addCycle').click();await idle(x);
  };
  await original('goNav','[data-id="today"]').click();await idle(x);
  await add('Retained local interval 日本語',36501);
  const invalid=(await state(x)).drafts.find(d=>d.desired.value?.name==='Retained local interval 日本語');
  assert.ok(invalid);assert.equal(invalid.desired.value.every,36501);assert.equal(invalid.intent,null);
  const card=x.locator('[data-draft="'+invalid.id+'"]');
  assert.match(await card.textContent(),/Not publishable.*36500/);
  const originalState=await state(x),raw=await x.evaluate(()=>localStorage.getItem(SkN5CPreview.writer.storageKey));
  await click(x,'review-draft',invalid.id);
  assert.match(await x.locator('#status').textContent(),/Not publishable.*36500/);
  assert.equal(await action(x,'prepare-reviewed',invalid.id).count(),0);
  assert.equal(await action(x,'prepare-captured',invalid.id).count(),0);assert.equal((await writes(x)).length,0);
  assert.equal(await x.evaluate(()=>localStorage.getItem(SkN5CPreview.writer.storageKey)),raw);
  await x.evaluate(()=>SkN5CPreview.fixture.offline(true));await x.reload({waitUntil:'load'});await idle(x);
  assert.deepEqual(await state(x),originalState);assert.match(await card.textContent(),/Not publishable.*36500/);
  await x.locator('#sign-b').click();await idle(x);assert.equal((await state(x)).local,null);
  await x.locator('#sign-a').click();await idle(x);assert.deepEqual(await state(x),originalState);
  await x.evaluate(()=>SkN5CPreview.fixture.offline(false));
  await click(x,'local-only',invalid.id);
  assert.deepEqual((await state(x)).history.at(-1).draft,invalid);
  assert.equal((await state(x)).local.cycles.find(c=>c.name==='Retained local interval 日本語').days,36501);
  await add('Publishable boundary 日本語',36500);
  const valid=(await state(x)).drafts.find(d=>d.desired.value?.name==='Publishable boundary 日本語');
  await prepare(x,valid.id);
  const prepared=(await state(x)).drafts.find(d=>d.id===valid.id);
  assert.equal(prepared.intent.change.value.every,36500);assert.equal((await writes(x)).length,0);
  await click(x,'send',valid.id);await click(x,'confirm',valid.id);
  assert.equal((await writes(x)).length,1);
  assert.equal((await state(x)).local.cycles.find(c=>c.name==='Retained local interval 日本語').days,36501);
  // Unsafe legacy scalar is visible but conversion cannot be prepared.
  const old=await x.evaluate(()=>{
   const F=SkN5CPreview.fixture,app=SkN5CPreview.app,C=SkN5C;
   const rule=C.projection(app.state,c=>app.dkey(app.dueAt(c).getTime()),app.CAL_COL).garbage[0];
   return F.legacy(F.A,C.target('garbage',''),{op:'put',value:[{...rule,icon:'constructor'}]});
  });
  if(!(await original('goNav','[data-id="settings"]').isVisible())){await original('goNav','[data-id="more"]').click();await idle(x);}
  await original('goNav','[data-id="settings"]').click();await idle(x);
  await original('pushNow').click();await idle(x);
  await x.waitForFunction(()=>!!SkN5CPreview.context.inventory.garbage&&!SkN5CPreview.context.recoveryFlight);
  assert.match(await x.locator('#recovery').textContent(),/Legacy scalar conversion blocked.*unsupported garbage icon/);
  assert.equal(await action(x,'migrate').count(),0);assert.equal((await writes(x)).length,1);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.fixture.snapshot(SkN5CPreview.fixture.A,SkN5C.target('garbage',''))),old);
  assert.equal(await x.locator('#runtime-host .sc-has-error').count(),0);
  await x.screenshot({path:path.join(out,'r1r-b2-retained-invalid-local-draft.png'),fullPage:false});
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(consoleErrors,[]);
  console.log('PASS R1R-B2 actual runtime invalid draft retention, offline reload, account isolation, valid boundary and unsafe scalar conversion hold');
 }finally{await validationCtx.close();}


 // R1R-CAP-B: actual runtime/recovery controls and genuine Web Storage
 // quota exhaustion in a disposable Chromium origin. The RPC outcomes
 // here are synthetic; candidate 35 SQL is tested in Commonplace.
 const capacityCtx=await browser.newContext({serviceWorkers:'block'});
 try{
  const {p:x,errors,external,consoleErrors}=await pageFor(capacityCtx,1280,'runtime.html');
  await x.locator('#sign-a').click();await idle(x);
  const original=(name,sel='')=>x.locator('#runtime-host [data-g2-action="'+name+'"]'+sel).first();
  const add=async label=>{
   await x.locator('#runtime-host [data-field="cycleName"]').fill(label);await idle(x);
   await x.locator('#runtime-host [data-field="cycleDays"]').fill('7');await idle(x);
   await original('addCycle').click();await idle(x);
  };
  await original('goNav','[data-id="today"]').click();await idle(x);
  await add('Capacity local work 日本語');
  const d=(await state(x)).drafts.find(v=>v.desired.value?.name==='Capacity local work 日本語');
  assert.ok(d);await prepare(x,d.id);
  const pending=(await state(x)).drafts.find(v=>v.id===d.id),localBefore=(await state(x)).local;
  const before=await x.evaluate(()=>SkN5CPreview.fixture.state());
  await x.evaluate(()=>{SkN5CPreview.fixture.rejectNextWrite('collection_capacity');SkN5CPreview.fixture.loseNextReply();});
  await click(x,'send',d.id);assert.match(await x.locator('#status').textContent(),/not confirmed/);
  assert.equal(await action(x,'keep-rejected',d.id).count(),0);
  const rejected=await x.evaluate(()=>SkN5CPreview.fixture.state());
  assert.equal(rejected.seq,before.seq);assert.deepEqual(rejected.rows,before.rows);assert.deepEqual(rejected.receipts,before.receipts);
  assert.equal(Object.keys(rejected.rejections).length,1);
  await x.evaluate(()=>SkN5CPreview.fixture.offline(true));await x.reload({waitUntil:'load'});await idle(x);
  assert.deepEqual((await state(x)).drafts.find(v=>v.id===d.id),pending);assert.deepEqual((await state(x)).local,localBefore);
  await click(x,'send',d.id);assert.equal(await action(x,'keep-rejected',d.id).count(),0);
  await x.evaluate(()=>{SkN5CPreview.fixture.offline(false);SkN5CPreview.fixture.malformNextReply();});await click(x,'send',d.id);
  assert.equal(await action(x,'keep-rejected',d.id).count(),0);
  await click(x,'send',d.id);
  const card=x.locator('[data-draft="'+d.id+'"]'),proof=await x.evaluate(id=>SkN5CPreview.context.results.get(id),d.id);
  assert.equal(proof.result.rejection_code,'collection_capacity');assert.equal(proof.result.replayed,true);
  assert.equal(proof.result.request_id,pending.intent.requestId);assert.deepEqual(proof.result.change,pending.intent.change);
  assert.match(await card.textContent(),/Collection capacity hold.*tombstone/);
  assert.match(await x.locator('#status').textContent(),/Collection capacity rejection confirmed/);
  assert.equal(await action(x,'confirm',d.id).count(),0);assert.equal(await action(x,'reapply',d.id).count(),0);
  await x.screenshot({path:path.join(out,'r1r-cap-b-capacity-rejection.png'),fullPage:false});
  await click(x,'keep-rejected',d.id);const closed=await state(x);
  assert.deepEqual(closed.local,localBefore);assert.deepEqual(closed.history.at(-1),{draft:pending,resolution:'rejected-local-only',rejection:proof.result});
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.fixture.state()),rejected);
  await x.reload({waitUntil:'load'});await idle(x);
  assert.deepEqual(await state(x),closed);assert.match(await x.locator('#recovery').textContent(),/Retained capacity rejection history: 1/);
  await original('goNav','[data-id="today"]').click();await idle(x);
  await add('Independent pending draft');
  const next=(await state(x)).drafts.find(v=>v.desired.value?.name==='Independent pending draft');assert.ok(next);await prepare(x,next.id);
  const pendingState=await state(x);
  // Store another owner's independent cache, plus legacy and current
  // owner cache slots and a durable pending request before filling quota.
  await x.evaluate(()=>{
   const F=SkN5CPreview.fixture,T=(path)=>({doc:'calapp_sukkiri',app:'cal',path,key:''});
   F.legacy(F.A,T('done'),{op:'put',value:{old:true}});
   F.legacy(F.A,T('away'),{op:'put',value:['2026-12-01']});
   F.legacy(F.B,T('show'),{op:'put',value:false});
   localStorage.setItem('calapp_sukkiri','preserve legacy unscoped bytes');
  });
  await click(x,'pull');assert.deepEqual(await x.evaluate(()=>SkN5CPreview.context.calendar.done),{old:true});
  await x.locator('#sign-b').click();await idle(x);await click(x,'pull');
  assert.equal(await x.evaluate(()=>SkN5CPreview.context.calendar.show),false);assert.equal((await state(x)).local,null);
  await x.locator('#sign-a').click();await idle(x);assert.deepEqual(await state(x),pendingState);
  const quota=await x.evaluate(()=>{
   const P=SkN5CPreview,F=P.fixture,T={doc:'calapp_sukkiri',app:'cal',path:'done',key:''};
   const value={old:true,['日本語'+'x'.repeat(20000)]:true};
   F.legacy(F.A,T,{op:'put',value});
   const filler='sk-r1r-cap-b-disposable-quota-filler',doneKey='sk-n5r-d1-calendar-v1:'+F.A+':done';
   if(localStorage.getItem(filler)!==null)throw Error('Unexpected test-only quota filler');
   const entries=Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]));
   // No Storage monkeypatch: find actual origin quota with one
   // fixture-only key. Do not remove or replace any application data.
   let lo=0,hi=6*1024*1024,hit=false;
   while(lo<hi){
    const mid=Math.ceil((lo+hi)/2);
    try{localStorage.setItem(filler,'x'.repeat(mid));lo=mid;}
    catch(e){if(e.name!=='QuotaExceededError')throw e;hit=true;hi=mid-1;}
   }
   if(!hit||lo===0)throw Error('Actual Chromium storage quota not established within test bound');
   localStorage.setItem(filler,'x'.repeat(lo));
   return {filler,doneKey,entries,value,collection:F.collection(F.A,'done'),units:lo};
  });
  assert.ok(quota.units>0);assert.ok(quota.entries[quota.doneKey]);
  const entries=()=>x.evaluate(filler=>Object.fromEntries(Object.keys(localStorage).filter(k=>k!==filler).sort().map(k=>[k,localStorage.getItem(k)])),quota.filler);
  await click(x,'pull');assert.match(await x.locator('[data-calendar-path="done"]').textContent(),/held:.*storage quota reached/);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.context.calendar.done),{old:true});assert.deepEqual(await entries(),quota.entries);
  assert.deepEqual(await state(x),pendingState);assert.equal((await writes(x)).length,0);
  await x.evaluate(()=>SkN5CPreview.fixture.offline(true));await x.reload({waitUntil:'load'});await idle(x);
  assert.deepEqual(await state(x),pendingState);assert.deepEqual(await x.evaluate(()=>SkN5CPreview.context.calendar.done),{old:true});
  await click(x,'pull');assert.deepEqual(await entries(),quota.entries);
  await x.evaluate(filler=>{localStorage.removeItem(filler);SkN5CPreview.fixture.offline(false);},quota.filler);
  await click(x,'pull');assert.match(await x.locator('[data-calendar-path="done"]').textContent(),/confirmed/);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.context.calendar.done),quota.value);
  const after=await entries();assert.deepEqual(JSON.parse(after[quota.doneKey]).collection,quota.collection);
  assert.deepEqual({...after,[quota.doneKey]:quota.entries[quota.doneKey]},quota.entries);
  assert.deepEqual(await state(x),pendingState);assert.equal((await writes(x)).length,0);
  await x.locator('#sign-b').click();await idle(x);
  assert.equal(await x.evaluate(()=>SkN5CPreview.context.calendar.show),false);
  assert.equal(await x.evaluate(()=>Object.hasOwn(SkN5CPreview.context.calendar,'done')),false);assert.equal((await state(x)).local,null);
  await x.locator('#sign-a').click();await idle(x);assert.deepEqual(await state(x),pendingState);
  assert.deepEqual(await x.evaluate(()=>SkN5CPreview.context.calendar.done),quota.value);
  assert.equal(await x.locator('#runtime-host .sc-has-error').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(consoleErrors,[]);
  console.log('PASS R1R-CAP-B actual runtime exact capacity rejection, lost reply/offline reload, genuine Chromium quota exhaustion, complete cache and pending journal recovery, owner isolation');
 }finally{await capacityCtx.close();}

}finally{await browser.close();await new Promise(r=>server.close(r));}
