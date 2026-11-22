import { object } from './contracts.mjs';
export function localize(value, dictionary, locale='zh-CN') {
  if(typeof value!=='string')return value;
  if(!object(dictionary)||Object.values(dictionary).some(v=>!object(v)||Object.values(v).some(x=>typeof x!=='string')))dictionary={};
  const norm=s=>s.replaceAll('_','-').toLowerCase(), l=norm(locale), parts=l.split('-');
  const candidates=[l];
  if(parts[0]==='zh')candidates.push(/(?:hant|tw|hk|mo)/.test(l)?'zh-hant':'zh-hans');
  else if(parts[1]?.length===4)candidates.push(parts.slice(0,2).join('-'));
  candidates.push(parts[0]);
  for(const c of [...new Set(candidates)])for(const [k,v]of Object.entries(dictionary||{}))if(norm(k)===c&&typeof v?.[value]==='string'&&v[value].trim())return v[value];
  return value;
}
// Rex marks any status outside 200..<300 as `error: "HTTP <code>: <reason>"` (ScriptModuleEngine+Network), so the shim's callAsync throws,
// including 3xx when allow_redirects is false. Reasons follow HTTPURLResponse.localizedString for the common codes.
const REASONS={301:'moved permanently',302:'found',303:'see other',304:'unmodified',307:'temporarily redirected',308:'permanently redirected',400:'bad request',401:'unauthorized',403:'forbidden',404:'not found',405:'method not allowed',408:'request timed out',409:'conflict',410:'no longer exists',429:'too many requests',500:'internal server error',502:'bad gateway',503:'service unavailable',504:'gateway timed out'};
export function httpFailure(response){
  const code=response?.statusCode;
  if(typeof code!=='number'||(code>=200&&code<300)||response.error)return response;
  const reason=REASONS[code]??(code<200?'informational':code<400?'redirected':code<500?'client error':'server error');
  return {...response,error:`HTTP ${code}: ${reason}`};
}
export function createHost({transport, snapshot={}, locale, dictionary=()=>({}), onChange=()=>{}}) {
  const local=Object.assign(Object.create(null),snapshot.local||{}), shared=Object.assign(Object.create(null),snapshot.shared||{}), calls=[], logs=[];
  const capture=()=>({local:{...local},shared:{...shared}});
  function sync(method,p={}) {
    if(method==='i18n')return localize(p.value,dictionary(),locale);
    const [area,op]=method.split('.');if(!['storage','sharedCache'].includes(area))return null;
    let key=String(p.key??''), prefix=''; const data=area==='storage'?local:shared;
    if(area==='sharedCache') {const ns=String(p.namespace??'').trim();key=key.trim();if(!ns||op!=='keys'&&!key)return null;prefix=JSON.stringify(ns)+':';}
    const full=prefix+key;
    if(op==='getItem')return Object.hasOwn(data,full)?data[full]:null;
    if(op==='keys')return Object.keys(data).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
    if(op==='setItem'&&p.value!==undefined)data[full]=JSON.parse(JSON.stringify(p.value));
    else if(op==='removeItem')delete data[full];
    else if(op==='clear'&&area==='storage')for(const k of Object.keys(data))delete data[k];
    onChange(capture());return null;
  }
  function asyncCall(method,p,callback) {
    if(!['request','tmdb'].includes(method)){callback({error:`不支持宿主方法 ${method}`});return;}
    calls.push({method,params:JSON.parse(JSON.stringify(p))});
    Promise.resolve().then(()=>transport(method,p)).then(r=>callback(method==='request'?httpFailure(r):r),e=>callback({error:e.message||String(e)}));
  }
  return {sync,asyncCall,capture,calls,logs,log:(level,args)=>{if(logs.length<300)logs.push({level,args:args.map(v=>{try{return typeof v==='string'?v:JSON.stringify(v);}catch{return '[Object]';}})});}};
}
export function fixtureTransport(fixtures) {
  return async(method,p)=>{
    const request={method,params:p};
    const found=fixtures.find(f=>f.method===method&&Object.entries(f.match||{}).every(([k,v])=>JSON.stringify(p[k])===JSON.stringify(v)));
    if(!found)throw Error(`Offline fixture 未匹配: ${JSON.stringify(request)}`);
    if(found.error)throw Error(found.error);
    return JSON.parse(JSON.stringify(found.response));
  };
}
