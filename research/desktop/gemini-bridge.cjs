const fs=require('node:fs');
const path=require('node:path');

async function streamGroundedResearch({apiKey,model,thinkingLevel,systemInstruction,input,signal,onDelta}) {
  const {GoogleGenAI}=require('@google/genai');
  const ai=new GoogleGenAI({apiKey,apiVersion:'v1',vertexai:false});
  const stream=await ai.interactions.create({
    model,system_instruction:systemInstruction,input,store:false,stream:true,
    generation_config:{thinking_level:thinkingLevel,max_output_tokens:2048}
  },{fetch_options:{signal,redirect:'error'},max_retries:0});
  let complete=false,size=0;
  for await(const e of stream){
    signal.throwIfAborted();
    if(e.event_type==='step.delta' && e.delta?.type==='text' && e.delta.text){
      size+=e.delta.text.length;
      if(size>40000)throw Error('size');
      onDelta(e.delta.text);
    }else if(e.event_type==='interaction.completed')complete=true;
    else if(['error','interaction.failed','interaction.cancelled'].includes(e.event_type))throw Error('response');
  }
  if(!complete || !size)throw Error('incomplete');
}

function installGemini({app,ipcMain,safeStorage},getWindow,stream=streamGroundedResearch){
  const file=path.join(app.getPath('userData'),'gemini-secret.bin');
  const active=new Map();
  function read(){
    if(fs.existsSync(file))return {key:safeStorage.decryptString(fs.readFileSync(file)),source:'secure-store'};
    return {key:process.env.GEMINI_API_KEY,source:process.env.GEMINI_API_KEY?'env':'none'};
  }
  function status(){
    const {key,source}=read();
    return {configured:!!key,source,maskedHint:key?'••••'+key.slice(-4):''};
  }
  function handle(name,fn){
    ipcMain.handle('mansour-gemini-'+name,async(e,arg)=>{
      const sender=e.sender;
      if(sender!==getWindow()?.webContents || !e.senderFrame || e.senderFrame!==sender.mainFrame ||
        e.senderFrame.url.split('#')[0]!=='jame://app/research.html')throw Error('origin');
      try{return await fn(sender,arg);}catch{throw Error('gemini-unavailable');}
    });
  }
  const cancel=id=>{
    const c=active.get(id);
    active.delete(id);c?.abort();
  };
  const stop=()=>{for(const id of active.keys())cancel(id);};
  app.on('before-quit',stop);
  app.on('web-contents-created',(_,wc)=>{
    wc.on('did-start-navigation',(_event,_url,inPlace,main)=>{if(main&&!inPlace&&wc===getWindow()?.webContents)stop();});
    wc.on('destroyed',stop);
  });
  handle('status',status);
  handle('save-key',(_,value)=>{
    if(typeof value!=='string')throw Error('key');
    const key=value.trim();
    stop();
    if(!key)fs.rmSync(file,{force:true});
    else{
      if(!/^[!-~]{16,512}$/.test(key)||!safeStorage.isEncryptionAvailable()||
        (process.platform==='linux'&&safeStorage.getSelectedStorageBackend?.()==='basic_text'))throw Error('store');
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,safeStorage.encryptString(key),{mode:0o600});
    }
    return status();
  });
  function launch(sender,p,test=false){
    const {model,thinkingLevel,requestId}=p;
    if(!['gemini-helium','gemini-4-neon'].includes(model) ||
       !['minimal','low','medium'].includes(thinkingLevel) ||
       !/^[\w-]{8,80}$/.test(requestId) || active.size>=2 || active.has(requestId))throw Error('options');
    const input=test?'Reply OK':p.input;
    if(typeof input!=='string'||!input.length||input.length>90000)throw Error('question');
    const {key}=read();
    if(!key)throw Error('key');
    const c=new AbortController();
    active.set(requestId,c);
    const send=(type,text='')=>{
      if(active.get(requestId)===c&&!sender.isDestroyed())sender.send('mansour-gemini-event',{requestId,type,text});
    };
    const timer=setTimeout(()=>c.abort(),90000);
    import('../dist/gemini-prompts.mjs').then(({systemInstruction})=>stream({
      model,thinkingLevel,apiKey:key,input,systemInstruction:test?'Reply OK':systemInstruction,
      signal:c.signal,onDelta:text=>send('delta',text)
    })).then(()=>send('done'),()=>send('error')).finally(()=>{
      clearTimeout(timer);
      if(active.get(requestId)===c)cancel(requestId);
    });
    return requestId;
  }
  handle('ask',launch);
  handle('test',(sender,p)=>launch(sender,p,true));
  handle('cancel',(_,id)=>cancel(id));
}
module.exports={installGemini,streamGroundedResearch};
