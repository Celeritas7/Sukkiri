import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),stage=path.join(root,'access/.n5c-stage');
const pins={
 'Sukkiri.dc.html':'d8a2e3b1be81c9003b8e1051c8fa98499db05b1c',
 'js/adapters/sukkiri-adapter.js':'5235ed08fc4b2c826ad766db368790dfbed50ace',
 'js/akatsuki-client.js':'cdda0bbcc93872031dc02de43069e7c0d8815b6c',
 'support.js':'cb009b69ec6b5e00f48c6287a587fe7e0c6c421b'
};
const sources={};
for(const [name,sha] of Object.entries(pins)){
 const b=await readFile(path.join(root,name)),actual=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 if(actual!==sha)throw Error('Review pinned Sukkiri source drift: '+name);
 sources[name]=b.toString('utf8');
}
const stat=await lstat(stage).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
if(stat&&(!stat.isDirectory()||stat.isSymbolicLink()))throw Error('Unsafe preview directory.');
if(stat&&(await readFile(path.join(stage,'.synthetic-n5c'),'utf8').catch(()=>null))!=='synthetic-n5c\n')throw Error('Unknown preview directory.');
await mkdir(stage,{recursive:true});
async function output(name,content){
 const dst=path.join(stage,name),st=await lstat(dst).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
 if(st&&(!st.isFile()||st.isSymbolicLink()||st.nlink!==1))throw Error('Unsafe preview output: '+name);
 await writeFile(dst,content);
}
await output('.synthetic-n5c','synthetic-n5c\n');
const html=sources['Sukkiri.dc.html'],marker='class Component extends DCLogic {',start=html.indexOf(marker),end=html.indexOf('\n</script>',start);
if(start<0||end<0||html.indexOf(marker,start+1)>=0)throw Error('Component source drift.');
let source=html.slice(start,end);
function once(from,to,label){
 if(source.split(from).length!==2)throw Error('Sukkiri source drift: '+label);
 source=source.replace(from,()=>to);
}
function method(from,next,body){
 const a=source.indexOf(from),b=source.indexOf(next,a+from.length);
 if(a<0||b<0||source.indexOf(from,a+from.length)>=0)throw Error('Sukkiri method drift: '+from);
 source=source.slice(0,a)+body+'\n\n'+source.slice(b);
}
// Preserve actual seed, projection dates and action callbacks. Replace the
// legacy persistence and shared entry points, not the generated DC runtime.
method('\n  load() {','\n  // ---------- Supabase cloud sync',
 '\n  load() { return window.SkN5CPreview.load(this.seed()); }\n  save(patch, entry) { return window.SkN5CPreview.save(this,patch,entry); }');
once("  SB_URL = 'https://wylxvmkcrexwfpjpbhyy.supabase.co';","  SB_URL = 'synthetic-only';",'hosted URL removed');
once("  SB_KEY = 'sb_publishable_e3pDOuxIdstaC7s0a680kQ_R10TrAyv';","  SB_KEY = 'synthetic-only';",'hosted key removed');
once("  BUILD = 'sk-20261019-r020';","  BUILD = 'sk-n5c-synthetic';",'build identity');
method('\n  async initCloud() {','\n  payload() {',
 '\n  async initCloud() { /* synthetic account selected by the isolated preview */ }');
method('\n  queueCloud() {','\n  /* One-time refund',
 '\n  queueCloud() { /* private backup is outside N5C */ }\n  async cloudPushNow() { return window.SkN5CPreview.reviewPush(this,false); }');
method('\n  async cloudPull(auto) {','\n  /* Akatsuki replies from Cost',
 "\n  async cloudPull() { /* private restoration deferred */ }\n  async cloudAuth() { throw Error('Real authentication is disabled in N5C.'); }\n  onSignedIn() { throw Error('Select a synthetic account in the preview.'); }\n  async cloudGoogleAuth() { throw Error('Real authentication is disabled in N5C.'); }");
method('\n  async cloudSignOut() {','\n  // ---------- calendar sync',
 '\n  async cloudSignOut() { return window.SkN5CPreview.bind(null); }');
method('\n  pushCal(st) {','\n  garbOn(d) {',
 "\n  pushCal(st) { return false; /* no unscoped mirror writes */ }\n  async syncCal(st, force) { return window.SkN5CPreview.reviewPush(this,!!force); }\n  async pullCalAway() { return window.SkN5CPreview.pullCalendar(this); }\n  gcats() {\n    const mine=(this.state.garbage||[]).filter(g=>(g.days||[]).length);\n    return mine.length?mine:window.SkN5CPreview.calendarValue(this,'garbage',[]);\n  }");
once("  awayDays() { try { const p = JSON.parse(localStorage.getItem('calapp_sukkiri') || 'null'); return (p && p.away) || []; } catch (e) { return []; } }",
 "  awayDays() { return window.SkN5CPreview.calendarValue(this,'away',[]); }",'Calendar-owned cache');
method('\n  componentDidMount() {','\n  // ---------- weather & drying',
 '\n  componentDidMount() { /* no automatic seed, timers, weather, cost or backup work in this preview */ }');
method('\n  componentWillUnmount() {','\n  adoptLocal() {',
 '\n  componentWillUnmount() { /* preview owns account cleanup */ }');
const push=source.indexOf('      pushNow: async () => {'),last=source.indexOf('\n    };\n  }',push);
if(push<0||last<0||!source.slice(push,last).includes('pushNowLocal:'))throw Error('Manual push callback drift.');
source=source.slice(0,push)+'      pushNow: () => this.syncCal(this.state,true),\n      pushNowLocal: () => this.syncCal(this.state,true)'+source.slice(last);
method('\n  applyDataFile() {','\n  renderVals() {',
 '\n  applyDataFile() { /* seed import is not a shared write or an owner adoption */ }');
if(source.includes('supabase.co')||source.includes("localStorage.setItem('calapp_sukkiri'")||source.includes("localStorage.getItem('sukkiri_v1')"))throw Error('Legacy active source remained in copied caller.');
// The pinned design-component runtime loads external React. For this bounded
// fixture use the extracted, transformed real component and a synchronous
// state shim with the actual renderVals/garbageVals/logVals callbacks.
const shim='class DCLogic {\n constructor(){this.props={strictMode:false,checkInDay:"Saturday"};}\n setState(p,cb){this.state={...this.state,...(typeof p==="function"?p(this.state):p)};if(cb)cb();}\n forceUpdate(){}\n}\n';
await output('component.js',shim+source+'\nwindow.SkN5CComponent=Component;\n');
for(const [from,to] of [['sukkiri-writer.js','sukkiri-writer.js'],['calendar-collection-cache.js','calendar-collection-cache.js'],['synthetic-sdk.js','synthetic-sdk.js'],['sukkiri-adapter.js','sukkiri-adapter.js'],['preview.js','preview.js'],['preview.html','index.html'],['preview.css','preview.css']])
 await output(to,await readFile(new URL('./staging/'+from,import.meta.url)));
console.log('Prepared pinned Sukkiri caller preview at access/.n5c-stage (loopback synthetic only).');
