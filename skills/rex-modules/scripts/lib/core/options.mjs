import { assemble,dynamicOptions,visible } from './contracts.mjs';
// Pure form controller, shared with offline behavioral tests. No content call here.
export async function refreshOptions({manifest,module,caller,saved,env,invoke,states=new Map(),changed=null,preserve=false,isCurrent=()=>true}) {
  const declarations=[...(manifest.globalParams||[]),...(module?.params||[])];
  const candidates=declarations.filter(p=>p.type==='enumeration'&&typeof p.dynamicOptions?.functionName==='string');
  const byName=new Map(candidates.map(p=>[p.name,p])),visited=new Set(),visiting=new Set(),changedNames=new Set(changed||[]);
  const params=()=>assemble(manifest,module,caller,saved,env);
  async function visit(p){
    if(visited.has(p.name)||!isCurrent())return;if(visiting.has(p.name))return;visiting.add(p.name);
    const deps=Array.isArray(p.dynamicOptions.dependsOn)&&p.dynamicOptions.dependsOn.every(d=>typeof d==='string')?p.dynamicOptions.dependsOn.filter(d=>d!==p.name):[];
    for(const d of deps)if(byName.has(d))await visit(byName.get(d));
    visiting.delete(p.name);visited.add(p.name);
    if(!visible(p,params())){const previous=states.get(p.name);if(previous)previous.visible=false;return;}
    const previous=states.get(p.name);
    if(changed!==null&&previous?.visible&&!deps.some(d=>changedNames.has(d)))return;
    if(!isCurrent())return;
    let state;
    try {
      const raw=await invoke(p.dynamicOptions.functionName,params());if(!isCurrent())return;
      const options=dynamicOptions(raw),current=params()[p.name];
      const unavailable=current!==undefined&&!options.some(o=>o.value===current);
      state={options,visible:true,unavailable,error:null};
      if(!preserve&&options.length&&(current===undefined||unavailable)){
        if((manifest.globalParams||[]).includes(p))saved[p.name]=options[0].value;else caller[p.name]=options[0].value;
        state.unavailable=false;changedNames.add(p.name);
      }
    }catch(e){if(!isCurrent())return;state={options:p.enumOptions||[],visible:true,error:e.message,unavailable:false};}
    states.set(p.name,state);
  }
  for(const p of candidates)await visit(p);
  return {caller,saved,states};
}
