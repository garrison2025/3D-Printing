/** Fetch the genuine static workbook; retry only temporary transport failures.
 * Invalid successful responses are deliberately not replaced: the workbook parser must reject them.
 */
export async function loadWorkbook({fetcher=fetch,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),backup}={}){
 const url='/assets/3d-print-cost-calculator-template.xlsx';
 let failure;
 for(let i=0;i<3;i++){
  try{
   const response=await fetcher(url,{cache:i?'reload':'default',signal:AbortSignal.timeout(12000)});
   if(response.ok)return await response.arrayBuffer();
   if(![408,429,500,502,503,504].includes(response.status))throw Object.assign(Error('Workbook HTTP '+response.status),{permanent:true});
   failure=Error('Workbook HTTP '+response.status);
  }catch(e){if(e.permanent)throw e;failure=e}
  if(i<2)await delay(250*(i+1));
 }
 if(typeof backup==='function')return backup();
 throw failure||Error('Workbook unavailable');
}

/** Generated fallback and direct download always use the same hardened build bytes. */
export async function getTemplate(){
 const buffer=await loadWorkbook({backup:async()=>{
  const {default:encoded}=await import('./workbook-fallback.mjs');
  return Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer;
 }});
 const b=new Uint8Array(buffer);
 if(b.length<5000||b[0]!==80||b[1]!==75||b[2]!==3||b[3]!==4)throw Error('Invalid Excel workbook.');
 return buffer;
}
