const {contextBridge,ipcRenderer}=require('electron');
if (process.isMainFrame && location.href.split('#')[0]==='jame://app/research.html') {
  contextBridge.exposeInMainWorld('MansourAI',{
    getStatus:()=>ipcRenderer.invoke('mansour-gemini-status'),
    setApiKey:key=>ipcRenderer.invoke('mansour-gemini-save-key',key),
    testConnection:p=>ipcRenderer.invoke('mansour-gemini-test',p),
    askStream:p=>ipcRenderer.invoke('mansour-gemini-ask',p),
    cancel:id=>ipcRenderer.invoke('mansour-gemini-cancel',id),
    onEvent:handler=>{
      const listener=(_,detail)=>handler(detail);
      ipcRenderer.on('mansour-gemini-event',listener);
      return ()=>ipcRenderer.removeListener('mansour-gemini-event',listener);
    }
  });
}
contextBridge.exposeInMainWorld('MansourBooks',{getInstalledPacks:()=>ipcRenderer.invoke('mansour-books-status'),importBookPack:()=>ipcRenderer.invoke('mansour-books-import')});
ipcRenderer.on('mansour-pack-progress',(_event,detail)=>window.dispatchEvent(new CustomEvent('mansour-pack-progress',{detail})));

contextBridge.exposeInMainWorld('MansourDesktop',{copyText:text=>ipcRenderer.invoke('mansour-copy-text',text)});
