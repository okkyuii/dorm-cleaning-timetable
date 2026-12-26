import { createServer } from 'node:http';
import { readFile, mkdir, mkdtemp, rm, readdir, writeFile } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
const dist = resolve('dist');
const output = resolve('benchmark-output');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server = createServer(async (req,res) => {
  try {
    const path = resolve(dist, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    const file = path === dist ? join(dist, 'index.html') : path;
    if (!file.startsWith(dist + sep)) { res.writeHead(403).end(); return; }
    const content = await readFile(file);
    res.writeHead(200, {'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'}).end(content);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp(join(tmpdir(),'roomroster-bench-'));
const chrome = process.env.CHROME_BIN || 'google-chrome';
const browser = spawn(chrome, ['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--no-default-browser-check','--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--window-size=1280,800','about:blank'], {stdio:'ignore'});
let ws;
try {
  let port;
  for (let i=0; i<100; i++) { try { port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]); if(port) break; } catch {} if(browser.exitCode!==null) throw Error('Chrome exited'); await sleep(100); }
  if (!port) throw Error('Chrome debugging endpoint unavailable');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find(x=>x.type==='page');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
  let id=0; const pending=new Map(); let blocked=0;
  function send(method, params={}) {return new Promise((r,j)=>{const key=++id; const timer=setTimeout(()=>{pending.delete(key);j(Error(method+' timed out'));},10000);pending.set(key,{r:x=>{clearTimeout(timer);r(x)},j:x=>{clearTimeout(timer);j(x)}});ws.send(JSON.stringify({id:key,method,params}));});}
  ws.addEventListener('message',event=>{const m=JSON.parse(event.data); if(m.id && pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.j(Error(m.error.message)):p.r(m.result);} if(m.method==='Fetch.requestPaused'){const u=m.params.request.url;const ok=u.startsWith(origin+'/');if(!ok)blocked++;send(ok?'Fetch.continueRequest':'Fetch.failRequest',{requestId:m.params.requestId,...(ok?{}:{errorReason:'BlockedByClient'})}).catch(()=>{});}});
  await send('Page.enable'); await send('Runtime.enable'); await send('Performance.enable'); await send('Network.enable'); await send('Network.setCacheDisabled',{cacheDisabled:true}); await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  const started=performance.now(); await send('Page.navigate',{url:origin+'/'});
  const evalValue=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result.value;
  let ready=false;
  for(let i=0;i<80;i++){try{ready=await evalValue("document.readyState === 'complete' && !!document.querySelector('h1') && document.querySelector('h1').textContent.includes('RoomRoster')");if(ready)break;}catch{}await sleep(100);}
  if(!ready)throw Error('Expected RoomRoster heading was not rendered');
  const renderedMs=performance.now()-started;
  const startTime=performance.now(); let previous=null; const samples=[];
  for(let i=0;i<=12;i++){
    const metric=Object.fromEntries((await send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
    const now=performance.now();
    if(!Number.isFinite(metric.JSHeapUsedSize)||!Number.isFinite(metric.TaskDuration)) throw Error('Required metrics unavailable');
    if(previous){samples.push({elapsedSeconds:+((now-startTime)/1000).toFixed(3),heapMiB:+(metric.JSHeapUsedSize/1048576).toFixed(2),mainThreadPercent:+Math.max(0,(metric.TaskDuration-previous.task)/((now-previous.now)/1000)*100).toFixed(3)});}
    previous={now,task:metric.TaskDuration};if(i<12)await sleep(500);
  }
  const navigation=await evalValue("(()=>{const nav=performance.getEntriesByType('navigation')[0]; return {domContentLoadedMs:nav?.domContentLoadedEventEnd??null,loadMs:nav?.loadEventEnd??null,firstContentfulPaintMs:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null}})()");
  let js=0,css=0;
  for(const name of await readdir(join(dist,'assets'))){const file=await readFile(join(dist,'assets',name));if(name.endsWith('.js'))js+=gzipSync(file).length;if(name.endsWith('.css'))css+=gzipSync(file).length;}
  const data={test:'Local frontend render, external network blocked',benchmarkDate:new Date().toISOString(),revision:process.env.GITHUB_SHA||null,browser:execFileSync(chrome,['--version'],{encoding:'utf8'}).trim(),runner:process.env.RUNNER_OS||'Linux',viewport:'1280 × 800',windowSeconds:samples.at(-1).elapsedSeconds,renderedMs:Math.round(renderedMs),avgHeapMiB:+(samples.reduce((s,v)=>s+v.heapMiB,0)/samples.length).toFixed(2),peakHeapMiB:Math.max(...samples.map(v=>v.heapMiB)),avgMainThreadPercent:+(samples.reduce((s,v)=>s+v.mainThreadPercent,0)/samples.length).toFixed(3),peakMainThreadPercent:Math.max(...samples.map(v=>v.mainThreadPercent)),gpu:'Not measured (headless software rendering)',gzipJsBytes:js,gzipCssBytes:css,navigation,samples};
  await mkdir(output,{recursive:true});await writeFile(join(output,'performance.json'),JSON.stringify(data,null,2)+'\n'); console.log(JSON.stringify(data));
} finally {ws?.close();browser.kill();server.close(); await sleep(500); await rm(profile,{recursive:true,force:true}).catch(()=>{});}
