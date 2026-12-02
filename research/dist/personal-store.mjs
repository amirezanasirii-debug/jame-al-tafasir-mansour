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
