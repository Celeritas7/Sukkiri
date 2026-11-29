/* Isolated synthetic RPC fixture. This is not a server authorization test. */
(function(root){
 'use strict';
 const C=typeof module==='object'&&module.exports?require('./sukkiri-writer.js'):root.SkN5C;
 const A='10000000-0000-4000-8000-000000000002',B='10000000-0000-4000-8000-000000000003';
 const clone=C.clone,same=C.same;
 function server(storage){
  const key='sk-n5c-synthetic-server',calls=[];
  const get=()=>JSON.parse(storage.getItem(key)||'{"seq":0,"rows":{},"receipts":{}}');
  const save=s=>storage.setItem(key,JSON.stringify(s));
  const address=t=>JSON.stringify([t.doc,t.path,t.key]);
  const revision=n=>n.toString(16).padStart(32,'0');
  let offline=false,lost=false,malform=false,hold=null;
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
  async function rpc(owner,name,args){
   calls.push({owner,name,args:clone(args)});
   if(![A,B].includes(owner))return err('42501','synthetic owner required');
   if(offline)return err('NETWORK','Synthetic offline');
   const s=get();
   try{
    if(name==='ga_calendar_shared_list')return ok(list(s,owner,args.p_path));
    if(name==='ga_calendar_shared_read')return ok(snap(s,owner,args.p_target));
    if(name!=='ga_calendar_shared_write')return err('42501','unreviewed synthetic RPC');
    const {p_target:t,p_expected_revision:rev,p_change:c,p_request_id:id}=args;
    if(t.app!=='sukkiri'||t.doc!==C.doc||!['cycles','garbage'].includes(t.path))return err('42501','unreviewed target');
    const current=snap(s,owner,t),receipt=s.receipts[owner+':'+id],envelope={protocol:C.protocol,owner,target:t,request_id:id,expected_revision:rev,change:c};
    let result;
    if(receipt){
     if(!same(receipt.envelope,envelope))return err('22023','original calendar request changed');
     result={...envelope,status:'saved',replayed:true,applied_revision:receipt.applied_revision,applied_items:receipt.applied_items,current};
    }else if(rev!==current.revision)result={...envelope,status:'conflict',replayed:false,current};
    else{
     let applied=[];
     if(t.path==='garbage'&&t.key!==''&&list(s,owner,'garbage').records.some(r=>r.target.key===''&&r.record.deleted_at===null))
      return err('22023','live legacy garbage requires reconciliation');
     if(c.op==='migrate_garbage'){
      if(list(s,owner,'garbage').records.some(r=>r.target.key!==''))return err('22023','mixed legacy garbage requires reconciliation');
      const values=C.migrationValues(current);
      applied=values.map(v=>mutate(s,owner,C.target('garbage',v.id),{op:'put',value:v}));
     }
     if(t.path==='cycles'&&c.op==='put'&&list(s,owner,'cycles').records.some(r=>r.target.key!==t.key&&r.record.value?.id===c.value.id&&
      (r.record.deleted_at===null||current.record===null)))return err('22023','duplicate cycle identity requires review');
     const after=mutate(s,owner,t,c.op==='migrate_garbage'?{op:'remove'}:c);
     s.receipts[owner+':'+id]={envelope:clone(envelope),applied_revision:after.revision,applied_items:clone(applied)};
     save(s);result={...envelope,status:'saved',replayed:false,applied_revision:after.revision,applied_items:applied,current:after};
    }
    if(hold){const h=hold;hold=null;h.started();await h.wait;}
    if(lost){lost=false;return err('NETWORK','Synthetic reply lost');}
    if(malform){malform=false;result={...result,request_id:'wrong'};}
    return ok(result);
   }catch(e){return err('22023','Synthetic contract: '+e.message);}
  }
  return {rpc,A,B,calls:()=>clone(calls),state:get,snapshot:(owner,t)=>snap(get(),owner,t),
   legacy(owner,t,c){const s=get(),r=mutate(s,owner,t,c);save(s);return r;},
   offline(v){offline=!!v;},loseNextReply(){lost=true;},malformNextReply(){malform=true;},
   holdNextWrite(){let release,started;const wait=new Promise(r=>release=r),begun=new Promise(r=>started=r);hold={wait,started};return {begun,release};}};
 }
 function browserFixture(storage,sessionStorage){
  if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))throw Error('N5C preview requires loopback.');
  const db=server(storage),SESSION='sk-n5c-synthetic-owner';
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
   from(table){
    if(table!=='akatsuki_docs')throw Error('Private and legacy tables are not available in the N5C fixture.');
    return {select(){return {eq(){return builder(h=>{
     const owner=ownerFrom(h);if(![A,B].includes(owner))return {error:{code:'42501'}};
     return {data:JSON.parse(sessionStorage.getItem('sk-n5c-remote:'+owner)||'[]'),error:null};
    });}};}};
   }
  };
  return {...db,sb,getOwner,selectOwner,remote(owner,rows){sessionStorage.setItem('sk-n5c-remote:'+owner,JSON.stringify(rows));}};
 }
 const api={A,B,server,browserFixture};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.SkN5CMock=api;
})(typeof globalThis!=='undefined'?globalThis:this);
