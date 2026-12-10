export const paramTypes = ['input','count','page','offset','constant','enumeration','language','timezone','folder','userId','configId'];
export const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (v,k) => Object.hasOwn(v,k);
export const environment = {language:'zh-CN',timezone:'Asia/Taipei',userId:'playground-user',configId:'playground-config'};
export function visible(p, values) { return (Array.isArray(p.belongTo) ? p.belongTo : p.belongTo ? [p.belongTo] : []).filter(b=>object(b)&&typeof b.paramName==='string'&&Array.isArray(b.value)&&b.value.every(v=>typeof v==='string')).every(b => b.value.includes(values[b.paramName])); }
export function defaultValue(p, env=environment, page=1, offset=0) {
  if(p.type==='page') return String(p.startPage===0 && page>0 ? page-1 : page);
  if(p.type==='offset') return String(offset);
  if(p.type==='userId'||p.type==='configId') return env[p.type] || '';
  if(p.value != null) return p.value;
  return ({input:p.placeholders?.[0]?.value,count:'0',constant:undefined,enumeration:p.enumOptions?.[0]?.value,
    language:env.language,timezone:env.timezone,folder:'-1'})[p.type];
}
export function assemble(manifest, module, caller={}, saved={}, env=environment, page=1, offset=0) {
  const values = Object.assign(Object.create(null), caller);
  for(const p of manifest.globalParams || []) if(own(saved,p.name)) values[p.name]=saved[p.name];
  const supplied = {...values}, declarations=[...(manifest.globalParams||[]),...(module?.params||[])];
  for(let round=0;round<=declarations.length;round++) {
    let changed=false;
    for(const p of declarations) {
      if(visible(p,values)) {
        if(!own(values,p.name)) { const v=defaultValue(p,env,page,offset); if(v!==undefined){values[p.name]=v;changed=true;} }
      } else if(!own(supplied,p.name)&&own(values,p.name)){delete values[p.name];changed=true;}
    }
    if(!changed) break;
  }
  return values;
}
export function dynamicOptions(raw) {
  if(!Array.isArray(raw)) throw Error('选项返回值必须是数组');
  const seen=new Set(), out=[];
  for(const x of raw) if(object(x)&&typeof x.title==='string'&&typeof x.value==='string'&&!seen.has(x.value)) {
    seen.add(x.value); out.push({title:x.title,value:x.value}); if(out.length===1000) break;
  }
  if(raw.length&&!out.length) throw Error('非空结果没有合法选项');
  return out;
}
export function validateManifest(m) {
  const issues=[]; const add=(path,message,level='error')=>issues.push({level,path,message});
  const unknown=(v,keys,path)=>{for(const k of Object.keys(v))if(!keys.includes(k))add(`${path}.${k}`,'Rex manifest 未识别字段','warning');};
  if(!object(m)) return [{level:'error',path:'$',message:'WidgetMetadata 必须为对象'}];
  for(const k of ['id','title','version','requiredVersion']) if(typeof m[k]!=='string')add(k,'必填字符串');
  unknown(m,['id','title','version','requiredVersion','description','author','site','iconurl','iconUrl','iconURL','globalParams','globalActions','events','modules','search','detailCacheDuration','continuousPlay','contentType','i18n'],'$');
  for(const k of ['description','author','site','iconurl','iconUrl','iconURL'])if(m[k]!=null&&typeof m[k]!=='string')add(k,'应为字符串');
  if(m.detailCacheDuration!=null&&typeof m.detailCacheDuration!=='number')add('detailCacheDuration','错误类型会回退 60 秒','warning');
  if(m.contentType!=null&&!['video','music','audiobook','shortDrama'].includes(m.contentType))add('contentType','未知内容类型会按未指定处理','warning');
  if(m.continuousPlay!=null&&typeof m.continuousPlay!=='boolean')add('continuousPlay','错误类型会回退 false','warning');
  if(m.i18n!=null&&(!object(m.i18n)||Object.values(m.i18n).some(v=>!object(v)||Object.values(v).some(x=>typeof x!=='string'))))add('i18n','无效词典会被忽略','warning');
  function params(ps,path) {
    if(ps==null)return; if(!Array.isArray(ps)){add(path,'应为数组');return;}
    const names=new Set();
    ps.forEach((p,i)=>{
      const at=`${path}[${i}]`; if(!object(p)){add(at,'参数必须是对象');return;}
      unknown(p,['name','title','type','value','description','placeholders','enumOptions','belongTo','startPage','dynamicOptions'],at);
      for(const k of ['name','title'])if(typeof p[k]!=='string')add(`${at}.${k}`,'必填字符串');
      if(names.has(p.name))add(at,'重复参数名','warning'); names.add(p.name);
      if(!paramTypes.includes(p.type))add(`${at}.type`,'未知 ParamItem 类型');
      for(const k of ['value','description'])if(p[k]!=null&&typeof p[k]!=='string')add(`${at}.${k}`,'必须是字符串，数字也需 String(...)');
      if(p.startPage!=null&&!Number.isInteger(p.startPage))add(`${at}.startPage`,'必须是整数');
      for(const k of ['enumOptions','placeholders'])if(p[k]!=null&&(!Array.isArray(p[k])||p[k].some(x=>!object(x)||typeof x.title!=='string'||typeof x.value!=='string')))add(`${at}.${k}`,'应为 {title:String,value:String} 数组');
      if(p.belongTo!=null){const bs=Array.isArray(p.belongTo)?p.belongTo:[p.belongTo];if(bs.some(b=>!object(b)||typeof b.paramName!=='string'||!Array.isArray(b.value)||b.value.some(v=>typeof v!=='string')))add(`${at}.belongTo`,'错误声明在 Rex 中被忽略','warning');}
      if(p.dynamicOptions!=null){
        const d=p.dynamicOptions;
        if(!object(d)||typeof d.functionName!=='string')add(`${at}.dynamicOptions`,'无效声明会被忽略','warning');
        else if(d.dependsOn!=null&&(!Array.isArray(d.dependsOn)||d.dependsOn.some(x=>typeof x!=='string')))add(`${at}.dynamicOptions.dependsOn`,'错误类型按空数组','warning');
        if(p.type!=='enumeration')add(at,'非 enumeration 不启用动态控件','warning');
      }
    });
  }
  function actions(list,path) {
    if(list==null)return; if(!Array.isArray(list)){add(path,'应为数组');return;}
    list.forEach((a,i)=>{
      const at=`${path}[${i}]`; if(!object(a)){add(at,'操作必须是对象');return;}
      unknown(a,['id','title','functionName'],at);
      for(const k of ['id','title','functionName'])if(typeof a[k]!=='string'||!a[k].trim())add(`${at}.${k}`,'必填非空字符串');
    });
  }
  params(m.globalParams,'globalParams');
  actions(m.globalActions,'globalActions');
  if(m.events!=null){
    if(!object(m.events))add('events','应为对象','warning');
    else unknown(m.events,['watchlistAdded','watchlistRemoved','favoriteAdded','favoriteRemoved'],'events');
  }
  if(!Array.isArray(m.modules))add('modules','必填数组');
  for(const [i,v] of [...(Array.isArray(m.modules)?m.modules:[]).map((v,i)=>[i,v]),...(m.search==null?[]:[['search',m.search]])]) {
    const at=i==='search'?'search':`modules[${i}]`; if(!object(v)){add(at,'必须是对象');continue;}
    unknown(v,['id','title','subtitle','functionName','params','editActions','cacheDuration','type','iconurl','iconUrl','iconURL'],at);
    for(const k of ['title','functionName'])if(typeof v[k]!=='string')add(`${at}.${k}`,'必填字符串');
    if(v.id==null)add(`${at}.id`,'缺省使用 title 的 MD5；建议稳定 id','warning');
    for(const k of ['subtitle','type','iconurl','iconUrl','iconURL'])if(v[k]!=null&&typeof v[k]!=='string')add(`${at}.${k}`,'应为字符串');
    if(v.cacheDuration!=null&&typeof v.cacheDuration!=='number')add(`${at}.cacheDuration`,'应为数值秒，字符串会解码失败');
    params(v.params,`${at}.params`);
    actions(v.editActions,`${at}.editActions`);
  }
  return issues;
}
const mediaKeys = `id name avatar avatarUrl profilePath role type title subtitle description coverUrl coverRatio posterPath posterUrl posterURL posterurl poster_url detailPoster detailPosterPath detailPosterUrl detailPosterURL detail_poster detail_poster_path backdropPath backdropPaths backdropImageUrls releaseDate mediaType media_type rating genreTitle genreItems genres categories peoples people actors cast duration durationText trailers trailerItems trailerUrl trailerUrls remoteTrailers previewUrl albumMotionArtwork videoUrl link season seasonIndex seasonNumber episode childItems customHeaders headers episodeItems tracks relatedItems language playerType externalSubtitles subtitleTracks subtitles actions`.split(' ');
export function validateResult(raw, kind='list') {
  const issues=[];const add=(path,message,level='error')=>issues.push({level,path,message});
  const keys=(v,allowed,path)=>Object.keys(v).forEach(k=>{if(!allowed.includes(k))add(`${path}.${k}`,'未知字段；Rex 不消费它','warning');});
  const strings=(v,names,path)=>names.forEach(k=>{if(v[k]!=null&&typeof v[k]!=='string')add(`${path}.${k}`,'必须是字符串');});
  const headers=(v,path)=>{if(v!=null&&(!object(v)||Object.values(v).some(x=>typeof x!=='string')))add(path,'应为字符串字典');};
  function media(v,path,depth=0) {
    if(depth>32){add(path,'超过测试器递归上限');return;}
    if(!object(v)){add(path,'条目必须是对象');return;}
    keys(v,mediaKeys,path);
    if(typeof v.id!=='string'&&!Number.isInteger(v.id))add(`${path}.id`,'必填字符串或整数');
    if(typeof v.type!=='string' && !(v.type==null&&(v.mediaType==='person'||v.media_type==='person')))add(`${path}.type`,'必填字符串（person 可由 mediaType 推导）');
    if(v.title==null&&v.name==null)add(`${path}.title`,'解码可缺省，但卡片缺少标题','warning');
    strings(v,['type','description','coverUrl','durationText','previewUrl','videoUrl','backdropPath','releaseDate','mediaType','media_type','link','language','playerType'],path);
    for(const k of ['coverRatio','duration'])if(v[k]!=null&&typeof v[k]!=='number')add(`${path}.${k}`,'必须为数值');
    if(v.episode!=null&&!Number.isInteger(v.episode))add(`${path}.episode`,'必须为整数');
    if(v.rating!=null&&!(typeof v.rating==='number'||typeof v.rating==='string'&&Number.isFinite(Number(v.rating))))add(`${path}.rating`,'无法转换的评分会被忽略','warning');
    headers(v.customHeaders,`${path}.customHeaders`);headers(v.headers,`${path}.headers`);
    if(v.type==='tmdb'&&!v.mediaType&&!v.media_type&&!/^(movie|tv)\./.test(String(v.id)))add(path,'TMDB 身份缺少 movie/tv 类型','warning');
    if(v.link&&v.type!=='url')add(`${path}.link`,'内置身份通常走内置详情，不依赖自定义 link','warning');
    if(typeof v.playerType==='string'&&v.playerType&&!['system','app'].includes(v.playerType.toLowerCase()))add(`${path}.playerType`,'非空且非 system 会映射软件播放器偏好；建议使用 app','warning');
    for(const k of ['backdropPaths','backdropImageUrls','trailerUrls','trailerUrl'])if(v[k]!=null&&!(typeof v[k]==='string'||Array.isArray(v[k])&&v[k].every(x=>typeof x==='string')))add(`${path}.${k}`,'错误类型会被容错忽略','warning');
    for(const k of ['title','subtitle','posterPath','posterUrl','posterURL','posterurl','poster_url','detailPoster','detailPosterPath','detailPosterUrl','detailPosterURL','detail_poster','detail_poster_path','genreTitle'])
      if(v[k]!=null&&!['string','number'].includes(typeof v[k]))add(`${path}.${k}`,'错误类型会被忽略或尝试别名','warning');
    for(const k of ['season','seasonIndex','seasonNumber'])if(v[k]!=null&&!Number.isInteger(v[k])&&!(typeof v[k]==='string'&&/^[+-]?\d+$/.test(v[k])))add(`${path}.${k}`,'无效季数会被忽略','warning');
    for(const k of ['trailers','trailerItems','remoteTrailers','genreItems','genres','categories','peoples','people','actors','cast'])if(v[k]!=null){
      const list=Array.isArray(v[k])?v[k]:[v[k]];
      list.forEach((entry,i)=>{
        const at=`${path}.${k}[${i}]`;
        if(['trailers','trailerItems','remoteTrailers'].includes(k)) {
          if(typeof entry==='string')return;
          if(!object(entry)||!['videoUrl','url','sourceUrl','video'].some(f=>['string','number'].includes(typeof entry[f])&&String(entry[f]).trim()))add(at,'预告片缺少有效视频 URL；增强数组可能被整体忽略','warning');
          else keys(entry,['coverUrl','cover','thumbnailUrl','imageUrl','posterPath','backdropPath','videoUrl','url','sourceUrl','video'],at);
        }else if(['genreItems','genres','categories'].includes(k)) {
          if(typeof entry==='string')return;
          if(!object(entry)||!['id','value'].some(f=>['string','number'].includes(typeof entry[f]))||!['title','name'].some(f=>['string','number'].includes(typeof entry[f])&&String(entry[f]).trim()))add(at,'分类缺少 id/title；增强数组可能被整体忽略','warning');
          else keys(entry,['id','value','title','name'],at);
        }else{
          if(!object(entry)||!['title','name'].some(f=>['string','number'].includes(typeof entry[f])&&String(entry[f]).trim()))add(at,'人物缺少 title/name；增强数组可能被整体忽略','warning');
          else {keys(entry,['id','value','title','name','avatar','avatarUrl','profilePath','coverUrl','imageUrl','role','character','job'],at);if(entry.id==null&&entry.value==null)add(at,'人物可解码但缺少可导航 ID','warning');}
        }
      });
    }
    const mediaType=v.mediaType??v.media_type;
    if(v.tracks!=null&&!['album','playlist'].includes(mediaType)) {
      add(`${path}.tracks`,'tracks 用于 album 或 playlist 详情','warning');
    }
    if(v.albumMotionArtwork!=null&&(typeof v.albumMotionArtwork!=='string'||!/^https?:\/\/[^/\s]+/i.test(v.albumMotionArtwork))) {
      add(`${path}.albumMotionArtwork`,'动态封面需使用 HTTP(S) 视频地址','warning');
    }
    for(const k of ['childItems','episodeItems','tracks','relatedItems'])if(v[k]!=null){if(!Array.isArray(v[k]))add(`${path}.${k}`,'必须为条目数组');else v[k].forEach((x,i)=>media(x,`${path}.${k}[${i}]`,depth+1));}
    for(const k of ['externalSubtitles','subtitleTracks','subtitles'])if(v[k]!=null){if(!Array.isArray(v[k]))add(`${path}.${k}`,'应为字幕数组；无效时尝试别名','warning');else v[k].forEach((s,i)=>{
      const p=`${path}.${k}[${i}]`;if(!object(s)||typeof (s.url??s.src??s.file)!=='string')add(p,'字幕需 url/src/file 字符串；无效数组会被忽略','warning');
      else {keys(s,['url','src','file','title','label','name','language','lang','headers','customHeaders','isDefault','default'],p);strings(s,['url','src','file','title','label','name','language','lang'],p);headers(s.headers,`${p}.headers`);headers(s.customHeaders,`${p}.customHeaders`);}
    });}
  }
  if(kind==='options'){try{dynamicOptions(raw);}catch(e){add('$',e.message);}return issues;}
  if(kind==='danmu-search'){
    if(!object(raw))add('$','应为 {animes:[{animeId,animeTitle}]}');
    else if(raw.animes!=null&&!Array.isArray(raw.animes))add('animes','应为数组');
    else (raw.animes||[]).forEach((x,i)=>{if(!object(x)||typeof x.animeTitle!=='string')add(`animes[${i}]`,'需要 animeTitle');else if(typeof (x.bangumiId??x.animeId)!=='string'&&!Number.isInteger(x.bangumiId??x.animeId))add(`animes[${i}]`,'缺少有效 ID，App 会用标题哈希；建议显式 ID','warning');});return issues;
  }
  if(kind==='danmu-episodes'){
    if(!Array.isArray(raw))add('$','应为裸分集数组');else raw.forEach((x,i)=>{if(!object(x)||(typeof x.episodeId!=='string'&&!Number.isInteger(x.episodeId))||typeof x.episodeTitle!=='string')add(`[${i}]`,'需要字符串/整数 episodeId 与字符串 episodeTitle');});return issues;
  }
  if(kind==='danmu-comments'){
    if(typeof raw==='string'){add('$','JSON/XML 文本需在 App 验证解析','warning');return issues;}
    const comments=Array.isArray(raw)?raw:raw?.comments;
    if(object(raw)&&Array.isArray(raw.danmuku)) {raw.danmuku.forEach((x,i)=>{if(!Array.isArray(x)||x.length<5||typeof x[4]!=='string')add(`danmuku[${i}]`,'无效行会被忽略','warning');});return issues;}
    if(!Array.isArray(comments))add('$','应为 comments 对象、裸评论数组或 danmuku 行数组');
    else comments.forEach((x,i)=>{if(!object(x)||typeof x.p!=='string'||typeof x.m!=='string')add(`comments[${i}]`,'评论需 p/m 字符串');});return issues;
  }
  if(kind==='stream'||kind==='subtitle'){
    if(!Array.isArray(raw))add('$','资源/字幕应返回数组');else raw.forEach((v,i)=>{
      const at=`[${i}]`;if(!object(v)){add(at,'应为对象');return;}
      if(typeof v.url!=='string')add(`${at}.url`,'必填字符串');
      if(kind==='stream'){
        if(v.name==null)add(`${at}.name`,'App 消费器可缺省；核心 StreamItem 要求 name，建议填写','warning');
        strings(v,['name','description','playerType'],at);
        keys(v,['name','url','description','customHeaders','headers','playerType','subtitles','subtitleTracks','externalSubtitles'],at);
      }else{
        strings(v,['id','lang','title','path','relativePath','filePath','archivePath','archiveFilePath'],at);
        keys(v,['id','url','lang','title','customHeaders','headers','behaviorHints','archivePaths','files','path','relativePath','filePath','archivePath','archiveFilePath'],at);
      }
      headers(v.customHeaders,`${at}.customHeaders`);headers(v.headers,`${at}.headers`);
    });return issues;
  }
  if(kind==='detail'){if(Array.isArray(raw))raw.forEach((v,i)=>media(v,`[${i}]`));else media(raw,'$');}
  else if(!Array.isArray(raw))add('$','列表必须为数组');else raw.forEach((v,i)=>media(v,`[${i}]`));
  return issues;
}
export function resultKind(module) {
  if(module?.type==='danmu')return ({searchDanmu:'danmu-search',getDetail:'danmu-episodes',getComments:'danmu-comments',getCommentsWithSegmentTime:'danmu-comments'})[module.id]||'danmu-comments';
  return module?.type==='stream'||module?.id==='loadResource'||module?.functionName==='loadResource'?'stream':module?.type==='subtitle'?'subtitle':'list';
}
