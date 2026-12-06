/** Browser-local workbench. No uploads, execution of G-code or live market rates. */
export const MAX_FILE=32*1024*1024;
export const MAX_MESH=60000;
const finite=(n,min=0,max=1e8)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const requireNumber=(n,key,min=0,max=1e8)=>{if(!finite(n,min,max))throw Error(key+' is outside the supported range.');return n};
const roundUp=n=>{const cents=n*100;if(!Number.isSafeInteger(Math.ceil(cents)))throw Error('Price outside supported range.');return Math.ceil(cents-1e-9)/100};
export function materialCost(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>60)throw Error('Use 1–60 material lines.');
 return rows.reduce((sum,r)=>sum+(requireNumber(r.amount,'Material amount')+requireNumber(r.waste,'Additional waste'))*requireNumber(r.price,'Material price')/1000,0);
}
export const DEFAULT_RUN=Object.freeze({hours:8,watts:120,energy:0.18,machine:400,life:4000,maintenance:0,prep:10,labor:15,consumables:0,fail:5,loss:100,units:1,quantity:1,finish:0.5,overhead:0,shipping:0,shippingRevenue:0,fee:8,fixed:0.3,margin:30,minOrder:0,actualPrice:null,tax:0,availableHours:8,investment:400,monthlyFixed:0,monthlyOrders:20,allocation:'full'});
export function quoteRun(input,rows){
 const x={...DEFAULT_RUN,...input};
 const integer=['units','quantity'];
 for(const k of Object.keys(DEFAULT_RUN)){
  if(k==='allocation'||k==='actualPrice')continue;
  requireNumber(x[k],k,integer.includes(k)||k==='life'?1:0,integer.includes(k)?100000:1e8);
 }
 if(integer.some(k=>!Number.isSafeInteger(x[k])))throw Error('Units and order quantity must be whole numbers.');
 if(x.fail>95||x.loss>100||x.fee>=100||x.margin>=100||x.fee+x.margin>=100||x.tax>100)throw Error('Check percentage ranges: fees plus margin must be below 100%.');
 if(!['full','average'].includes(x.allocation))throw Error('Unknown production allocation.');
 if(x.actualPrice!==null)requireNumber(x.actualPrice,'Actual unit price');
 const material=materialCost(rows),power=x.hours*x.watts/1000*x.energy,wear=x.hours*(x.machine/x.life+x.maintenance),labor=x.prep/60*x.labor;
 const attempt=material+power+wear+labor+x.consumables;
 // Each failure consumes an explicitly selected fraction of a successful run's cost/time.
 const retryMultiplier=1+(x.fail/100)/(1-x.fail/100)*(x.loss/100);
 const expectedRun=attempt*retryMultiplier,expectedHours=x.hours*retryMultiplier;
 const runCount=x.allocation==='full'?Math.ceil(x.quantity/x.units):x.quantity/x.units;
 const production=expectedRun*runCount+x.finish*x.quantity;
 const expenses=production+x.overhead+x.shipping;
 const requiredGross=(expenses+x.fixed)/(1-(x.fee+x.margin)/100);
 const requiredItems=Math.max(0,requiredGross-x.shippingRevenue,x.minOrder);
 const unit=roundUp(requiredItems/x.quantity);
 const gross=unit*x.quantity+x.shippingRevenue;
 const fee=gross*x.fee/100+x.fixed,profit=gross-expenses-fee;
 const breakEven=roundUp(Math.max(0,(expenses+x.fixed)/(1-x.fee/100)-x.shippingRevenue)/x.quantity);
 const actualGross=x.actualPrice===null?null:x.actualPrice*x.quantity+x.shippingRevenue;
 const actualProfit=actualGross===null?null:actualGross-expenses-actualGross*x.fee/100-x.fixed;
 const tax=gross*x.tax/100;
 const capacity=expectedHours>0?Math.floor(x.availableHours/expectedHours)*x.units:null;
 const monthlyProfit=(actualProfit===null?profit:actualProfit)*x.monthlyOrders-x.monthlyFixed;
 const payback=monthlyProfit>0?x.investment/monthlyProfit:null;
 const result={material,power,wear,labor,attempt,expectedRun,expectedHours,runCount,production,expenses,unit,gross,fee,profit,margin:gross>0?profit/gross*100:null,breakEven,actualProfit,tax,total:gross+tax,capacity,monthlyProfit,payback};
 if(Object.values(result).some(v=>v!==null&&!Number.isFinite(v)))throw Error('Result too large.');
 return result;
}
const num='(?:[0-9]+(?:\\.[0-9]+)?|\\.[0-9]+)';
function numericList(s){const list=s.trim().split(/\s*,\s*/);return list.length<=60&&list.every(v=>new RegExp('^'+num+'$').test(v)&&finite(Number(v)))?list.map(Number):null}
export function durationSeconds(s){
 if(typeof s!=='string')return null;
 const v=s.trim();
 if(new RegExp('^'+num+'$').test(v))return finite(Number(v))?Number(v):null;
 const m=[...v.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/gi)];
 if(!m.length||v.replace(/(\d+(?:\.\d+)?)\s*([dhms])/gi,'').trim())return null;
 const n=m.reduce((a,b)=>a+Number(b[1])*({d:86400,h:3600,m:60,s:1}[b[2].toLowerCase()]),0);
 return finite(n)?n:null;
}
export function gramsFromLength(metres,diameter,density){
 requireNumber(metres,'Filament length');requireNumber(diameter,'Diameter',0.1,10);requireNumber(density,'Density',0.1,10);
 // metres * cross-section (mm²) yields cm³
 return metres*Math.PI*(diameter/2)**2*density;
}
export function parseGcode(text){
 if(typeof text!=='string'||text.length>MAX_FILE)throw Error('Unsupported G-code size.');
 let grams=null,total=null,length=null,seconds=null,normal=null;
 for(const line of text.split(/\r?\n/)){
  if(!/^\s*;/.test(line))continue;
  let m;
  if((m=line.match(/^\s*;\s*(?:total\s+)?filament (?:used|weight)\s*\[g\]\s*[:=]\s*(.*?)\s*$/i))){
   const n=numericList(m[1]);if(n){if(/^\s*;\s*total/i.test(line))total=n.reduce((a,b)=>a+b,0);else grams=n}
  }else if((m=line.match(/^\s*;\s*filament used\s*\[mm\]\s*[:=]\s*(.*?)\s*$/i))){
   const n=numericList(m[1]);if(n)length=n.map(x=>x/1000);
  }else if((m=line.match(/^\s*;\s*Filament used:\s*(.*?)\s*$/i))){
   const entries=m[1].split(/\s*,\s*/);
   if(entries.length<=60&&entries.every(x=>new RegExp('^'+num+'\\s*m$','i').test(x)))length=entries.map(x=>parseFloat(x));
  }else if((m=line.match(/^\s*;\s*TIME:\s*(\d+(?:\.\d+)?)\s*$/i)))seconds=durationSeconds(m[1]);
  else if((m=line.match(/^\s*;\s*estimated printing time\s*\(normal mode\)\s*[:=]\s*(.*?)\s*$/i)))normal=durationSeconds(m[1]);
  else if((m=line.match(/^\s*;\s*(?:total estimated time|estimated printing time)\s*[:=]\s*(.*?)\s*$/i)))seconds=durationSeconds(m[1]);
 }
 // Prefer a documented total over mismatched per-tool breakdown; never double count.
 if(total!==null&&(!grams||Math.abs(grams.reduce((a,b)=>a+b,0)-total)>Math.max(.2,total*.02)))grams=[total];
 return {seconds:normal??seconds,grams:grams??(total===null?null:[total]),metres:length,source:'Slicer comment metadata'};
}
function attrs(tag){
 const result=Object.create(null);
 for(const m of tag.matchAll(/([a-zA-Z_][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))result[m[1]]=m[2]??m[3];
 return result;
}
/** Only reads documented sliced plate metadata. No XML entities or arbitrary markup execution. */
export function parseSliceInfo(xml){
 const out=[];
 for(const match of xml.matchAll(/<plate(?:\s[^>]*)?>([\s\S]*?)<\/plate\s*>/gi)){
  if(out.length>=20)throw Error('More than 20 sliced plates.');
  const fields=Object.create(null);
  for(const tag of match[1].matchAll(/<metadata\b[^>]*>/gi)){const a=attrs(tag[0]);if(a.key)fields[a.key]=a.value}
  const filaments=[];
  for(const tag of match[1].matchAll(/<filament\b[^>]*>/gi)){
   const a=attrs(tag[0]);if(typeof a.used_g!=='string'||!new RegExp('^'+num+'throw Error('Sliced plate lacks valid per-filament grams.');
   filaments.push(Number(a.used_g));if(filaments.length>60)throw Error('Too many filament entries.');
  }
  const seconds=fields.prediction===undefined?null:durationSeconds(fields.prediction);
  const grams=filaments.length?filaments:null;
  out.push({seconds,grams,metres:null,source:'3MF slice_info.config',plate:fields.index??String(out.length+1)});
 }
 return out;
}
/** Bounded ZIP reader: non-ZIP64, non-encrypted, stored or deflate only. Never writes files. */
export async function readZipEntry(buffer,target){
 const u=new Uint8Array(buffer),v=new DataView(buffer);
 if(u.length>MAX_FILE||u.length<22)throw Error('Unsupported 3MF archive size.');
 let end=-1;
 for(let p=u.length-22;p>=Math.max(0,u.length-65557);p--)if(v.getUint32(p,true)===0x06054b50&&p+22+v.getUint16(p+20,true)===u.length){end=p;break}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error('Unsupported or corrupt ZIP archive.');
 const count=v.getUint16(end+10,true),size=v.getUint32(end+12,true),start=v.getUint32(end+16,true);
 if(count>10000||start+size>end)throw Error('Invalid ZIP directory.');
 let pos=start;
 for(let i=0;i<count;i++){
  if(pos+46>start+size||v.getUint32(pos,true)!==0x02014b50)throw Error('Invalid ZIP directory entry.');
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),compressed=v.getUint32(pos+20,true),plain=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),el=v.getUint16(pos+30,true),cl=v.getUint16(pos+32,true),local=v.getUint32(pos+42,true);
  if(pos+46+nl+el+cl>start+size)throw Error('Invalid ZIP entry length.');
  const name=new TextDecoder().decode(u.subarray(pos+46,pos+46+nl));pos+=46+nl+el+cl;
  if(name!==target)continue;
  if(flags&1||plain>4*1024*1024||compressed>MAX_FILE||local+30>start||v.getUint32(local,true)!==0x04034b50)throw Error('Unsupported ZIP member.');
  const off=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);
  if(off+compressed>start)throw Error('Invalid ZIP data range.');
  const bytes=u.slice(off,off+compressed);
  if(method===0){if(bytes.length!==plain)throw Error('ZIP size mismatch.');return new TextDecoder().decode(bytes)}
  if(method!==8||typeof DecompressionStream==='undefined')throw Error('This browser cannot read compressed 3MF metadata.');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')),reader=stream.getReader();
  const chunks=[];let total=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>plain||total>4*1024*1024){await reader.cancel();throw Error('ZIP expansion limit exceeded.')}chunks.push(value)}}finally{reader.releaseLock()}
  if(total!==plain)throw Error('ZIP size mismatch.');
  return await new Blob(chunks).text();
 }
 return null;
}
export async function parse3mf(buffer){
 const xml=await readZipEntry(buffer,'Metadata/slice_info.config');
 if(!xml)throw Error('No supported sliced metadata. Export a sliced 3MF or G-code from your slicer.');
 const plates=parseSliceInfo(xml);
 if(!plates.length||plates.some(p=>p.seconds===null||!p.grams))throw Error('Incomplete sliced plate metadata; use actual slicer values manually.');
 return plates;
}
export function parseSTL(buffer){
 if(buffer.byteLength>MAX_FILE||buffer.byteLength<15)throw Error('Unsupported STL size.');
 const v=new DataView(buffer),triangles=[];
 const n=buffer.byteLength>=84?v.getUint32(80,true):0;
 if(n>0&&84+n*50===buffer.byteLength){
  if(n>MAX_MESH)throw Error('Mesh exceeds 60,000-triangle preview limit.');
  for(let i=0;i<n;i++){const p=84+i*50+12,t=[];for(let j=0;j<9;j++)t.push(v.getFloat32(p+j*4,true));triangles.push(t)}
 }else{
  const s=new TextDecoder().decode(buffer);
  if(!/^\s*solid\b/i.test(s))throw Error('Unsupported or corrupt STL.');
  let t=[];
  for(const m of s.matchAll(/vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/gi)){
   t.push(...m.slice(1).map(Number));
   if(t.length===9){triangles.push(t);t=[];if(triangles.length>MAX_MESH)throw Error('Mesh exceeds 60,000-triangle preview limit.')}
  }
  if(!triangles.length||t.length)throw Error('Invalid STL mesh.');
 }
 return meshStats(triangles);
}
export function meshStats(triangles){
 if(!triangles.length||triangles.length>MAX_MESH)throw Error('Invalid mesh size.');
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],edges=new Map();
 let volume=0;
 const p0=triangles[0].slice(0,3);
 for(const t of triangles){
  if(t.length!==9||t.some(x=>!Number.isFinite(x)||Math.abs(x)>1e7))throw Error('Invalid mesh coordinate.');
  const pts=[t.slice(0,3),t.slice(3,6),t.slice(6,9)];
  for(const p of pts)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])}
  const [a,b,c]=pts.map(p=>p.map((x,k)=>x-p0[k]));
  volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
  for(let k=0;k<3;k++){const s=pts[k].join(','),e=pts[(k+1)%3].join(','),key=s<e?s+'|'+e:e+'|'+s,old=edges.get(key)||[0,0];old[0]++;old[1]+=s<e?1:-1;edges.set(key,old)}
 }
 const closed=[...edges.values()].every(([n,d])=>n===2&&d===0);
 const dimensions=max.map((x,i)=>x-min[i]);
 return {dimensions,min,max,closed,volumeMm3:closed?Math.abs(volume):null,triangles:triangles.filter((_,i)=>i%Math.max(1,Math.ceil(triangles.length/2500))===0)};
}
export function estimatedMeshGrams(mesh,density,fraction,additional){
 if(mesh.volumeMm3===null)throw Error('Open or inconsistent mesh: use slicer material values instead.');
 requireNumber(density,'Density',.1,10);requireNumber(fraction,'Effective solid fraction',0,100);requireNumber(additional,'Additional material');
 return mesh.volumeMm3/1000*density*fraction/100+additional;
}
).test(a.used_g)||!finite(Number(a.used_g)))throw Error('Sliced plate lacks valid per-filament grams.');
   filaments.push(Number(a.used_g));if(filaments.length>60)throw Error('Too many filament entries.');
  }
  const seconds=fields.prediction===undefined?null:durationSeconds(fields.prediction);
  const grams=filaments.length?filaments:null;
  out.push({seconds,grams,metres:null,source:'3MF slice_info.config',plate:fields.index??String(out.length+1)});
 }
 return out;
}
/** Bounded ZIP reader: non-ZIP64, non-encrypted, stored or deflate only. Never writes files. */
export async function readZipEntry(buffer,target){
 const u=new Uint8Array(buffer),v=new DataView(buffer);
 if(u.length>MAX_FILE||u.length<22)throw Error('Unsupported 3MF archive size.');
 let end=-1;
 for(let p=u.length-22;p>=Math.max(0,u.length-65557);p--)if(v.getUint32(p,true)===0x06054b50&&p+22+v.getUint16(p+20,true)===u.length){end=p;break}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error('Unsupported or corrupt ZIP archive.');
 const count=v.getUint16(end+10,true),size=v.getUint32(end+12,true),start=v.getUint32(end+16,true);
 if(count>10000||start+size>end)throw Error('Invalid ZIP directory.');
 let pos=start;
 for(let i=0;i<count;i++){
  if(pos+46>start+size||v.getUint32(pos,true)!==0x02014b50)throw Error('Invalid ZIP directory entry.');
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),compressed=v.getUint32(pos+20,true),plain=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),el=v.getUint16(pos+30,true),cl=v.getUint16(pos+32,true),local=v.getUint32(pos+42,true);
  if(pos+46+nl+el+cl>start+size)throw Error('Invalid ZIP entry length.');
  const name=new TextDecoder().decode(u.subarray(pos+46,pos+46+nl));pos+=46+nl+el+cl;
  if(name!==target)continue;
  if(flags&1||plain>4*1024*1024||compressed>MAX_FILE||local+30>start||v.getUint32(local,true)!==0x04034b50)throw Error('Unsupported ZIP member.');
  const off=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);
  if(off+compressed>start)throw Error('Invalid ZIP data range.');
  const bytes=u.slice(off,off+compressed);
  if(method===0){if(bytes.length!==plain)throw Error('ZIP size mismatch.');return new TextDecoder().decode(bytes)}
  if(method!==8||typeof DecompressionStream==='undefined')throw Error('This browser cannot read compressed 3MF metadata.');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')),reader=stream.getReader();
  const chunks=[];let total=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>plain||total>4*1024*1024){await reader.cancel();throw Error('ZIP expansion limit exceeded.')}chunks.push(value)}}finally{reader.releaseLock()}
  if(total!==plain)throw Error('ZIP size mismatch.');
  return await new Blob(chunks).text();
 }
 return null;
}
export async function parse3mf(buffer){
 const xml=await readZipEntry(buffer,'Metadata/slice_info.config');
 if(!xml)throw Error('No supported sliced metadata. Export a sliced 3MF or G-code from your slicer.');
 const plates=parseSliceInfo(xml);
 if(!plates.length||plates.some(p=>p.seconds===null||!p.grams))throw Error('Incomplete sliced plate metadata; use actual slicer values manually.');
 return plates;
}
export function parseSTL(buffer){
 if(buffer.byteLength>MAX_FILE||buffer.byteLength<15)throw Error('Unsupported STL size.');
 const v=new DataView(buffer),triangles=[];
 const n=buffer.byteLength>=84?v.getUint32(80,true):0;
 if(n>0&&84+n*50===buffer.byteLength){
  if(n>MAX_MESH)throw Error('Mesh exceeds 60,000-triangle preview limit.');
  for(let i=0;i<n;i++){const p=84+i*50+12,t=[];for(let j=0;j<9;j++)t.push(v.getFloat32(p+j*4,true));triangles.push(t)}
 }else{
  const s=new TextDecoder().decode(buffer);
  if(!/^\s*solid\b/i.test(s))throw Error('Unsupported or corrupt STL.');
  const list=[...s.matchAll(/vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/gi)];
  if(!list.length||list.length%3||list.length/3>MAX_MESH)throw Error('Invalid or oversized STL mesh.');
  for(let i=0;i<list.length;i+=3)triangles.push(list.slice(i,i+3).flatMap(m=>m.slice(1).map(Number)));
 }
 return meshStats(triangles);
}
export function meshStats(triangles){
 if(!triangles.length||triangles.length>MAX_MESH)throw Error('Invalid mesh size.');
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],edges=new Map();
 let volume=0;
 const p0=triangles[0].slice(0,3);
 for(const t of triangles){
  if(t.length!==9||t.some(x=>!Number.isFinite(x)||Math.abs(x)>1e7))throw Error('Invalid mesh coordinate.');
  const pts=[t.slice(0,3),t.slice(3,6),t.slice(6,9)];
  for(const p of pts)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])}
  const [a,b,c]=pts.map(p=>p.map((x,k)=>x-p0[k]));
  volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
  for(let k=0;k<3;k++){const s=pts[k].join(','),e=pts[(k+1)%3].join(','),key=s<e?s+'|'+e:e+'|'+s,old=edges.get(key)||[0,0];old[0]++;old[1]+=s<e?1:-1;edges.set(key,old)}
 }
 const closed=[...edges.values()].every(([n,d])=>n===2&&d===0);
 const dimensions=max.map((x,i)=>x-min[i]);
 return {dimensions,min,max,closed,volumeMm3:closed?Math.abs(volume):null,triangles:triangles.filter((_,i)=>i%Math.max(1,Math.ceil(triangles.length/2500))===0)};
}
export function estimatedMeshGrams(mesh,density,fraction,additional){
 if(mesh.volumeMm3===null)throw Error('Open or inconsistent mesh: use slicer material values instead.');
 requireNumber(density,'Density',.1,10);requireNumber(fraction,'Effective solid fraction',0,100);requireNumber(additional,'Additional material');
 return mesh.volumeMm3/1000*density*fraction/100+additional;
}
