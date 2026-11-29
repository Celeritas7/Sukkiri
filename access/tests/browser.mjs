import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../.n5c-stage/',import.meta.url));
const out=fileURLToPath(new URL('../.n5c-shots/',import.meta.url));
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
const idle=p=>p.waitForFunction(()=>!SkN5CPreview.context.busy&&!SkN5CPreview.context.flight);
const click=async(p,n,id)=>{await action(p,n,id).click();await idle(p);};
async function prepare(p,id){await click(p,'review-draft',id);await click(p,'prepare-reviewed',id);}
async function pageFor(ctx,width){
 const p=await ctx.newPage();await p.setViewportSize({width,height:844});
 await p.clock.setFixedTime(new Date('2026-11-29T03:00:00Z'));
 const errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.route('**/*',r=>{if(new URL(r.request().url()).origin===base)return r.continue();external.push(r.request().url());return r.abort();});
 await p.goto(base+'/index.html',{waitUntil:'load'});await p.waitForFunction(()=>typeof SkN5CPreview==='object');
 return {p,errors,external};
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
  F.remote(F.A,[{path:'away',owner_app:'cal',seq:5,scalar:['2026-12-01']},{path:'away',owner_app:'sukkiri',seq:6,scalar:[]}]);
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
 await p.reload({waitUntil:'load'});await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);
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
 await p.reload({waitUntil:'load'});await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);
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
 await p.locator('#sign-b').click();await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.B);
 assert.equal((await state(p)).drafts.length,0);assert.deepEqual(await p.evaluate(()=>SkN5CPreview.app.awayDays()),[]);
 await p.evaluate(()=>window.n5cHeld.release());
 await p.locator('#sign-a').click();await p.waitForFunction(()=>SkN5CPreview.writer?.owner===SkN5CPreview.fixture.A);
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
}finally{await browser.close();await new Promise(r=>server.close(r));}
