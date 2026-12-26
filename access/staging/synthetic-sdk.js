/* Isolated synthetic RPC fixture. This is not a server authorization test. */
(function(root){
 'use strict';
 const C=typeof module==='object'&&module.exports?require('./sukkiri-writer.js'):root.SkN5C;
 const A='10000000-0000-4000-8000-000000000002',B='10000000-0000-4000-8000-000000000003';
 const clone=C.clone,same=C.same;
 function server(storage){
  const key='sk-n5c-synthetic-server',calls=[];
  const get=()=>{const s=JSON.parse(storage.getItem(key)||'{"seq":0,"rows":{},"receipts":{}}');s.rejections??={};return s;};
  const save=s=>storage.setItem(key,JSON.stringify(s));
  const address=t=>JSON.stringify([t.doc,t.path,t.key]);
  const revision=n=>n.toString(16).padStart(32,'0');
  let offline=false,lost=false,malform=false,hold=null,remoteHold=null,dispatchHold=null,writeError=null,rejectNext=null,candidate29=false,candidate30=false;
  const remoteOverrides=new Map();
  const ok=data=>({data:clone(data),error:null}),err=(code,message)=>({data:null,error:{code,message}});
  function snap(s,owner,t){
   const row=s.rows[owner]?.[address(t)]||null;
   if(row&&row.owner_app!==t.app)throw Error('foreign writer');
   return {protocol:C.protocol,owner,target:clone(t),revision:row?revision(row.seq):null,record:row?clone(row):null};
  }
  function list(s,owner,path){
   return {protocol:C.protocol,owner,app:'sukkiri',path,records:Object.values(s.rows[owner]||{}).filter(r=>r.doc===C.doc&&r.path===path&&r.owner_app==='sukkiri')
    .map(r=>snap(s,owner,C.target(path,r.item_key))).sort((a,b)=>a.target.key.localeCompare(b.target.key))};
  }
  function mutate(s,owner,t,c){
   s.rows[owner]??={};const old=s.rows[owner][address(t)]||null;
   if(c.op==='remove'&&!old)throw Error('absent item');
   if(old&&old.owner_app!==t.app)throw Error('foreign writer');
   const seq=++s.seq,row={user_id:owner,doc:t.doc,path:t.path,item_key:t.key,owner_app:t.app,updated_by:t.app,
    value:c.op==='put'?clone(c.value):clone(old.value),seq,deleted_at:c.op==='remove'?'2026-11-29T00:00:00Z':null,updated_at:'2026-11-29T00:00:00Z'};
   s.rows[owner][address(t)]=row;return snap(s,owner,t);
  }
  function collection(s,owner,path){
   const records=Object.values(s.rows[owner]||{}).filter(r=>r.doc===C.doc&&r.path===path&&r.owner_app==='cal')
    .map(r=>snap(s,owner,{doc:r.doc,app:r.owner_app,path:r.path,key:r.item_key})).sort((a,b)=>a.target.key<b.target.key?-1:a.target.key>b.target.key?1:0);
   const live=records.filter(r=>r.record.deleted_at===null),hasScalar=live.some(r=>r.target.key===''),hasItems=records.some(r=>r.target.key!=='');
   const bad=records.some(r=>new TextEncoder().encode(r.target.key).length>1024||/[\x00-\x1f\x7f-\x9f]/.test(r.target.key)||path!=='garbage'&&r.target.key!=='');
   const max=records.length?Math.max(...records.map(r=>r.record.seq)):null;
   return {protocol:'calendar.shared.collection.v1',owner,consumer:'sukkiri',source_app:'cal',doc:C.doc,path,
    status:!records.length?'absent':bad?'unreviewed':hasScalar&&hasItems?'mixed':!live.length?'deleted':hasScalar?'scalar':'items',
    revision:max===null?null:revision(max),max_seq:max,records};
  }
  async function rpc(owner,name,args){
   calls.push({owner,name,args:clone(args)});
   if(![A,B].includes(owner))return err('42501','synthetic owner required');
   if(offline)return err('NETWORK','Synthetic offline');
   if(name==='ga_calendar_shared_write'&&dispatchHold){const h=dispatchHold;dispatchHold=null;h.started();await h.wait;}
   const s=get();
   try{
    if(name==='ga_calendar_collection_read'){
     const path=args.p_path;
     if(args.p_consumer!=='sukkiri'||!['away','done','overrides','block','show','wm','garbage'].includes(path))return err('22023','Unreviewed collection');
     const result=remoteOverrides.get(owner+':'+path)||ok(collection(s,owner,path));
     if(remoteHold&&remoteHold.path===path){const h=remoteHold;remoteHold=null;h.started();await h.wait;}
     return clone(result);
    }
    if(name==='ga_calendar_shared_list')return ok(list(s,owner,args.p_path));
    if(name==='ga_calendar_shared_read')return ok(snap(s,owner,args.p_target));
    if(name!=='ga_calendar_shared_write')return err('42501','unreviewed synthetic RPC');
    if(writeError){const code=writeError;writeError=null;return err(code,'Synthetic uncertain write error');}
    const {p_target:t,p_expected_revision:rev,p_change:c,p_request_id:id}=args;
    if(t.app!=='sukkiri'||t.doc!==C.doc||!['cycles','garbage'].includes(t.path))return err('42501','unreviewed target');
    const current=snap(s,owner,t),receipt=s.receipts[owner+':'+id],rejected=s.rejections[owner+':'+id],envelope={protocol:C.protocol,owner,target:t,request_id:id,expected_revision:rev,change:c};
    let result;
    if(receipt){
     if(!same(receipt.envelope,envelope))return err('22023','original calendar request changed');
     result={...envelope,status:'saved',replayed:true,applied_revision:receipt.applied_revision,applied_items:receipt.applied_items,current};
    }else if(rejected){
     if(!same(rejected.envelope,envelope))return err('22023','original calendar request changed');
     result={...envelope,status:'rejected',replayed:true,rejection_code:rejected.reason,rejected_revision:rev,current};
    }else if(rev!==current.revision)result={...envelope,status:'conflict',replayed:false,current};
    else{
     // Bounded synthetic reproduction, not the real SQL validator.
     let reason=rejectNext;rejectNext=null;
     if(!reason&&c.op==='remove'&&(!current.record||current.record.deleted_at!==null))reason='not_live_item';
     if(!reason&&t.path==='garbage'&&t.key!==''&&list(s,owner,'garbage').records.some(r=>r.target.key===''&&r.record.deleted_at===null))reason='legacy_reconciliation';
     // Candidate 30 guard: inspect the actual fixture row only at
     // dispatch, after the caller's last independent read. Candidate 29
     // mode exists solely to seed historical receipts in native tests.
     if(!reason&&c.op==='remove'&&t.path==='garbage'){
      if(candidate29){if(Object.keys(c).length!==1)reason='not_live_item';}
      else{
       const g=c.replacement,valid=g&&typeof g==='object'&&!Array.isArray(g)&&Object.keys(c).length===2&&
        Object.keys(g).length===2&&typeof g.key==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(g.key)&&
        g.key!==t.key&&typeof g.revision==='string'&&/^[0-9a-f]{32}$/.test(g.revision);
       if(!valid)reason='replacement_required';
       else{
        const b=snap(s,owner,C.target('garbage',g.key)),v=b.record?.value;
        if(b.revision!==g.revision||!b.record||b.record.deleted_at!==null||v?.id!==g.key||
         typeof v.label!=='string'||!Array.isArray(v.days)||!v.days.length||!v.days.every(n=>Number.isInteger(n)&&n>=0&&n<=6)||
         !Array.isArray(v.weeks)||!v.weeks.every(n=>Number.isInteger(n)&&n>=1&&n<=5)||
         Object.hasOwn(v,'short')&&typeof v.short!=='string'||
         !(v.icon==null||v.icon===''||['flame','recycle','bottle','can','paper','trash','leaf','box','battery','glass'].includes(v.icon))||
         !(v.color==null||typeof v.color==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.color)))
         reason='replacement_changed';
       }
      }
     }
     let values=[];
     if(!reason&&c.op==='migrate_garbage'){
      if(list(s,owner,'garbage').records.some(r=>r.target.key!==''))reason='legacy_reconciliation';
      else try{values=C.migrationValues(current);}catch{reason='legacy_reconciliation';}
     }
     // Synthetic candidate-31 value refusal. Historical receipts are
     // looked up before this branch; legacy modes seed pre-31 evidence
     // only in regression tests. Real SQL is tested in Commonplace.
     if(!reason&&!candidate29&&!candidate30)try{
      if(c.op==='put')C.checkPublishValue(t.path,c.value);
      if(c.op==='migrate_garbage')for(const v of values)C.checkPublishValue('garbage',v);
     }catch{reason='invalid_value';}
     if(!reason&&t.path==='cycles'&&c.op==='put'&&list(s,owner,'cycles').records.some(r=>r.target.key!==t.key&&r.record.value?.id===c.value.id&&
      (r.record.deleted_at===null||current.record===null)))reason='duplicate_cycle';
     if(reason){
      s.rejections[owner+':'+id]={envelope:clone(envelope),reason};save(s);
      result={...envelope,status:'rejected',replayed:false,rejection_code:reason,rejected_revision:rev,current};
     }else{
      const applied=values.map(v=>mutate(s,owner,C.target('garbage',v.id),{op:'put',value:v}));
      const after=mutate(s,owner,t,c.op==='migrate_garbage'?{op:'remove'}:c);
      s.receipts[owner+':'+id]={envelope:clone(envelope),applied_revision:after.revision,applied_items:clone(applied)};
      save(s);result={...envelope,status:'saved',replayed:false,applied_revision:after.revision,applied_items:applied,current:after};
     }
    }
    if(hold){const h=hold;hold=null;h.started();await h.wait;}
    if(lost){lost=false;return err('NETWORK','Synthetic reply lost');}
    if(malform){malform=false;result={...result,request_id:'wrong'};}
    return ok(result);
   }catch(e){return err('22023','Synthetic contract: '+e.message);}
  }
  return {rpc,A,B,calls:()=>clone(calls),state:get,snapshot:(owner,t)=>snap(get(),owner,t),
   collection:(owner,path)=>clone(collection(get(),owner,path)),
   overrideCollection(owner,path,result){const k=owner+':'+path;if(result===null)remoteOverrides.delete(k);else remoteOverrides.set(k,clone(result));},
   holdNextRemote(path='away'){let release,started;const wait=new Promise(r=>release=r),begun=new Promise(r=>started=r);remoteHold={path,wait,started};return {begun,release};},
   purge(owner,t){const s=get();delete s.rows[owner]?.[address(t)];save(s);},
   legacy(owner,t,c){const s=get(),r=mutate(s,owner,t,c);save(s);return r;},
   offline(v){offline=!!v;},loseNextReply(){lost=true;},malformNextReply(){malform=true;},failNextWrite(code){writeError=code;},rejectNextWrite(code){rejectNext=code;},
   useCandidate29(v){candidate29=!!v;},useCandidate30(v){candidate30=!!v;},
   holdNextDispatch(){let release,started;const wait=new Promise(r=>release=r),begun=new Promise(r=>started=r);dispatchHold={wait,started};return {begun,release};},
   holdNextWrite(){let release,started;const wait=new Promise(r=>release=r),begun=new Promise(r=>started=r);hold={wait,started};return {begun,release};}};
 }
 function browserFixture(storage,sessionStorage){
  if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))throw Error('N5C preview requires loopback.');
  const db=server(storage),SESSION='sk-n5c-synthetic-owner';
  db.offline(sessionStorage.getItem('sk-n5r-d1-offline')==='1');
  const getOwner=()=>[A,B].includes(sessionStorage.getItem(SESSION))?sessionStorage.getItem(SESSION):null;
  const selectOwner=o=>{if(o!==null&&![A,B].includes(o))throw Error('Synthetic account required.');if(o)sessionStorage.setItem(SESSION,o);else sessionStorage.removeItem(SESSION);};
  function builder(fn){
   let headers={},signal=null;
   const b={setHeader(k,v){headers[k]=v;return b;},abortSignal(s){signal=s;return b;},
    then(yes,no){return Promise.resolve().then(()=>{if(signal?.aborted)throw Error('Synthetic request aborted');return fn(headers);}).then(yes,no);}};
   return b;
  }
  const ownerFrom=h=>h.Authorization?.replace('Bearer synthetic:','');
  const sb={
   auth:{getSession:async()=>({data:{session:getOwner()?{user:{id:getOwner(),is_anonymous:false},access_token:'synthetic:'+getOwner()}:null},error:null})},
   rpc:(n,a)=>builder(h=>db.rpc(ownerFrom(h),n,a)),
   from(){throw Error('Grouped views and private tables are unavailable in N5R-D1.');}
  };
  return {...db,sb,getOwner,selectOwner,offline(v){db.offline(v);if(v)sessionStorage.setItem('sk-n5r-d1-offline','1');else sessionStorage.removeItem('sk-n5r-d1-offline');}};
 }
 const api={A,B,server,browserFixture};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.SkN5CMock=api;
})(typeof globalThis!=='undefined'?globalThis:this);
