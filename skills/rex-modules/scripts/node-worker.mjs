import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { parentPort,workerData as o } from 'node:worker_threads';
import { createHost,fixtureTransport } from './lib/core/host.mjs';
import { rejectEncrypted } from './lib/core/manifest-parser.mjs';
import { executeProxy } from './lib/proxy/core.mjs';
import { nodeAdapter } from './lib/proxy/node-adapter.mjs';
// Keep an unresolved Promise alive until the supervising worker timeout fires.
const keepAlive=setInterval(()=>{},1000);
try {
  rejectEncrypted(o.source);
  const [shim,cheerio]=await Promise.all(['widget-shim.js','cheerio.bundle.js'].map(n=>readFile(new URL('./lib/vendor/'+n,import.meta.url),'utf8')));
  let context;
  const host=createHost({snapshot:o.snapshot,locale:o.locale,dictionary:()=>vm.runInContext('WidgetMetadata.i18n || {}',context),transport:o.mode==='live'?(method,p)=>executeProxy(method,p,{...nodeAdapter,tmdbKey:process.env.TMDB_API_KEY}):fixtureTransport(o.fixtures||[])});
  context=vm.createContext({callSwiftSync:host.sync,callSwiftAsync:host.asyncCall,_nativeLog:host.log,_loadCheerio:()=>{},console:{}});
  vm.runInContext(cheerio+'\n'+shim+'\n'+o.source,context,{timeout:o.timeout||15000});
  const manifest=JSON.parse(vm.runInContext('JSON.stringify(WidgetMetadata)',context));
  let result;
  if(o.functionName){
    if(!/^[A-Za-z_$][\w$]*$/.test(o.functionName))throw Error('非法函数名');
    vm.runInContext(`var __rexArgs = ${JSON.stringify(o.argument??{})}`,context);
    result=await vm.runInContext(`${o.functionName}(__rexArgs)`,context,{timeout:o.timeout||15000});
  }
  parentPort.postMessage({manifest,result:result===undefined?null:JSON.parse(JSON.stringify(result)),logs:host.logs,calls:host.calls,snapshot:host.capture()});
}catch(e){parentPort.postMessage({error:e.message});}finally{clearInterval(keepAlive);}
