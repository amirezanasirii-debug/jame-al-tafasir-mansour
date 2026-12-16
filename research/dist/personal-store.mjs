import {validateBackup} from './research-core.mjs';
export const PERSONAL_KEY='mansour-research-v1';
const empty=()=>({format:PERSONAL_KEY,notes:[],bookmarks:[]});
export function createPersonalStore(storage){
  let model=empty(),raw=null,blocked=false;
  try{raw=storage.getItem(PERSONAL_KEY);if(raw!==null)model=validateBackup(JSON.parse(raw));}catch{blocked=true;}
  return {
    get model(){return model},get raw(){return raw},get blocked(){return blocked},
    commit(next){
      if(blocked)return {status:'blocked'};
      try{
        const current=storage.getItem(PERSONAL_KEY);
        if(current!==raw){
          raw=current;
          try{model=current===null?empty():validateBackup(JSON.parse(current));}
          catch{blocked=true;return {status:'blocked'}}
          return {status:'conflict'};
        }
        const value=validateBackup(next),bytes=JSON.stringify(value);
        storage.setItem(PERSONAL_KEY,bytes);raw=bytes;model=value;
        return {status:'saved'};
      }catch{return {status:'error'}}
    }
  };
}

// One key per verse avoids rewriting the full notebook on each keystroke.
export function createVerseDrafts(storage) {
  const prefix=PERSONAL_KEY+'-draft-';
  const pending=new Map(),seen=new Map();
  function get(id) {
    if(pending.has(id))return pending.get(id);
    try {
      const raw=storage.getItem(prefix+id);
      seen.set(id,raw);
      return raw??undefined;
    } catch {return undefined}
  }
  function update(id,text) {
    pending.set(id,text);
    try {
      const current=storage.getItem(prefix+id);
      if(!seen.has(id)||current!==seen.get(id))return false;
      if(text===undefined)storage.removeItem(prefix+id);
      else storage.setItem(prefix+id,text);
      seen.set(id,text??null);
      pending.delete(id);
      return true;
    } catch {return false}
  }
  return {get,has:id=>get(id)!==undefined,set:update,delete:id=>update(id,undefined),
    unsaved:id=>pending.has(id)};
}
