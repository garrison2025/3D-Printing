/** Local encrypted library. No password or plaintext records are persisted by this module. */
const enc=new TextEncoder(),dec=new TextDecoder();
const ITER=600000;
const b64=u=>{let s='';for(const b of u)s+=String.fromCharCode(b);return btoa(s)};
function un64(s){if(typeof s!=='string'||s.length>2000000)throw Error('Invalid encrypted library.');return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function key(password,salt){
 if(typeof password!=='string'||password.length<12||password.length>256)throw Error('Use a passphrase of 12–256 characters.');
 const base=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITER,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export const emptyLibrary=()=>({version:1,printers:[],materials:[],projects:[]});
export function validateLibrary(data){
 if(!data||data.version!==1)throw Error('Unsupported library format.');
 for(const category of ['printers','materials','projects']){
  if(!Array.isArray(data[category])||data[category].length>50)throw Error('Maximum 50 records in each library category.');
  const names=new Set();
  for(const r of data[category]){
   if(!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>80||names.has(r.name)||!r.value||typeof r.value!=='object')throw Error('Invalid library record.');
   names.add(r.name);
  }
 }
 return data;
}
export async function sealLibrary(data,password){
 validateLibrary(data);
 const plain=enc.encode(JSON.stringify(data));if(plain.length>750000)throw Error('Library exceeds 750 kB.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(password,salt),plain);
 return JSON.stringify({version:1,iterations:ITER,salt:b64(salt),iv:b64(iv),cipher:b64(new Uint8Array(cipher))});
}
export async function openLibrary(serialized,password){
 if(typeof serialized!=='string'||serialized.length>1100000)throw Error('Invalid encrypted library.');
 const x=JSON.parse(serialized);if(x.version!==1||x.iterations!==ITER)throw Error('Unsupported encrypted library.');
 const salt=un64(x.salt),iv=un64(x.iv),cipher=un64(x.cipher);
 if(salt.length!==16||iv.length!==12||cipher.length<16)throw Error('Invalid encrypted library.');
 let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(password,salt),cipher)}catch{throw Error('Incorrect passphrase or damaged library.')}
 return validateLibrary(JSON.parse(dec.decode(plain)));
}
export function putRecord(data,category,name,value){
 validateLibrary(data);if(!['printers','materials','projects'].includes(category))throw Error('Invalid category.');
 name=String(name).trim().slice(0,80);if(!name)throw Error('Enter a record name.');
 const next=structuredClone(data),list=next[category],index=list.findIndex(r=>r.name===name);
 const record={name,value:structuredClone(value),savedAt:new Date().toISOString()};
 if(index<0)list.push(record);else list[index]=record;
 return validateLibrary(next);
}
