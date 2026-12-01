/* Loopback-only caller/recovery harness. G2 uses the actual pinned DC runtime; no live credentials. */
(function(){
 'use strict';
 const C=SkN5C,F=SkN5CMock.browserFixture(localStorage,sessionStorage),accounts=C.createAccounts(()=>F.getOwner());
 const guestKey='sk-n5c-guest-v1',pendingByOwner=new Map(),photoByOwner=new Map(),clone=C.clone,same=C.same;
 const realRuntime=!!document.getElementById('runtime-host');
 const lifecycle={mounted:0,unmounted:0,updates:0};
 let stage=null,token=0,root=null;
 const active=s=>stage===s&&(!s.scope||!s.scope.signal.aborted);
 const $=id=>document.getElementById(id);
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const pre=x=>el('pre',JSON.stringify(x,null,2),'value');
 function say(s,msg){if(active(s)){s.message=msg;$('status').textContent=msg;}}
 function json(x){return JSON.parse(JSON.stringify(x));}
 function snapshot(app){const s=json(app.state);delete s.saveErr;delete s.authReady;delete s.cloud;
  if(s.form){delete s.form.cloudEmail;delete s.form.cloudPass;}return s;}
 function project(app,s){return C.projection(s,c=>app.dkey(app.dueAt(c).getTime()),app.CAL_COL);}
 function initial(seed,app){
  const s=stage;if(!s||realRuntime&&(!active(s)||app?.props.runtimeToken!==s.token))throw Error('Preview account not bound.');
  const local=realRuntime&&s.unsaved.length?s.unsaved.at(-1).after:s.loadedLocal;
  // Exact stored domain records, no automatic seed adoption.
  const out=local?{...clone(local),cloud:seed.cloud,form:{...local.form,cloudEmail:'',cloudPass:''}}:clone(seed);
  if(realRuntime&&s.owner)out.cloud={status:'on',email:'synthetic-owner@invalid.example',msg:'Synthetic scheduling review only. No hosted backup.'};
  if(realRuntime){
   // Match the original load(): feedback belongs to the visit that raised it.
   // Keep the exact stored snapshot as the next save's comparison baseline.
   s.editorLocal=local?clone(local):null;
   out.authReady=false;out.inspecting=false;out.notice='';out.inspectError='';
  }
  return out;
 }
 function runtimeActive(app){return realRuntime&&active(stage)&&stage.app===app&&app.props.runtimeToken===stage.token;}
 function runtimeMount(app){
  const s=stage;
  if(!realRuntime||!active(s)||app.props.runtimeToken!==s.token||s.app)return false;
  s.app=app;lifecycle.mounted++;s.mountResolve?.(true);return true;
 }
 function runtimeUnmount(app){if(realRuntime)lifecycle.unmounted++;}
 function runtimeUpdate(app){if(runtimeActive(app))lifecycle.updates++;}
 async function initRuntime(){
  if(!realRuntime)return;
  if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))throw Error('Runtime qualification is loopback only.');
  const [t,j]=await Promise.all(['runtime-template.html','runtime-logic.js'].map(async path=>{
   const r=await fetch(path);if(!r.ok)throw Error('Pinned runtime resource unavailable.');return r.text();
  }));
  for(let i=0;i<200&&!window.__dcUpdate;i++)await new Promise(r=>setTimeout(r,10));
  if(!window.__dcUpdate||React.version!=='18.3.1')throw Error('Pinned runtime did not boot.');
  // The public runtime registry API marks the local component fetched.
  // React's real root owns mounting, updates and unmounting.
  window.__dcUpdate('SukkiriG2','html',t,true);
  window.__dcUpdate('SukkiriG2','html',t,false);
  window.__dcUpdate('SukkiriG2','js',j,false);
  const entry=window.__dcRegistry.SukkiriG2;
  if(!entry?.Logic||!entry?.tpl||entry.logicError)throw Error('Original runtime component did not compile.');
 }
 async function mountRuntime(s){
  const promise=new Promise(r=>{s.mountResolve=r;});
  root=ReactDOM.createRoot($('runtime-host'));
  root.render(React.createElement(window.getDC('SukkiriG2'),{runtimeToken:s.token,strictMode:false,checkInDay:'Saturday'}));
  return promise;
 }
 function setApp(s,patch){if(realRuntime)s.app.setState(patch);else s.app.state={...s.app.state,...patch};}
 function photoList(s){let p=photoByOwner.get(s.owner);if(!p){p=[];photoByOwner.set(s.owner,p);}return p;}
 function enqueuePhoto(s,p,explicit=false){
  if(!runtimeActive(s.app)||!photoList(s).includes(p)||!p.url)throw Error('Original photo owner or result changed.');
  const area=s.app.state.areas.find(a=>a.id===p.area);
  if(!area||(!explicit&&!same(area[p.kind]??null,p.previous)))throw Error('Review the original photo area again.');
  // The captured save queue owns the bytes before the late-photo card is removed.
  const pending=save(s.app,{areas:s.app.state.areas.map(a=>a.id===p.area?{...a,[p.kind]:p.url}:a)});
  const list=photoList(s);list.splice(list.indexOf(p),1);
  return pending;
 }
 async function runtimePhoto(app,area,kind,file){
  if(!runtimeActive(app)||!['ideal','current'].includes(kind))return;
  const s=stage,original=app.state.areas.find(a=>a.id===area);if(!original)return;
  const list=photoList(s),p={area,kind,previous:original[kind]??null,url:null};
  list.push(p);renderRecovery(s);
  try{
   // Original FileReader + Image + canvas compression; never send the file.
   const url=await app.compress(file);
   if(typeof url!=='string'||!url.startsWith('data:image/jpeg;base64,')||url.length<=23)throw Error('Photo compression not confirmed.');
   p.url=url;
   if(runtimeActive(app)&&same(app.state.areas.find(a=>a.id===area)?.[kind]??null,p.previous)){
    await enqueuePhoto(s,p);
   }
  }catch(e){
   if(!p.url){const i=list.indexOf(p);if(i>=0)list.splice(i,1);}
   if(runtimeActive(app))app.setState({inspectError:'Photo not confirmed. '+e.message});
  }finally{
   // An obsolete generation cannot write or display in the new account.
   // Its completed image remains copyable/reviewable by its original owner.
   if(active(stage)&&stage.owner===s.owner)renderRecovery(stage);
  }
 }
 async function drain(s){
  if(s.flight)return s.flight;
  if(s.transition)return; // Retain newly queued edits during a recovery commit.
  const work=(async()=>{
   if(s.storageBlocked)throw Error('Saved original bytes require review; no unsafe overwrite.');
   while(s.unsaved.length&&active(s)){
    const item=s.unsaved[0];
    if(s.writer)await s.writer.capture(item.before,item.after);
    else{
     const raw=localStorage.getItem(guestKey),old=raw===null?null:JSON.parse(raw);
     if(old!==null&&!same(old,item.before))throw Error('Another tab changed guest work. Copy unsaved data.');
     localStorage.setItem(guestKey,C.canonical(item.after));
    }
    if(!active(s))return; // A new generation owns the shared RAM queue.
    s.unsaved.shift();say(s,'Local work retained. Review individual schedule drafts before sending.');
   }
  })();
  s.flight=work;
  try{await work;if(active(s)&&realRuntime&&!s.unsaved.length)s.app.setState({saveErr:''});}
  catch(e){if(active(s)){
   const msg='Local save not confirmed: '+e.message+' Keep this page open or copy your unsaved data.';
   say(s,msg);if(realRuntime)s.app.setState({saveErr:msg});
  }}
  finally{if(s.flight===work)s.flight=null;if(active(s)){if(realRuntime)render(s);else renderRecovery(s);}}
 }
 function save(app,patch,entry){
  const s=stage;if(!active(s)||s.app!==app){if(realRuntime)return Promise.resolve(false);throw Error('Original Sukkiri account changed.');}
  // The genuine DC runtime updates logic state immediately, with React
  // commits later. Use the last captured domain snapshot, not transient
  // render-only form/selection/notice state, as the storage CAS baseline.
  const before=realRuntime&&s.editorLocal!==null?clone(s.editorLocal):snapshot(app),next={...app.state,...json(patch)};
  if(entry)next.log=[{ts:Date.now(),kind:entry.kind||'info',text:entry.text},...(app.state.log||[])].slice(0,400);
  next.savedAt=Date.now();
  if(realRuntime)app.setState(next);else app.state=next;
  const after=snapshot(app);
  if(realRuntime){s.editorLocal=clone(after);s.editSeq++;}
  s.unsaved.push({before,after});
  if(realRuntime&&patch.notice){
   clearTimeout(app._noticeT);app._noticeT=setTimeout(()=>{
    if(runtimeActive(app)&&app.state.notice===patch.notice)app.setState({notice:''});
   },6000);
  }
  return drain(s);
 }
 function requireStored(s){if(s.unsaved.length||s.flight||s.transition||s.storageBlocked||s.storageStatus!=='ready')throw Error('Store or copy the unsaved local changes first.');}
 function renderCalendar(s){
  if(!active(s)||!s.app)return;
  const status=$('calendar-read-status'),effective=$('calendar-effective');
  status.replaceChildren();
  if(!s.adapter){
   status.appendChild(el('p','Guest — Calendar shared data is not loaded.'));
  }else{
   status.appendChild(el('p',s.readFlight?'Refreshing independent Calendar paths…':'Calendar data — read only'));
   for(const path of SkN5RD1.paths){
    const d=s.calendarDetails[path];
    if(!d)continue;
    const line=el('p',path+': '+d.status+' ('+d.note+')');line.dataset.calendarPath=path;status.appendChild(line);
   }
  }
  const app=s.app;
  // Use the original component's practical-data consumers. Only update
  // the read-only section; never replace active private edit controls.
  const risks=app.riskVals(app.state).riskItems.filter(x=>x.sev==='block');
  const cats=app.gcats(),fromLocal=(app.state.garbage||[]).some(g=>(g.days||[]).length);
  effective.replaceChildren(
   el('p','Away-day clashes: '+risks.length),pre(risks.map(x=>({id:x.id,name:x.name,why:x.why}))),
   el('p',fromLocal?'Garbage schedule: own configured rules':'Garbage schedule: Calendar fallback, if available'),
   pre(cats.map(x=>({id:x.id,label:x.label,days:x.days,weeks:x.weeks||[]}))));
  $('calendar-read').replaceChildren(pre(s.calendar));
 }
 function applyCalendar(s){
  if(!active(s)||!s.adapter)return;
  // Re-read the current cache instead of installing a combined result
  // captured before a different path or tab committed.
  const v=s.adapter.calendarState();
  s.calendar=v.values;s.calendarDetails=v.details;renderCalendar(s);if(realRuntime&&s.app)s.app.forceUpdate();
 }
 async function pullCalendar(app){
  const s=stage;if(!active(s)||s.app!==app||!s.adapter)return false;
  if(s.readFlight)return s.readFlight;
  const work=(async()=>{
   try{
    await s.adapter.pullCalendar(()=>{if(active(s))applyCalendar(s);});
    return active(s);
   }catch(e){
    if(active(s)){applyCalendar(s);say(s,'Calendar read not confirmed. Last good account cache retained.');}
    return false;
   }
  })();
  s.readFlight=work;renderCalendar(s);
  try{return await work;}finally{
   if(s.readFlight===work)s.readFlight=null;
   if(active(s))applyCalendar(s);
  }
 }
 function calendarValue(app,path,fallback){return stage?.app===app&&stage.calendar&&Object.hasOwn(stage.calendar,path)?clone(stage.calendar[path]):fallback;}
 async function reviewPush(app,force){
  const s=stage;if(!active(s)||s.app!==app)return false;
  if(!s.writer){say(s,'Guest preview is local only. No shared requests were sent.');return false;}
  requireStored(s);
  // Even the original force button only fetches reviewable snapshots.
  const cycles=await s.writer.inventory('cycles'),garbage=await s.writer.inventory('garbage');
  if(!active(s))return false;
  s.inventory={cycles,garbage};
  say(s,force?'Force push replaced by explicit review. No shared write sent.':'Review current shared schedules. No shared write sent.');
  renderRecovery(s);return false;
 }
 async function bind(owner){
  if(stage?.owner===owner)return stage;
  const previous=stage;
  F.selectOwner(owner);const scope=accounts.bind(owner);
  const unsaved=pendingByOwner.get(owner)||[];pendingByOwner.set(owner,unsaved);
  const s={owner,scope,writer:null,adapter:null,app:null,calendar:{},calendarDetails:{},readFlight:null,unsaved,flight:null,inventory:{},reviews:new Map(),results:new Map(),busy:false,message:'Synthetic caller preparation — no hosted writes.',storageBlocked:false,storageStatus:'ready',loadedLocal:null,initializing:true,recoverySeq:0,recoveryFlight:null};
  s.token=++token;s.editSeq=0;s.transition=false;stage=s;
  if(realRuntime&&root){root.unmount();root=null;previous?.mountResolve?.(false);}
  // Remove the previous owner's private controls/evidence before awaiting
  // IndexedDB. A late completion must never populate another account.
  for(const id of ['cycles','garbage','shared-actions','recovery','calendar-read-status','calendar-effective','calendar-read'])$(id).replaceChildren();
  $('account').textContent=owner===F.A?'Synthetic account A':owner===F.B?'Synthetic account B':'Guest — local only';
  say(s,'Opening saved Sukkiri records…');
  if(scope){
   const adapter=SkN5CAdapter.SukkiriHub(F.sb,{scope,storage:localStorage,locks:navigator.locks,project:v=>project(s.app,v)});
   s.adapter=adapter;s.writer=adapter.writer;
   try{const cached=adapter.calendarState();s.calendar=cached.values;s.calendarDetails=cached.details;}catch(e){s.message='Calendar cache needs review; original bytes retained.';}
  }
  try{
   if(s.writer){const v=await s.writer.inspectStorage();s.loadedLocal=v.state.local;s.storageStatus=v.status;}
   else s.loadedLocal=JSON.parse(localStorage.getItem(guestKey)||'null');
  }catch(e){s.message='Saved original bytes require review. '+e.message;s.storageBlocked=true;}
  if(!active(s))return null;
  if(realRuntime){if(!await mountRuntime(s)||!active(s))return null;}
  else{
   s.app=new SkN5CComponent();
   // Restore unsaved private local changes for the same owner only.
   if(unsaved.length)s.app.state={...s.app.state,...clone(unsaved.at(-1).after)};
  }
  if(!s.storageBlocked)s.message='Synthetic caller preparation — no hosted writes.';
  render(s);if(s.recoveryFlight)await s.recoveryFlight;
  if(active(s)){s.initializing=false;if(unsaved.length)say(s,'Unsaved work for this account — copy or retry.');}
  return s;
 }
 function button(host,label,kind,fn,id,s=stage){
  const b=el('button',label);b.type='button';b.dataset.action=kind;if(id!==undefined)b.dataset.item=String(id);
  b.onclick=async()=>{if(!active(s)||s.busy)return;s.busy=true;b.disabled=true;
   try{await fn();if(active(s)&&s.flight)await s.flight;if(active(s)&&kind!=='copy-private')render(s);}
   catch(e){if(active(s)){say(s,e.message||'Operation not confirmed. Original draft retained.');renderRecovery(s);}}
   finally{s.busy=false;b.disabled=false;}
  };host.appendChild(b);return b;
 }
 function input(host,label,id,type='text'){
  const l=el('label',label),n=el('input');n.id=id;n.type=type;l.appendChild(n);host.appendChild(l);return n;
 }
 function event(id,extra={}){return {currentTarget:{dataset:{id,...extra}}};}
 function render(s){
  if(!active(s))return;
  $('account').textContent=s.owner===F.A?'Synthetic account A':s.owner===F.B?'Synthetic account B':'Guest — local only';
  $('status').textContent=s.message;
  const app=s.app,view=app.renderVals(),g=app.garbageVals(app.state),log=app.logVals(app.state);
  const cycleHost=$('cycles'),garbageHost=$('garbage');cycleHost.replaceChildren();garbageHost.replaceChildren();
  if(realRuntime){
   // Editing happens only in the actual rendered Sukkiri component.
   // These staging buttons are explicit shared-writer review controls.
   if(s.writer){
    const stageLocal=async(path,id)=>{
     requireStored(s);
     const before=s.editorLocal??snapshot(app);
     // Establish a baseline before awaiting; never overwrite a newer
     // optimistic editor snapshot with the completed staging result.
     if(s.editorLocal===null)s.editorLocal=clone(before);
     await s.writer.stageItem(path,id,before);
    };
    for(const c of app.state.cycles)button(cycleHost,'Review '+c.name,'stage-cycle',()=>stageLocal('cycles','sk_'+c.id),c.id,s);
    for(const g of app.state.garbage)button(garbageHost,'Review '+g.label,'stage-garbage',()=>stageLocal('garbage',g.id),g.id,s);
   }
   const actions=$('shared-actions');actions.replaceChildren();
   const pull=el('button','Read Calendar practical data');pull.type='button';pull.dataset.action='pull';pull.onclick=()=>{if(active(s))void app.pullCalAway();};actions.appendChild(pull);
   renderCalendar(s);renderRecovery(s);return;
  }
  for(const row of view.todayTasks){
   const item=el('div',undefined,'item');item.appendChild(el('strong',row.name),el('p',row.sub+' · '+row.wkMark));
   button(item,'Mark done','done',()=>view.markDone(event(row.id)),row.id,s);
   button(item,'Toggle weekend','weekend',()=>view.toggleWk(event(row.id)),row.id,s);
   button(item,'Remove cycle','delete-cycle',()=>view.deleteCycle(event(row.id)),row.id,s);
   if(s.writer)button(item,'Review this local cycle','stage-cycle',async()=>{requireStored(s);await s.writer.stageItem('cycles','sk_'+row.id,snapshot(app));say(s,'Local cycle draft retained. Review exact server identity.');},row.id,s);
   cycleHost.appendChild(item);
  }
  const add=el('div',undefined,'item'),name=input(add,'New cycle name','cycle-name'),days=input(add,'Interval (days)','cycle-days','number');days.value='7';
  button(add,'Add cycle','add-cycle',async()=>{
   view.onField({currentTarget:{dataset:{field:'cycleName'},value:name.value}});
   if(s.flight)await s.flight;requireStored(s);
   app.renderVals().onField({currentTarget:{dataset:{field:'cycleDays'},value:days.value}});
   if(s.flight)await s.flight;requireStored(s);app.renderVals().addCycle();
  },undefined,s);cycleHost.appendChild(add);
  for(const cat of g.garbageCats){
   const item=el('div',undefined,'item');item.appendChild(el('strong',cat.jp?cat.jp+' / '+cat.label:cat.label),el('p',cat.summary));
   for(const chip of cat.dayChips)button(item,chip.label,'garbage-day',()=>g.toggleGDay(event(cat.id,{d:chip.d})),cat.id+':'+chip.d,s);
   for(const chip of cat.weekChips)button(item,'Week '+chip.label,'garbage-week',()=>g.toggleGWeek(event(cat.id,{w:chip.w})),cat.id+':'+chip.w,s);
   button(item,'Remove category','delete-garbage',()=>g.deleteGCat(event(cat.id)),cat.id,s);
   if(s.writer)button(item,'Review this local rule','stage-garbage',async()=>{requireStored(s);await s.writer.stageItem('garbage',cat.id,snapshot(app));say(s,'Local garbage draft retained. Review exact server identity.');},cat.id,s);
   garbageHost.appendChild(item);
  }
  const addG=el('div',undefined,'item'),label=input(addG,'New garbage label','garbage-label'),jp=input(addG,'Japanese label (optional)','garbage-jp');
  button(addG,'Add category','add-garbage',async()=>{
   app.renderVals().onField({currentTarget:{dataset:{field:'gLabel'},value:label.value}});if(s.flight)await s.flight;requireStored(s);
   app.renderVals().onField({currentTarget:{dataset:{field:'gJp'},value:jp.value}});if(s.flight)await s.flight;requireStored(s);
   app.garbageVals(app.state).addGCat();
  },undefined,s);garbageHost.appendChild(addG);
  const actions=$('shared-actions');actions.replaceChildren();
  button(actions,'Push cycles to calendar (review only)','force',()=>log.pushNow(),undefined,s);
  // Read-only refresh does not occupy the writer's busy flag or re-render
  // forms while an independent collection is slow.
  const pull=el('button','Read Calendar practical data');pull.type='button';pull.dataset.action='pull';
  pull.onclick=()=>{if(active(s))void app.pullCalAway();};actions.appendChild(pull);
  renderCalendar(s);renderRecovery(s);
 }
 function renderRecovery(s){
  if(!active(s)||!s.app)return;
  const seq=++s.recoverySeq;
  const work=(async()=>{
   let inspected=null,error=null;
   try{if(s.writer)inspected=await s.writer.inspectStorage();}catch(e){error=e;}
   if(!active(s)||seq!==s.recoverySeq)return;
   s.storageStatus=inspected?inspected.status:'blocked';
   renderRecoveryView(s,inspected,error);
  })();
  s.recoveryFlight=work;
  work.then(()=>{if(s.recoveryFlight===work)s.recoveryFlight=null;},()=>{if(s.recoveryFlight===work)s.recoveryFlight=null;});
  return work;
 }
 function renderRecoveryView(s,inspected,error){
  const host=$('recovery');host.replaceChildren();
  if(['sukkiri_v1','calapp_sukkiri','akatsuki_seen_sukkiri','sukkiri_timers'].some(k=>localStorage.getItem(k)!==null))
   host.appendChild(el('p','Legacy unscoped data exists. Original bytes are untouched and not assigned to this account.'));
  if(s.unsaved.length||s.storageBlocked){
   host.appendChild(el('p','Local work is not durably stored. Keep this page open and copy it before reloading.'));
   const t=el('textarea');t.readOnly=true;t.value=JSON.stringify(s.unsaved,null,2);t.setAttribute('aria-label','Copy unsaved Sukkiri work');host.appendChild(t);
   button(host,'Retry local storage','retry-storage',()=>drain(s),undefined,s);
  }
  if(realRuntime)for(const p of photoList(s)){
   const card=el('div',undefined,'item');card.appendChild(el('p',p.url?'Completed photo awaiting original-owner review: '+p.area+' / '+p.kind:'Photo compression in progress for this owner.'));
   if(p.url){
    const img=el('img');img.src=p.url;img.alt='Completed '+p.area+' '+p.kind+' photo awaiting review';
    img.style.cssText='display:block;max-width:100%;max-height:160px;object-fit:contain';card.appendChild(img);
    button(card,'Attach reviewed photo to this account','attach-late-photo',async()=>{
     if(confirm('Attach this completed photo to the original account and area?'))await enqueuePhoto(s,p,true);
    },p.area+':'+p.kind,s);
    button(card,'Copy completed photo data','copy-private',async()=>{
     const t=el('textarea');t.readOnly=true;t.value=p.url;t.setAttribute('aria-label','Copy completed photo');card.appendChild(t);t.select();
    },p.area+':'+p.kind,s);
   }
   host.appendChild(card);
  }
  if(!s.writer){host.appendChild(el('p','Guest preview never sends shared writes.'));return;}
  if(error){host.appendChild(el('p',error.message));return;}
  const st=inspected.state;
  if(inspected.status!=='ready'){
   host.appendChild(el('p',inspected.status==='legacy'?'Saved inline private records need a lossless move to independent storage.':
    inspected.status==='staged'?'An exact private update is staged but its recovery journal has not committed. Original work remains intact.':
    'Private data and journal are committed. Confirm storage cleanup before further changes.'));
   button(host,inspected.status==='legacy'?'Separate saved private records':'Resume exact private storage transition','resume-private',async()=>{
    if(!confirm('Resume this exact local storage transition? No shared request will be sent.'))return;
    if(s.flight||s.transition)throw Error('Local save is in progress; retain the original transition and retry.');
    const editSeq=s.editSeq;s.transition=true;
    let v;
    try{
     v=await s.writer.resumeStorage();if(!active(s))return;
     s.storageStatus=v.status;s.reviews.clear();s.results.clear();s.inventory={};
     if(v.kind==='capture'&&s.unsaved.length&&same(s.unsaved[0].after,v.state.local))s.unsaved.shift();
     if(!s.unsaved.length&&v.state.local!==null&&(!realRuntime||s.editSeq===editSeq)){
      setApp(s,{...clone(v.state.local),cloud:s.app.state.cloud,form:{...v.state.local.form,cloudEmail:'',cloudPass:''}});
      if(realRuntime)s.editorLocal=clone(v.state.local);
     }
    }finally{s.transition=false;}
    if(s.unsaved.length&&v.status==='ready')await drain(s);
    if(!active(s))return;
    if(!s.unsaved.length){
     if(realRuntime&&v.status==='ready')s.app.setState({saveErr:''});
     say(s,v.status==='ready'?'Private storage transition confirmed. No shared request sent.':'Private records committed; storage cleanup still needs review.');
    }
   },undefined,s);
   if(inspected.kind)button(host,'Show copyable staged transition','copy-private',async()=>{
    const v=await s.writer.exportStorageTransition();if(!active(s))return;
    const t=el('textarea');t.readOnly=true;t.value=JSON.stringify(v);t.setAttribute('aria-label','Copy staged Sukkiri transition');host.appendChild(t);t.select();
   },undefined,s);
   // Keep saved drafts visible as evidence, but do not display actions
   // that could prepare or send while a local transition is unresolved.
   host.append(el('h3','Retained recovery journal'),pre({drafts:st.drafts,history:st.history,bases:st.bases}));
   return;
  }
  for(const path of ['cycles','garbage']){
   const v=s.inventory[path];if(!v)continue;
   const item=el('div',undefined,'item');item.append(el('h3','Reviewed '+path+' inventory'),pre(v));
   if(path==='garbage'&&v.records.some(x=>x.target.key===''&&x.record.deleted_at===null)){
    if(v.records.length===1){
     const b=v.records[0],issue=C.publicationIssue(b.target,{op:'migrate_garbage'},b);
     if(issue)item.appendChild(el('p','Legacy scalar conversion blocked. '+issue+' Original scalar is unchanged.'));
     else button(item,'Prepare exact legacy scalar conversion','migrate',async()=>{
      requireStored(s);if(!confirm('Convert only the reviewed original scalar; keep its tombstone and exact values?'))return;
      await s.writer.prepareMigration(v);say(s,'Conversion request retained. Send explicitly.');
     },undefined,s);
    }else item.appendChild(el('p','Mixed legacy scalar/item representations require reconciliation. No automatic cleanup.'));
   }
   host.appendChild(item);
  }
  host.appendChild(el('h3','Saved schedule drafts ('+st.drafts.length+')'));
  for(const d of st.drafts){
   const item=el('div',undefined,'item');item.dataset.draft=d.id;
   item.append(el('strong',d.path+' / '+(d.itemId||'legacy scalar')+(d.intent?' — original request pending':' — local draft')),pre(d.desired));
   const garbageRemoval=d.path==='garbage'&&d.desired.op==='remove',heldRemoval=d.hold&&garbageRemoval;
   const legacyBare=garbageRemoval&&d.intent&&!Object.hasOwn(d.intent.change,'replacement');
   if(d.hold)item.appendChild(el('p',heldRemoval?
    'Originally held when no weekdays remained. Recover only after a different configured local rule is published and confirmed.':
    'No garbage weekdays configured when edited. Held locally; Calendar fallback preserved.'));
   const review=s.reviews.get(d.id),displayed=s.results.get(d.id);
   if(!d.intent){
    const localIssue=C.publicationIssue(C.target(d.path,d.itemId),d.desired,d.base);
    if(localIssue)item.appendChild(el('p',localIssue));
    const fresh=st.history.some(h=>['rejected-local-only','rejected-corrected','rejected-removal-reopened'].includes(h.resolution)&&h.draft.path===d.path&&h.draft.itemId===d.itemId);
    if(fresh)item.appendChild(el('p','Review the current server inventory again after the definitive rejection.'));
    if(d.base&&d.path==='cycles'&&!fresh&&!localIssue)button(item,'Prepare captured revision','prepare-captured',async()=>{requireStored(s);await s.writer.prepare(d.id);say(s,'Captured revision request retained. Send explicitly.');},d.id,s);
    button(item,'Review exact server row and proposed payload','review-draft',async()=>{
     requireStored(s);s.reviews.delete(d.id);
     const v=await s.writer.inventory(d.path);if(!active(s))return;s.inventory[d.path]=v;
     const p=await s.writer.review(d.id,v);if(active(s)){s.reviews.set(d.id,p);say(s,'Compare the displayed exact server row and proposed payload.');}
    },d.id,s);
    if(review){
     item.append(el('p','Exact reviewed row and proposed payload'),pre(review));
     if(review.release)item.appendChild(el('p','The displayed replacement must remain configured locally and confirmed remotely. Its exact key and revision are bound to the removal at the server. Preparation and first send recheck both rows.'));
     if(!localIssue&&(garbageRemoval?!!review.release:!d.hold))button(item,garbageRemoval?'Prepare reviewed guarded deletion':'Prepare this reviewed request','prepare-reviewed',async()=>{
      requireStored(s);
      if(!confirm(garbageRemoval?'Prepare removal of the displayed original row using the displayed confirmed replacement? No deletion is sent yet.':'Prepare this exact payload against the displayed revision?'))return;
      await s.writer.prepare(d.id,review);say(s,'Original request retained. Send explicitly.');
     },d.id,s);
    }
    button(item,'Keep local only (retain history)','local-only',async()=>{requireStored(s);await s.writer.localOnly(d.id);say(s,'Original local draft retained in history.');},d.id,s);
   }else{
    item.appendChild(pre(d.intent));
    const issue=C.publicationIssue(d.intent.target,d.intent.change,d.base);
    if(issue)item.appendChild(el('p','Previously prepared request: '+issue+' Do not change its UUID or payload. Retry the exact original request to resolve its outcome.'));
    if(d.release){
     item.append(el('p',d.release.attempted?'Deletion may have been dispatched. Retry only its original request.':legacyBare?'Unsent legacy bare deletion. Reopen it for a fresh guarded review; do not send it.':'Unsent guarded deletion. Replacement and target must still match before first dispatch.'),pre(d.release));
     if(!d.release.attempted)button(item,'Reopen unsent deletion for review','reset-held-deletion',async()=>{
      requireStored(s);
      if(!confirm('Archive this unsent preparation and reopen the original deletion for a fresh review?'))return;
      await s.writer.resetHeldDeletion(d.id);s.reviews.delete(d.id);s.results.delete(d.id);
      say(s,'Unsent preparation retained in history. Review the deletion again.');
     },d.id,s);
    }else if(legacyBare)item.appendChild(el('p','Legacy removal without a dispatch marker: outcome may be uncertain. Retry its exact original bare request; never silently add a guard.'));
    if(!(legacyBare&&d.release&&!d.release.attempted))button(item,'Send / retry original request','send',async()=>{
     requireStored(s);s.results.delete(d.id);const r=await s.writer.run(d.id);if(active(s)){s.results.set(d.id,r);say(s,r.result.status==='rejected'?(r.result.rejection_code==='collection_capacity'?'Collection capacity rejection confirmed. Local work retained; publication was refused.':'Definitive rejection confirmed. Review the original request and current server data.'):r.result.status==='conflict'?'Conflict. Compare current server data.':'Receipt confirmed. Review current server data before closing.');}
    },d.id,s);
    if(displayed){
     item.append(el('strong',displayed.result.status==='rejected'?'Definitive rejection — original request and current state':displayed.result.status==='conflict'?'Conflict — current state':'Saved receipt — current state'),pre(displayed));
     const resolve=async action=>{requireStored(s);await s.writer.resolve(d.id,displayed,action);if(active(s)){s.results.delete(d.id);s.reviews.delete(d.id);say(s,action==='reapply'?'Original request archived; review new draft before preparing.':'Original intent retained in history. Private Sukkiri history was not rewritten.');}};
     if(displayed.result.status==='saved')button(item,'Confirm displayed result','confirm',()=>resolve('confirm'),d.id,s);
     else if(displayed.result.status==='rejected'){
      if(displayed.result.rejection_code==='collection_capacity')item.appendChild(el('p','Collection capacity hold: this publication would exceed the reviewed retained-row or byte limit. Local work remains saved. Removing an item retains its tombstone and does not free a row slot. Do not clear saved data. The original UUID cannot become saved; a later fresh publication requires explicit review.'));
      item.appendChild(el('p',d.desired.op==='migrate_garbage'?
       'Conversion was rejected, not confirmed. Archive the exact rejection and review a newly fetched inventory before considering another migration.':
       'The original UUID cannot become saved. Keep the local work or select a different draft saved through the local editor. Retry the original to refresh its proof after any local edit.'));
      const replacementRejected=garbageRemoval&&['replacement_required','replacement_changed'].includes(displayed.result.rejection_code);
      if(replacementRejected)item.appendChild(el('p','The server did not remove the original rule. The original guard cannot be changed on this UUID. A new explicit replacement review can reopen the same local removal.'));
      const close=async(action,correctedId)=>{
       requireStored(s);
       if(!confirm(action==='review-removal-again'?'Archive the exact rejection and reopen the original local removal for a fresh target and replacement review? Nothing will be sent.':action==='correct-rejected'?'Archive the exact rejection and retain the displayed corrected draft for fresh review? Nothing will be sent.':'Archive the exact rejection and retain local work? Nothing will be sent.'))return;
       await s.writer.resolve(d.id,displayed,action,correctedId);
       if(!active(s))return;
       s.results.delete(d.id);s.reviews.clear();s.inventory={};
       say(s,action==='review-removal-again'?'Exact rejection archived. Removal reopened without a request; review the current target and replacement before preparing a new UUID.':action==='correct-rejected'?'Exact rejection archived. Corrected draft retained; review the current server inventory before preparing a new UUID.':'Exact rejection archived. Original local work and private history retained; no correction sent.');
      };
      button(item,'Keep local only; archive definitive rejection','keep-rejected',()=>close('keep-rejected'),d.id,s);
      if(replacementRejected&&st.local&&!st.local.garbage.some(g=>g.id===d.itemId)&&!st.drafts.some(x=>x.id!==d.id&&x.path===d.path&&x.itemId===d.itemId))
       button(item,'Archive rejection and review removal again','review-removal-again',()=>close('review-removal-again'),d.id,s);
      if(d.desired.op!=='migrate_garbage')for(const n of st.drafts.filter(x=>x.id!==d.id&&!x.intent&&x.path===d.path&&x.itemId===d.itemId&&!same(x.desired,d.desired))){
       const choice=el('div',undefined,'item');choice.append(el('p','Corrected saved draft '+n.id),pre(n));
       const b=button(choice,'Archive rejection and retain this corrected draft','correct-rejected',()=>close('correct-rejected',n.id),d.id,s);
       b.dataset.correction=n.id;item.appendChild(choice);
      }
     }else{
      button(item,'Keep server value; retain draft history','keep',()=>resolve('keep'),d.id,s);
      if(d.desired.op!=='migrate_garbage')button(item,'Reapply after new explicit review','reapply',()=>resolve('reapply'),d.id,s);
     }
    }
   }
   host.appendChild(item);
  }
  if(st.history.length){const detail=el('details');detail.appendChild(el('summary','Retained history ('+st.history.length+')'));
   const capacityHistory=st.history.filter(h=>h.rejection?.rejection_code==='collection_capacity');
   if(capacityHistory.length)host.appendChild(el('p','Retained capacity rejection history: '+capacityHistory.length+' earlier publication attempt(s) were refused. Exact evidence is preserved; this history does not establish current server capacity.'));
   detail.appendChild(pre(st.history));host.appendChild(detail);}
 }
 window.SkN5CPreview={load:initial,save,bind,reviewPush,pullCalendar,calendarValue,runtimeActive,runtimeMount,runtimeUnmount,runtimeUpdate,runtimePhoto,
  runtimeStats:()=>({...lifecycle}),
  fixture:F,get app(){return stage?.app;},get writer(){return stage?.app?stage.writer:null;},get context(){return stage;},snapshot:()=>snapshot(stage.app)};
 $('sign-a').onclick=()=>bind(F.A);$('sign-b').onclick=()=>bind(F.B);$('guest').onclick=()=>bind(null);
 window.addEventListener('storage',e=>{
  const s=stage;if(!active(s)||!s.writer||!s.app)return;
  if(e.key===s.writer.storageKey)renderRecovery(s);
  if(s.adapter.isCalendarCacheKey(e.key))applyCalendar(s);
 });
 window.addEventListener('focus',()=>{const s=stage;if(active(s)&&s.app&&s.adapter){applyCalendar(s);renderRecovery(s);}});
 window.addEventListener('beforeunload',e=>{if([...pendingByOwner.values(),...photoByOwner.values()].some(x=>x.length)){e.preventDefault();e.returnValue='';}});
 void initRuntime().then(()=>bind(F.getOwner())).catch(e=>{$('status').textContent='Runtime initialization failed: '+e.message;console.error(e);});
})();
