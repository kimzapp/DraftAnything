import { emptyState } from '../core/model.ts';
import type { AppState } from '../core/model.ts';

export function openStore(name='nho-tu'): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(name,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('state');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(new Error('Không mở được dữ liệu trình duyệt. Hãy kiểm tra quyền lưu trữ.'));
    req.onblocked=()=>reject(new Error('Một tab cũ đang giữ dữ liệu. Hãy đóng tab đó rồi tải lại.'));
  });
}
export function loadState(db:IDBDatabase):Promise<AppState> {
  return new Promise((resolve,reject)=>{
    const req=db.transaction('state').objectStore('state').get('main');
    req.onsuccess=()=>resolve(req.result??emptyState()); req.onerror=()=>reject(req.error);
  });
}
export function saveState(db:IDBDatabase, next:AppState, expectedRevision:number):Promise<AppState> {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('state','readwrite'), store=tx.objectStore('state');
    let conflict=false;
    const req=store.get('main');
    const snapshot=structuredClone(next); snapshot.revision=expectedRevision+1;
    req.onsuccess=()=>{
      if ((req.result?.revision??0)!==expectedRevision) { conflict=true;tx.abort();return; }
      try{store.put(snapshot,'main');}catch{tx.abort();}
    };
    tx.oncomplete=()=>resolve(snapshot);
    tx.onabort=()=>reject(new Error(conflict?'Dữ liệu đã đổi ở tab khác. Hãy tải lại trước khi tiếp tục.':'Không lưu được dữ liệu. Có thể dung lượng đã đầy. Hãy sao lưu và thử lại.'));
    tx.onerror=()=>{};
  });
}
