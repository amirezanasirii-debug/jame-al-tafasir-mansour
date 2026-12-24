export function nativeClient(host=window) {
  if(host.MansourAI)return host.MansourAI;
  const api=host.MansourAndroidAI;
  if(!api)return null;
  function status(json){
    const value=JSON.parse(json);
    if(typeof value.configured!=='boolean')throw Error('unavailable');
    return value;
  }
  return {
    getStatus:async()=>status(api.getStatus()),
    setApiKey:async key=>status(api.setApiKey(key)),
    askStream:async p=>api.askStream(JSON.stringify(p)),
    testConnection:async p=>api.testConnection(JSON.stringify(p)),
    cancel:async id=>api.cancel(id),
    onEvent:fn=>{
      const receive=e=>fn(e.detail);
      host.addEventListener('mansour-gemini-event',receive);
      return ()=>host.removeEventListener('mansour-gemini-event',receive);
    }
  };
}

export function request(client,payload,{test=false,onDelta=()=>{},signal}={}){
  const requestId=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    let text='',finished=false;
    const off=client.onEvent(event=>{
      if(finished || event?.requestId!==requestId)return;
      if(event.type==='delta' && typeof event.text==='string'){
        text+=event.text;
        if(text.length>40000)return stop();
        onDelta(text);
      }else if(event.type==='done' && text.trim())end(true);
      else end(false);
    });
    const timer=setTimeout(stop,95000);
    function end(ok){
      if(finished)return;
      finished=true;
      clearTimeout(timer);off();signal?.removeEventListener('abort',stop);
      if(ok)resolve(text);else reject(Error('unavailable'));
    }
    function stop(){
      if(finished)return;
      end(false);
      Promise.resolve(client.cancel(requestId)).catch(()=>{});
    }
    if(signal?.aborted)return stop();
    signal?.addEventListener('abort',stop,{once:true});
    const fn=test?'testConnection':'askStream';
    Promise.resolve().then(()=>finished?null:client[fn]({...payload,requestId}))
      .then(id=>{if(id!==requestId)end(false);},()=>end(false));
  });
}
