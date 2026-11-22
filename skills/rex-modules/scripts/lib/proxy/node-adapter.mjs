import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { MAX_BODY } from './core.mjs';
export const nodeAdapter={
  resolve:async host=>(await lookup(host,{all:true,verbatim:true})).map(x=>x.address),
  request:(target,options)=>new Promise((resolve,reject)=>{
    const req=(target.url.protocol==='https:'?https:http).request(target.url,{
      method:options.method,headers:{...options.headers,'accept-encoding':'identity'},signal:options.signal,
      agent:false,
      // Pin this socket to the exact validated address; preserve TLS SNI/certificate hostname.
      lookup:(_host,opts,cb)=>opts.all?cb(null,[{address:target.ip,family:target.ip.includes(':')?6:4}]):cb(null,target.ip,target.ip.includes(':')?6:4)
    },res=>{
      let size=0;const chunks=[];
      res.on('data',chunk=>{size+=chunk.length;if(size>MAX_BODY){res.destroy(Error('响应体超过上限'));return;}chunks.push(chunk);});
      res.on('error',reject);
      res.on('end',()=>resolve({statusCode:res.statusCode,headers:res.headers,bytes:new Uint8Array(Buffer.concat(chunks))}));
    });req.on('error',reject);req.end(options.body);
  })
};
