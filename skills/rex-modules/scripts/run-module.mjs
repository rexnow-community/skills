import { readFile } from 'node:fs/promises';
import { runModule } from './node-runner.mjs';
import { assemble,validateManifest,validateResult,resultKind } from './lib/core/contracts.mjs';
const [file,fn,...rest]=process.argv.slice(2), flags={};
for(let i=0;i<rest.length;i++){if(!rest[i].startsWith('--'))throw Error('未知参数 '+rest[i]);flags[rest[i].slice(2)]=rest[++i];}
try {
  if(!file||!fn)throw Error('用法: node scripts/run-module.mjs 文件 函数 --mode offline --fixtures 文件 --params JSON；详情用 --link 字符串');
  const mode=flags.mode||'offline';if(!['offline','live'].includes(mode))throw Error('mode 只能为 offline/live');
  const base={source:await readFile(file,'utf8'),mode,fixtures:flags.fixtures?JSON.parse(await readFile(flags.fixtures,'utf8')):[],timeout:Number(flags.timeout||15000)};
  const {manifest}=await runModule(base); const declaration=manifest.modules?.find(m=>m.functionName===fn)||(manifest.search?.functionName===fn?manifest.search:undefined);
  const params=JSON.parse(flags.params||'{}'),saved=JSON.parse(flags.globals||'{}');
  const argument=fn==='loadDetail'?flags.link??'':assemble(manifest,declaration,params,saved,undefined,Number(flags.page||1),Number(flags.offset||0));
  const out=await runModule({...base,functionName:fn,argument});
  const issues=[...validateManifest(manifest),...validateResult(out.result,flags.kind||(fn==='loadDetail'?'detail':resultKind(declaration)))];
  console.log(JSON.stringify({argument,result:out.result,issues,calls:out.calls,logs:out.logs},null,2));
  process.exitCode=issues.some(i=>i.level==='error')?1:0;
}catch(e){console.error(e.message);process.exitCode=1;}
