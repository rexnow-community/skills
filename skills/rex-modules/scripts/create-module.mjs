import { writeFile,mkdir } from 'node:fs/promises';
import path from 'node:path';
const args={};for(let i=2;i<process.argv.length;i+=2)args[process.argv[i]]=process.argv[i+1];
const id=args['--id']||'rex.example.module',title=args['--title']||'我的模块',out=args['--output']||'examples/'+id+'.js';
const root=process.cwd(),target=path.resolve(out);if(!target.startsWith(root+path.sep))throw Error('输出必须位于当前目录内');
const metadata={id,title,version:'1.0.0',requiredVersion:'0.0.1',modules:[{id:'list',title:'列表',functionName:'loadList',params:[{name:'page',title:'页码',type:'page'}]}],search:{id:'search',title:'搜索',functionName:'search',params:[{name:'keyword',title:'关键词',type:'input'}]}};
const code='var WidgetMetadata = '+JSON.stringify(metadata,null,2)+';\n\n'+
'async function loadList(params) {\n  return [{ id: "demo-1", type: "url", title: "示例条目", link: "demo:1" }];\n}\n\n'+
'async function loadDetail(link) {\n  if (link !== "demo:1") throw new Error("未知详情 link");\n  return { id: "demo-1", type: "url", title: "示例详情", link: link, backdropPaths: [], relatedItems: [] };\n}\n\n'+
'async function search(params) {\n  const items = await loadList(params);\n  return items.filter(item => item.title.includes(params.keyword || ""));\n}\n';
await mkdir(path.dirname(target),{recursive:true});await writeFile(target,code,{flag:'wx'});console.log(path.relative(root,target));
