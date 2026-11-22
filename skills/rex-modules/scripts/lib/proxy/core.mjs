export const MAX_BODY=2*1024*1024, MAX_INPUT=1024*1024;
export function publicIP(input) {
  const ip=input.replace(/^\[|\]$/g,'').toLowerCase();
  if(ip.includes(':')) {
    if(!/^[0-9a-f:]+$/.test(ip))return false;
    const halves=ip.split('::');if(halves.length>2)return false;
    const left=halves[0]?halves[0].split(':'):[],right=halves[1]?halves[1].split(':'):[];
    const count=left.length+right.length;
    if(halves.length===1&&count!==8||halves.length===2&&count>=8)return false;
    const words=[...left,...Array(halves.length===2?8-count:0).fill('0'),...right];
    if(words.some(w=>!w||w.length>4))return false;
    const value=words.reduce((n,w)=>(n<<16n)|BigInt(parseInt(w,16)),0n);
    const inRange=(prefix,bits)=>(value>>BigInt(128-bits))===(prefix>>BigInt(128-bits));
    // Global unicast only, excluding protocol-assignment/transition/documentation.
    return inRange(0x20000000000000000000000000000000n,3)
      && !inRange(0x20010000000000000000000000000000n,23)
      && !inRange(0x20010db8000000000000000000000000n,32)
      && !inRange(0x20020000000000000000000000000000n,16)
      && !inRange(0x3fff0000000000000000000000000000n,20);
  }
  const a=ip.split('.').map(Number);
  if(a.length!==4||a.some((n,i)=>!Number.isInteger(n)||n<0||n>255||String(n)!==ip.split('.')[i]))return false;
  const [x,y,z]=a;
  return !(ip==='168.63.129.16'||x===0||x===10||x===127||x>=224||x===169&&y===254||x===172&&y>=16&&y<=31||x===192&&(y===168||y===0||y===2||y===88&&z===99)||x===100&&y>=64&&y<=127||x===198&&(y===18||y===19||y===51&&z===100)||x===203&&y===0&&z===113);
}
export function validateURL(raw) {
  const u=new URL(raw);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('只允许无凭据的 http/https URL');
  const h=u.hostname.replace(/^\[|\]$/g,'').toLowerCase().replace(/\.$/,'');
  if(!h||h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h.endsWith('.internal')||h==='metadata.google.internal')throw Error('禁止本地或元数据地址');
  const literal=h.includes(':')||/^\d+(\.\d+){3}$/.test(h);
  if(literal&&!publicIP(h))throw Error('禁止非公网 IP');
  u.hash=''; return {url:u,host:h,literal};
}
export async function checkedTarget(raw,resolve) {
  const target=validateURL(raw);
  const addresses=target.literal?[target.host]:await resolve(target.host);
  if(!Array.isArray(addresses)||!addresses.length||addresses.some(ip=>!publicIP(ip)))throw Error('DNS 结果不是全部公网地址');
  return {...target,ip:addresses[0]};
}
const blockedHeaders=/^(cookie2?|set-cookie2?|host|connection|content-length|transfer-encoding|proxy-.*|sec-.*|cf-.*|x-forwarded-.*|forwarded|upgrade|te|trailer|accept-encoding)$/i;
export function cleanHeaders(raw={}) {
  const result={};
  for(const [k,v]of Object.entries(raw))if(!blockedHeaders.test(k)&&/^[!#$%&'*+.^_`|~\w-]+$/.test(k)&&!/[\r\n\0]/.test(String(v)))result[k.toLowerCase()]=String(v);
  return result;
}
export function parseJSONLossless(text) {
  // Quote large integer tokens outside strings before JSON.parse loses precision.
  const normalized=text.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,t=>{
    if(t[0]==='"'||/[.eE]/.test(t))return t;
    try{return BigInt(t)>9007199254740991n||BigInt(t)<-9007199254740991n?JSON.stringify(t):t;}catch{return t;}
  });
  return JSON.parse(normalized);
}
export async function limitedBytes(stream,limit=MAX_BODY) {
  if(!stream)return new Uint8Array();
  const reader=stream.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('响应体超过上限');chunks.push(value);}}
  catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
  const out=new Uint8Array(size);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;
}
const asStream=b=>new Blob([b]).stream();
export async function decodeContent(bytes,encoding) {
  if(!encoding||encoding==='identity')return bytes;
  if(!['gzip','deflate'].includes(encoding))throw Error('暂不支持此压缩编码');
  return limitedBytes(asStream(bytes).pipeThrough(new DecompressionStream(encoding)));
}
export async function executeProxy(method,p,adapter) {
  if(!['request','tmdb','source','image'].includes(method))throw Error('未知代理操作');
  const tmdb=method==='tmdb';
  const boolean=(v,fallback)=>typeof v==='boolean'?v:typeof v==='number'?v!==0:fallback;
  const redirectsAllowed=boolean(p.allow_redirects,true),decodesJSON=boolean(p.decodable,true);
  if(tmdb&&!adapter.tmdbKey)throw Error('服务器未配置 TMDB_API_KEY');
  if(tmdb&&(typeof p.api!=='string'||!/^\/?[A-Za-z0-9_/-]+$/.test(p.api)||p.api.includes('..')))throw Error('非法 TMDB API 路径');
  let raw=tmdb?'https://api.themoviedb.org/3/'+p.api.replace(/^\//,''):p.url;
  const u=validateURL(raw).url, query=tmdb?Object.fromEntries(Object.entries(p.params||{}).filter(([,v])=>['string','number','boolean'].includes(typeof v))):p.params||{};
  let verb=tmdb||method!=='request'?'GET':String(p.method||'GET').toUpperCase();
  if(!['GET','POST','PUT','PATCH','DELETE','HEAD'].includes(verb))throw Error('不支持的 HTTP 方法');
  let headers=cleanHeaders(p.headers),body;
  const bodyMethod=['POST','PUT','PATCH'].includes(verb),form=bodyMethod&&p.data==null;
  const pairs=new URLSearchParams();for(const k of Object.keys(query).sort())if(!tmdb||k!=='api_key')pairs.append(k,String(query[k]));
  if(form&&pairs.size){body=pairs.toString();headers['content-type']||='application/x-www-form-urlencoded; charset=utf-8';}
  else {for(const [k,v]of pairs)u.searchParams.append(k,v);if(bodyMethod&&p.data!=null){if(typeof p.data==='string')body=p.data;else if(typeof p.data==='object')body=JSON.stringify(p.data);if(body!==undefined)headers['content-type']||='application/json';}}
  if(body&&new TextEncoder().encode(body).length>MAX_INPUT)throw Error('请求体过大');
  if(tmdb)u.searchParams.set('api_key',adapter.tmdbKey);
  raw=u.href;
  const controller=new AbortController(),timeout=Math.min(40000,Math.max(3000,typeof p.timeout==='number'?p.timeout*1000:20000));
  let timedOut=false;
  const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeout);
  const abort=()=>controller.abort(); adapter.signal?.addEventListener('abort',abort,{once:true});if(adapter.signal?.aborted)abort();
  // Bound DNS and adapters even if a platform resolver ignores AbortSignal.
  const bounded=promise=>new Promise((resolve,reject)=>{
    const onAbort=()=>reject(Error('请求已取消或超时'));
    if(controller.signal.aborted){onAbort();return;}
    controller.signal.addEventListener('abort',onAbort,{once:true});
    Promise.resolve(promise).then(resolve,reject).finally(()=>controller.signal.removeEventListener('abort',onAbort));
  });
  try {
    for(let redirects=0;redirects<=5;redirects++) {
      const target=await bounded(checkedTarget(raw,h=>adapter.resolve(h,controller.signal)));
      const response=await bounded(adapter.request(target,{method:verb,headers,body,signal:controller.signal}));
      const responseHeaders=Object.fromEntries(Object.entries(response.headers||{}).map(([k,v])=>[k.toLowerCase(),String(v)]));
      const redirect=[301,302,303,307,308].includes(response.statusCode)&&responseHeaders.location;
      if(redirect&&(tmdb||redirectsAllowed)) {
        if(redirects===5)throw Error('重定向过多');
        const next=validateURL(new URL(responseHeaders.location,target.url).href).url;
        // TMDB credentials must never leave the fixed API origin or follow redirects.
        if(tmdb)throw Error('TMDB 重定向已拒绝');
        if(next.origin!==target.url.origin){delete headers.authorization;delete headers.referer;}
        if(response.statusCode===303||[301,302].includes(response.statusCode)&&verb==='POST'){verb='GET';body=undefined;delete headers['content-type'];}
        raw=next.href;continue;
      }
      const bytes=await bounded(decodeContent(response.bytes,responseHeaders['content-encoding']));
      if(bytes.length>MAX_BODY)throw Error('响应体超过上限');
      if(method==='image')return {bytes,contentType:responseHeaders['content-type']||''};
      let data;
      if(p.base64Data){let s='';for(const b of bytes)s+=String.fromCharCode(b);data=btoa(s);}
      else if(p.zlibMode){try{data=new TextDecoder().decode(await bounded(limitedBytes(asStream(bytes).pipeThrough(new DecompressionStream('deflate')))));}catch{data='';}}
      else {
        let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('gb18030').decode(bytes);}
        data=text;if(decodesJSON&&method!=='source')try{const parsed=parseJSONLossless(text);if(parsed!==null&&typeof parsed==='object')data=parsed;}catch{}
      }
      if(tmdb){if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid TMDB response');return data;}
      // Do not disclose redirect locations or Set-Cookie to the module.
      const safe=Object.fromEntries(Object.entries(responseHeaders).filter(([k])=>!['set-cookie','set-cookie2','location'].includes(k)));
      return {data,statusCode:response.statusCode,headers:safe};
    }
  } catch(e){
    // Server-side diagnostics only; the client still gets a fixed message below.
    console.error('[proxy]',method,e?.name,e?.message,e?.cause?.message||'');
    if(tmdb)throw Error(timedOut?'TMDB 请求超时':'TMDB 请求失败（检查服务器配置或网络）');
    if(timedOut)throw Error('请求超时');
    if(/DNS|公网|禁止|URL|上限|重定向|压缩|取消|超时/.test(e.message))throw e;
    // The URL is the caller's own, so the transport reason is safe to show; TMDB (key in URL) returned above.
    throw Error('请求失败：'+String(e?.message||'网络错误').slice(0,160));
  }finally{clearTimeout(timer);controller.abort();adapter.signal?.removeEventListener('abort',abort);}
}
export function rateLimiter({limit=60,windowMs=60000,maxEntries=10000}={}) {
  const entries=new Map();
  return (ip,now=Date.now())=>{
    if(entries.size>=maxEntries)for(const [k,v]of entries)if(now-v.start>=windowMs)entries.delete(k);
    let e=entries.get(ip);if(!e){if(entries.size>=maxEntries)return false;entries.set(ip,e={start:now,count:0});}
    if(now-e.start>=windowMs){e.start=now;e.count=0;}return ++e.count<=limit;
  };
}
