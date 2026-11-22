import { Worker } from 'node:worker_threads';
export function runModule(options,{signal}={}) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./node-worker.mjs',import.meta.url),{workerData:options,resourceLimits:{maxOldGenerationSizeMb:96}});
    let finished=false;
    const done=(error,result)=>{if(finished)return;finished=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker.terminate();error?reject(error):resolve(result);};
    const abort=()=>done(Error('已取消'));
    const timer=setTimeout(()=>done(Error('执行超时')),options.timeout||15000);
    worker.once('message',m=>m.error?done(Error(m.error)):done(null,m));
    worker.once('error',e=>done(e));worker.once('exit',code=>{if(!finished)done(Error(`执行进程退出 ${code}`));});
    signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  });
}
