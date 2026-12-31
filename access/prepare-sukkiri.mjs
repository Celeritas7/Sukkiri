import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),stage=path.join(root,'access/.n5c-stage');
const pins={
 'Sukkiri.dc.html':'028ad55aa1efd4a249acfd7e88d3eaa39ba01a94',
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
once("  BUILD = 'sk-20261231-r036';","  BUILD = 'sk-n5c-synthetic';",'build identity');
method('\n  async initCloud() {','\n  payload(over) {',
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

if(process.argv.includes('--runtime')){
 // Use the exact original runtime, with its own pinned React UMD pair.
 // No generated runtime edits or replacement DCLogic implementation.
 const runtime=sources['support.js'];
 for(const [pkg,filename,pin] of [
  ['react','react.production.min.js','REACT_SRI'],
  ['react-dom','react-dom.production.min.js','REACT_DOM_SRI']
 ]){
  const bytes=await readFile(path.join(root,'node_modules',pkg,'umd',filename));
  const expected=runtime.match(new RegExp('var '+pin+' = "sha384-([^"]+)"'))?.[1];
  if(!expected||createHash('sha384').update(bytes).digest('base64')!==expected)
   throw Error('Pinned runtime dependency integrity mismatch: '+pkg);
  await output(filename,bytes);
 }
 await output('support.js',runtime);
 const a=html.indexOf('<x-dc>'),b=html.lastIndexOf('</x-dc>');
 if(a<0||b<=a)throw Error('Full Sukkiri template missing');
 let template=html.slice(a+6,b);
 const helmet=template.match(/<helmet>[\s\S]*?<\/helmet>/g);
 if(helmet?.length!==1)throw Error('Sukkiri helmet drift');
 // Isolate external integrations; keep original template and styles.
 template=template.replace(helmet[0],helmet[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,''));
 const actions=['goNav','markDone','toggleWk','deleteCycle','addCycle','toggleGDay','toggleGWeek','deleteGCat','addGCat','pushNow','pickPhoto','goCheckin'];
 for(const action of actions){
  const literal='onClick="{{ '+action+' }}"';
  if(!template.includes(literal))throw Error('Original runtime action missing: '+action);
  template=template.replaceAll(literal,literal+' data-g2-action="'+action+'"');
 }
 // The original runtime converts CSS strings by splitting at semicolons.
 // JPEG data URLs contain a semicolon, so use its supported object-valued
 // style binding for these two original photo tiles. Preserve all styles
 // and the exact stored photo bytes; do not edit the generated runtime.
 for(const [kind,style] of [
  ['ideal','cursor:pointer; position:relative; border-radius:var(--r-input); height:110px; border:2px solid var(--accent); background-image:{{ ar.idealBg }}; background-size:cover; background-position:center;'],
  ['current','cursor:pointer; border-radius:var(--r-input); height:110px; border:1px solid var(--border); background-image:{{ ar.currentBg }}; background-size:cover; background-position:center;']
 ]){
  const old='style="'+style+'"';
  if(template.split(old).length!==2)throw Error('Original photo style drift: '+kind);
  template=template.replace(old,'style="{{ ar.'+kind+'Style }}"');
 }
 once(`      id: a.id, name: a.name, idealBg: a.ideal ? \`url(\${a.ideal})\` : 'none', currentBg: a.current ? \`url(\${a.current})\` : 'none',
      hasIdeal: !!a.ideal, noIdeal: !a.ideal, hasCurrent: !!a.current, noCurrent: !!a.ideal === false ? false : !a.current
    }));
    // fix: noCurrent independent of ideal
    areasView.forEach(v => { v.noCurrent = !v.current; });`,
 `      id: a.id, name: a.name,
      idealStyle: {cursor:'pointer',position:'relative',borderRadius:'var(--r-input)',height:'110px',border:'2px solid var(--accent)',
        backgroundImage:a.ideal?'url('+JSON.stringify(a.ideal)+')':'none',backgroundSize:'cover',backgroundPosition:'center'},
      currentStyle: {cursor:'pointer',borderRadius:'var(--r-input)',height:'110px',border:'1px solid var(--border)',
        backgroundImage:a.current?'url('+JSON.stringify(a.current)+')':'none',backgroundSize:'cover',backgroundPosition:'center'},
      hasIdeal: !!a.ideal, noIdeal: !a.ideal, hasCurrent: !!a.current, noCurrent: !a.current
    }));`,'runtime photo style and single current tile');
 // The same reviewed G1 storage/transport boundary used by the earlier
 // harness, but now loaded by support.js as a real design component.
 once('load() { return window.SkN5CPreview.load(this.seed()); }',
      'load() { return window.SkN5CPreview.load(this.seed(),this); }','runtime owner token');
 once('  componentDidMount() { /* no automatic seed, timers, weather, cost or backup work in this preview */ }',`  componentDidMount() {
    if(!window.SkN5CPreview.runtimeMount(this))return;
    this._onFitResize=()=>{if(window.SkN5CPreview.runtimeActive(this)&&this.state.screen==='print')this.fitSheets();};
    window.addEventListener('resize',this._onFitResize);
    // Retain local timer rendering; hosted timer polling, notifications,
    // automatic seed adoption, penalties and other integrations are excluded.
    this._tick=setInterval(()=>{
      if(window.SkN5CPreview.runtimeActive(this)&&(this.state.timers||[]).length)this.forceUpdate();
    },1000);
  }`,'runtime mount');
 once('  componentWillUnmount() { /* preview owns account cleanup */ }',`  componentWillUnmount() {
    clearInterval(this._tick);clearTimeout(this._fitT);clearTimeout(this._noticeT);
    if(this._onFitResize)window.removeEventListener('resize',this._onFitResize);
    this.pending=null;this.fileEl=null;
    window.SkN5CPreview.runtimeUnmount(this);
  }`,'runtime unmount');
 once("  componentDidUpdate() {\n    if (this.state.screen !== 'print') return;",
      "  componentDidUpdate() {\n    if(!window.SkN5CPreview.runtimeActive(this))return;\n    window.SkN5CPreview.runtimeUpdate(this);\n    if (this.state.screen !== 'print') return;",'runtime commit');
 method('\n  adoptLocal() {','\n  minsFor(name) {',`
  adoptLocal() { /* no unscoped timer adoption */ }
  writeTimers(timers,entry) { return this.save({timers,timerRev:Date.now()},entry); }
  async pushTimers() { /* hosted timers outside G2 */ }
  async pullTimers() { /* hosted timers outside G2 */ }`);
 method('\n  ring(t) {','\n  timerVals(', '\n  ring(t) { /* no notifications or audio in loopback qualification */ }');
 once("    if (window.Notification && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) {} }",
      "    /* notification permission is not requested in G2 */",'notification isolation');
 once(`        const { area, kind } = this.pending;
        this.compress(f).then(url => {
          this.save({ areas: this.state.areas.map(a => a.id === area ? { ...a, [kind]: url } : a) });
        }).catch(() => this.setState({ inspectError: 'Could not read that image.' }));`,
 `        const { area, kind } = this.pending;this.pending=null;
        void window.SkN5CPreview.runtimePhoto(this,area,kind,f);`,'owner-bound asynchronous photo');
 // Explicitly block external photo inspection and Cost dispatch.
 once("  inspectAvailable() { return !!(window.claude && typeof window.claude.complete === 'function'); }",
      "  inspectAvailable() { return false; }",'external inspection disabled');
 method('\n  async sendCostHub(rec) {','\n  async cloudSignOut() {',
 '\n  async sendCostHub() { throw Error("Hosted Cost requests are disabled in G2."); }');
 // No credentials or live SDK are loaded. The runtime requires unsafe-eval
 // for its original template evaluator, only on this synthetic loopback page.
 await output('runtime-template.html',template);
 await output('runtime-logic.js',source);
 const panel=await readFile(new URL('./staging/preview.html',import.meta.url),'utf8');
 const runtimePage=panel
  .replace("script-src 'self'; style-src 'self';","script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline';")
  .replace("img-src 'self' data:;","img-src 'self' data: blob:; form-action 'none'; frame-src 'none';")
  .replace('<title>Sukkiri — N5C synthetic caller review</title><link rel="stylesheet" href="preview.css">',
   '<title>Sukkiri — G2 actual runtime</title><link rel="stylesheet" href="runtime.css"><script src="react.production.min.js"></script><script src="react-dom.production.min.js"></script><script src="support.js"></script>')
  .replace('<body><main>','<body><x-dc><span aria-hidden="true"></span></x-dc><div id="runtime-host"></div><main class="g2-panel">')
  .replace('Original scheduling actions, local preview. No real credentials or hosted writes.','Actual Sukkiri template and pinned DC/React runtime · synthetic owner and backend only.')
  .replace('<script src="component.js"></script>','');
 if(!runtimePage.includes('id="runtime-host"')||runtimePage.includes('src="component.js"'))throw Error('Runtime shell drift');
 await output('runtime.html',runtimePage);
 await output('runtime.css',`
#dc-root{display:none!important}
#runtime-host{min-width:0}
.g2-panel{max-width:1100px;padding:12px;margin:auto;color:#3b4038;font:15px/1.5 system-ui,sans-serif}
.g2-panel header,.g2-panel section{border:1px solid #dde0d1;border-radius:12px;background:#fcfcf9;padding:12px;margin-bottom:10px;min-width:0;overflow-wrap:anywhere}
.g2-panel h1,.g2-panel h2,.g2-panel h3,.g2-panel p{margin:0 0 8px}
.g2-panel .columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.g2-panel .item{border:1px solid #dde0d1;border-radius:10px;padding:8px;margin:6px 0;min-width:0}
.g2-panel button{min-height:40px;max-width:100%;white-space:normal;margin:3px;padding:7px 10px;color:#3f5540;background:#e7eee4;border:1px solid #aab7a4;border-radius:8px;cursor:pointer}
.g2-panel button:disabled{opacity:.55}
.g2-panel textarea{display:block;max-width:100%;width:100%;min-height:100px}
.g2-panel .value{max-height:200px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;background:white;border:1px solid #dde0d1;padding:8px}
@media(max-width:720px){.g2-panel .columns{grid-template-columns:minmax(0,1fr)}}
`);
 console.log('Prepared actual pinned Sukkiri DC and React runtime; external integrations disabled.');
}
