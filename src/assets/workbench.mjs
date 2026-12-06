import {DEFAULT_RUN,quoteRun,quoteMixedOrder,parseGcode,parse3mf,parseSTL,estimatedMeshGrams,gramsFromLength,MAX_FILE} from './workbench-engine.mjs';
import {emptyLibrary,sealLibrary,openLibrary,putRecord} from './workbench-vault.mjs';
import {MATERIAL_EXAMPLES,PRINTER_EXAMPLES} from './workbench-catalog.mjs';
const $=id=>document.getElementById(id),root=$('wb');
const keys=Object.keys(DEFAULT_RUN).filter(k=>k!=='allocation');
const settingsKey='printcost.workbench.numeric.v1';
const printerKeys=['watts','machine','life','maintenance','energy','labor'];
let rows=[],imports=[],mesh=null,last=null,importGeneration=0;
let batchRows=[],batchLast=null;
function message(s){$('wb-status').textContent=s}
function field(label,type,val,options={}){
 const wrap=document.createElement('label');wrap.className='wb-field';const span=document.createElement('span');span.textContent=label;wrap.append(span);
 const input=document.createElement('input');input.type=type;input.value=String(val);if(type==='number'){input.min='0';input.step='any';}
 if(options.max)input.max=options.max;wrap.append(input);return [wrap,input];
}
function materialLine(name='',amount=0,waste=0,price=25){
 if(rows.length>=60)throw Error('Maximum 60 material lines.');
 const node=document.createElement('div');node.className='wb-material';
 const [nl,n]=field('Material label','text',name),[al,a]=field('Amount','number',amount),[wl,w]=field('Extra waste','number',waste),[pl,p]=field('Price per kg / L','number',price);
 n.maxLength=80;const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label','Remove material line');
 const row={node,n,a,w,p};rows.push(row);remove.addEventListener('click',()=>{if(rows.length===1){message('Keep at least one material line.');return}rows=rows.filter(r=>r!==row);node.remove();update()});
 node.append(nl,al,wl,pl,remove);$('wb-materials').append(node);
}
function replaceRows(items){if(!items.length||items.length>60)throw Error('Invalid material line count.');rows=[];$('wb-materials').replaceChildren();for(const r of items)materialLine(r.name,r.amount,r.waste,r.price)}
const collectRows=()=>rows.map(r=>({name:r.n.value.slice(0,80),amount:r.a.valueAsNumber,waste:r.w.valueAsNumber,price:r.p.valueAsNumber}));
function inputs(){const obj={};for(const k of keys){const el=$('wb-'+k);obj[k]=k==='actualPrice'&&el.value===''?null:el.valueAsNumber}obj.allocation=$('wb-allocation').value;return obj}
function money(x){return x===null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:$('wb-currency').value,minimumFractionDigits:2,maximumFractionDigits:2}).format(x)}
function set(id,s){$(id).textContent=s}
function dl(id,pairs){const list=$(id);list.replaceChildren();for(const [label,value] of pairs){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;list.append(dt,dd)}}
function update(){
 try{
  const x=inputs(),r=collectRows(),result=quoteRun(x,r);last={x,r,result};set('wb-error','');set('wb-production',money(result.production));set('wb-unit',money(result.unit));set('wb-profit',money(result.profit));
  dl('wb-breakdown',[['Material per run',money(result.material)],['Electricity per run',money(result.power)],['Machine + maintenance / run',money(result.wear)],['Active labor / run',money(result.labor)],['Expected cost per successful run',money(result.expectedRun)],['Expected runs',result.runCount.toFixed(2)],['Order expenses',money(result.expenses)],['Break-even unit price',money(result.breakEven)],['Order gross before tax',money(result.gross)],['Transaction fees',money(result.fee)],['Estimated net margin',result.margin===null?'—':result.margin.toFixed(2)+'%'],['Profit at actual entered price',money(result.actualProfit)],['Illustrative customer tax',money(result.tax)],['Total incl. entered tax',money(result.total)],['Complete-run units / day',result.capacity===null?'—':String(result.capacity)],['Estimated monthly profit',money(result.monthlyProfit)],['Simple equipment payback',result.payback===null?'—':result.payback.toFixed(1)+' months']]);
  const table=$('wb-tiers');table.replaceChildren();for(const quantity of [...new Set([1,5,10,25,x.quantity])].sort((a,b)=>a-b)){const q=quoteRun({...x,quantity},r),tr=document.createElement('tr');for(const v of [quantity,q.runCount.toFixed(2),money(q.unit),money(q.profit)]){const td=document.createElement('td');td.textContent=String(v);tr.append(td)}table.append(tr)}
  for(const id of ['wb-export','wb-print','wb-backup'])$(id).disabled=false;
 }catch(e){last=null;set('wb-error',e.message);for(const id of ['wb-production','wb-unit','wb-profit'])set(id,'—');$('wb-breakdown').replaceChildren();$('wb-tiers').replaceChildren();for(const id of ['wb-export','wb-print','wb-backup'])$(id).disabled=true}
 refreshBatch();
}
function changeProcess(){const resin=$('wb-process').value==='resin';set('wb-unit-hint',resin?'Amounts in mL; prices per litre. Enter cleaning, gloves and curing costs under production settings.':'Amounts in grams; prices per kg. Include purge, supports and waste only once.');$('wb-apply-files').disabled=resin||!imports.length||imports.some(x=>x.error||x.seconds===null||(!x.grams&&!x.metres));$('wb-use-mesh').disabled=resin||!mesh||!mesh.closed;$('wb-batch-import').disabled=$('wb-apply-files').disabled}
$('wb-process').addEventListener('change',()=>{replaceRows([{name:$('wb-process').value==='resin'?'Resin':'PLA',amount:100,waste:0,price:25}]);changeProcess();update();message('Process changed; example material replaced. Review all run settings.')});
root.addEventListener('input',e=>{if(e.target.closest('#wb-materials')||keys.some(k=>e.target.id==='wb-'+k)||['wb-currency','wb-allocation'].includes(e.target.id))update()});
root.addEventListener('change',e=>{if(['wb-currency','wb-allocation'].includes(e.target.id))update()});
$('wb-add').addEventListener('click',()=>{try{materialLine('Material '+(rows.length+1));update()}catch(e){message(e.message)}});
$('wb-files').addEventListener('change',async()=>{
 const generation=++importGeneration;imports=[];mesh=null;$('wb-mesh').hidden=true;$('wb-apply-files').disabled=true;$('wb-batch-import').disabled=true;$('wb-file-results').replaceChildren();
 const files=Array.from($('wb-files').files||[]);if(!files.length){set('wb-file-status','No files selected.');return}
 if(files.length>10||files.some(f=>f.size>MAX_FILE)||files.reduce((a,f)=>a+f.size,0)>128*1024*1024){set('wb-file-status','Limit: 10 files, 32 MiB per file and 128 MiB total.');return}
 set('wb-file-status','Reading files locally…');
 const add=(name,status)=>{const li=document.createElement('li');li.textContent=name+': '+status;$('wb-file-results').append(li)};
 try{
  for(const f of files){
   const name=f.name.slice(0,100);try{
    const lower=name.toLowerCase();let result;
    if(lower.endsWith('.stl')){const m=parseSTL(await f.arrayBuffer());if(generation!==importGeneration)return;mesh=m;add(name,'geometry only; '+m.dimensions.map(x=>x.toFixed(2)).join(' × ')+' mm');continue}
    else if(lower.endsWith('.3mf'))result=await parse3mf(await f.arrayBuffer());
    else if(/\.(gcode|gco|g)$/.test(lower))result=[parseGcode(await f.text())];
    else throw Error('Unsupported file type.');
    if(generation!==importGeneration)return;
    for(const p of result){const plate={...p,name:name+(p.plate?' / plate '+p.plate:'')};imports.push(plate);add(plate.name,(p.seconds===null?'time missing':(p.seconds/3600).toFixed(3)+' h')+' · '+(p.grams?p.grams.map(x=>x.toFixed(2)+' g').join(', '):p.metres?p.metres.join(', ')+' m (density assumption required)':'material missing')+' · '+p.source)}
   }catch(e){if(generation!==importGeneration)return;imports.push({error:true});add(name,e.message)}
  }
 }finally{if(generation===importGeneration){set('wb-file-status','Import complete. Review metadata and confirm before applying.');if(mesh){$('wb-mesh').hidden=false;renderMesh();set('wb-mesh-info','Bounding box '+mesh.dimensions.map(x=>x.toFixed(2)).join(' × ')+' mm. '+(mesh.closed?'Signed closed-mesh volume '+(mesh.volumeMm3/1000).toFixed(3)+' cm³ (not validated against self-intersections).':'Open or inconsistently oriented mesh; material estimate unavailable.'))}changeProcess()}}
});
$('wb-apply-files').addEventListener('click',()=>{
 try{
  const out=[];let seconds=0;
  for(const p of imports){if(p.error||p.seconds===null||(!p.grams&&!p.metres))throw Error('Resolve missing file metadata manually.');seconds+=p.seconds;
   const grams=p.grams??p.metres.map(m=>gramsFromLength(m,$('wb-diameter').valueAsNumber,$('wb-density').valueAsNumber));
   for(const [i,g] of grams.entries())out.push({name:p.name.slice(0,60)+' / material '+(i+1),amount:g,waste:0,price:25});
  }
  replaceRows(out);$('wb-hours').value=String(seconds/3600);update();message('Imported totals. Review price per material and set the total saleable items in this selected production run. Do not add already-included purge/support waste again.');
 }catch(e){message(e.message)}
});
function renderMesh(){
 if(!mesh)return;const canvas=$('wb-canvas'),ctx=canvas.getContext('2d');if(!ctx)return;
 const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#102d3d';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#68d5c9';ctx.lineWidth=.8;
 const center=mesh.min.map((n,i)=>(n+mesh.max[i])/2),rx=Number($('wb-rx').value)*Math.PI/180,ry=Number($('wb-ry').value)*Math.PI/180,scale=Math.min(w,h)*.37/Math.max(1e-9,...mesh.dimensions)*Number($('wb-zoom').value)/100;
 const project=(x,y,z)=>{x-=center[0];y-=center[1];z-=center[2];const yy=y*Math.cos(rx)-z*Math.sin(rx),zz=y*Math.sin(rx)+z*Math.cos(rx),xx=x*Math.cos(ry)+zz*Math.sin(ry);return [w/2+xx*scale,h/2-yy*scale]};
 ctx.beginPath();for(const t of mesh.triangles){const a=project(...t.slice(0,3)),b=project(...t.slice(3,6)),c=project(...t.slice(6,9));ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.closePath()}ctx.stroke();
}
for(const id of ['wb-rx','wb-ry','wb-zoom'])$(id).addEventListener('input',renderMesh);
$('wb-use-mesh').addEventListener('click',()=>{try{if(!mesh)throw Error('Import a closed STL first.');const g=estimatedMeshGrams(mesh,$('wb-density').valueAsNumber,$('wb-fraction').valueAsNumber,$('wb-extra').valueAsNumber);replaceRows([{name:'STL rough estimate',amount:g,waste:0,price:25}]);update();message('Geometry material estimate applied; enter actual slicer time and review assumptions.')}catch(e){message(e.message)}});
$('wb-profile').addEventListener('change',()=>{const presets={desktop:{watts:120,machine:400,life:4000},fast:{watts:250,machine:800,life:5000},resin:{watts:80,machine:350,life:3000}};for(const [k,v] of Object.entries(presets[$('wb-profile').value]||{}))$('wb-'+k).value=v;update();message('Illustrative editable machine values applied. Verify against your own printer.')});
$('wb-save').addEventListener('click',()=>{try{const x=inputs();quoteRun(x,collectRows());localStorage.setItem(settingsKey,JSON.stringify(Object.fromEntries(printerKeys.map(k=>[k,x[k]]))));message('Numeric printer settings saved locally.')}catch(e){message('Could not save: '+e.message)}});
$('wb-restore').addEventListener('click',()=>{try{const raw=localStorage.getItem(settingsKey);if(!raw)throw Error('No saved printer settings.');const p=JSON.parse(raw);const x={...inputs()};for(const k of printerKeys)if(typeof p[k]==='number')x[k]=p[k];quoteRun(x,collectRows());for(const k of printerKeys)$('wb-'+k).value=x[k];update();message('Saved printer settings restored.')}catch(e){message(e.message)}});
$('wb-clear').addEventListener('click',()=>{try{localStorage.removeItem(settingsKey);message('Saved numeric printer settings removed.')}catch(e){message('Could not clear settings.')}});
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type})),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('wb-export').addEventListener('click',()=>{if(!last)return;const {x,result}=last;const lines=[['Currency',$('wb-currency').value],['Quantity',x.quantity],...Object.entries(result)];download('printcost-workbench-quote.csv',lines.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv;charset=utf-8')});
$('wb-print').addEventListener('click',()=>{if(!last)return;prepareBranding();set('wb-print-date',new Date().toLocaleDateString());const {x,result:r}=last;dl('wb-print-values',[['Quantity',String(x.quantity)],['Unit price',money(r.unit)],['Shipping',money(x.shippingRevenue)],['Subtotal before tax',money(r.gross)],['Illustrative tax',money(r.tax)],['Total',money(r.total)]]);window.print()});
$('wb-backup').addEventListener('click',()=>{if(!last)return;download('printcost-workbench-settings.json',JSON.stringify({version:1,process:$('wb-process').value,currency:$('wb-currency').value,inputs:last.x,materials:last.r},null,2),'application/json')});
$('wb-restore-file').addEventListener('change',async()=>{try{const f=$('wb-restore-file').files[0];if(!f||f.size>256000)throw Error('Invalid settings file size.');const p=JSON.parse(await f.text());if(p.version!==1||!['fdm','resin'].includes(p.process)||!['USD','EUR','GBP','CAD','AUD','JPY'].includes(p.currency)||!Array.isArray(p.materials))throw Error('Unsupported settings format.');quoteRun(p.inputs,p.materials);for(const k of keys)if(k!=='actualPrice'&&typeof p.inputs[k]!=='number')throw Error('Incomplete settings.');for(const k of keys)$('wb-'+k).value=p.inputs[k]??'';$('wb-allocation').value=p.inputs.allocation;$('wb-process').value=p.process;$('wb-currency').value=p.currency;replaceRows(p.materials.map(r=>({...r,name:String(r.name??'').slice(0,80)})));changeProcess();update();message('Settings restored from local file.')}catch(e){message(e.message)}finally{$('wb-restore-file').value=''}});
function reset(){importGeneration++;imports=[];mesh=null;$('wb-files').value='';$('wb-mesh').hidden=true;$('wb-file-results').replaceChildren();set('wb-file-status','No files selected.');for(const k of keys)$('wb-'+k).value=DEFAULT_RUN[k]??'';$('wb-process').value='fdm';$('wb-allocation').value='full';$('wb-currency').value='USD';$('wb-profile').value='custom';replaceRows([{name:'PLA',amount:100,waste:0,price:25}]);changeProcess();update()}
$('wb-reset').addEventListener('click',()=>{reset();message('Example restored; saved printer settings are unchanged.')});
$('wb-theme').addEventListener('click',()=>{const dark=root.classList.toggle('wb-dark');$('wb-theme').setAttribute('aria-pressed',String(dark));set('wb-theme',dark?'Light workspace':'Dark workspace')});
reset();

const vaultKey='printcost.workbench.encrypted.v1';
let library=null,passphrase=null,vaultBusy=false,logoUrl=null;
const libStatus=s=>set('wb-library-status',s);
const category=()=>$('wb-record-kind').value;
function populate(id,list){const el=$(id);el.replaceChildren();for(const [i,r] of list.entries()){const op=document.createElement('option');op.value=String(i);op.textContent=r.name;el.append(op)}}
populate('wb-material-example',MATERIAL_EXAMPLES);populate('wb-printer-example',PRINTER_EXAMPLES);
$('wb-apply-material').addEventListener('click',()=>{try{
 const r=MATERIAL_EXAMPLES[Number($('wb-material-example').value)];
 if(r.process!==$('wb-process').value)throw Error('Select the corresponding printing process first.');
 materialLine(r.name,0,0,r.price);$('wb-density').value=r.density;update();message('Editable material example applied. Price and density are assumptions; check your material data sheet.');
}catch(e){message(e.message)}});
$('wb-apply-printer').addEventListener('click',()=>{const r=PRINTER_EXAMPLES[Number($('wb-printer-example').value)];if(r.process!==$('wb-process').value){message('Select the corresponding printing process first.');return}for(const k of ['watts','machine','life'])$('wb-'+k).value=r[k];update();message('Example machine settings applied; verify your measured power and costs.')});
function refreshLibrary(){const list=library?.[category()]||[];populate('wb-record-list',list);$('wb-library').hidden=!library}
function lock(){library=null;passphrase=null;$('wb-vault-password').value='';refreshLibrary();libStatus('Library locked.');}
async function operation(fn){if(vaultBusy)return;vaultBusy=true;try{await fn()}catch(e){libStatus(e.message)}finally{vaultBusy=false}}
function snapshot(){if(!last)throw Error('Fix calculation inputs before saving.');return {process:$('wb-process').value,currency:$('wb-currency').value,inputs:{...last.x},materials:last.r.map((r,i)=>({...r,name:'Material '+(i+1)}))}}
function restoreSnapshot(p){
 if(!p||!['fdm','resin'].includes(p.process)||!['USD','EUR','GBP','CAD','AUD','JPY'].includes(p.currency)||!p.inputs||!Array.isArray(p.materials))throw Error('Invalid project record.');
 for(const k of keys)if(k!=='actualPrice'&&typeof p.inputs[k]!=='number')throw Error('Incomplete project input.');
 quoteRun(p.inputs,p.materials);
 for(const k of keys)$('wb-'+k).value=p.inputs[k]??'';
 $('wb-process').value=p.process;$('wb-currency').value=p.currency;$('wb-allocation').value=p.inputs.allocation;
 replaceRows(p.materials.map((r,i)=>({...r,name:String(r.name??'Material '+(i+1)).slice(0,80)})));changeProcess();update();
}
async function persist(next){const encrypted=await sealLibrary(next,passphrase);localStorage.setItem(vaultKey,encrypted);library=next;refreshLibrary()}
$('wb-vault-unlock').addEventListener('click',()=>operation(async()=>{
 const pw=$('wb-vault-password').value;if(pw.length<12)throw Error('Enter at least 12 characters.');
 const saved=localStorage.getItem(vaultKey);const next=saved?await openLibrary(saved,pw):emptyLibrary();
 if(!saved)localStorage.setItem(vaultKey,await sealLibrary(next,pw));
 passphrase=pw;library=next;$('wb-vault-password').value='';refreshLibrary();libStatus('Encrypted library opened.');
}));
$('wb-vault-lock').addEventListener('click',()=>{if(!vaultBusy)lock()});
$('wb-record-kind').addEventListener('change',refreshLibrary);
$('wb-record-save').addEventListener('click',()=>operation(async()=>{
 if(!library)throw Error('Open the library first.');
 const p=snapshot(),kind=category(),name=$('wb-record-name').value.trim();
 const value=kind==='printers'?{process:p.process,settings:Object.fromEntries(printerKeys.map(k=>[k,p.inputs[k]]))}:kind==='materials'?{process:p.process,materials:p.materials}:p;
 if(library[kind].some(r=>r.name===name)&&!window.confirm('Replace the saved record with this name?'))return;
 await persist(putRecord(library,kind,name,value));libStatus('Encrypted record saved.');
}));
$('wb-record-open').addEventListener('click',()=>operation(async()=>{
 const kind=category(),r=library?.[kind]?.[Number($('wb-record-list').value)];if(!r)throw Error('Select a saved record.');
 const p=snapshot();if(kind==='projects')restoreSnapshot(r.value);
 else if(kind==='materials'){if(r.value.process!==p.process)throw Error('Select the saved material process first.');restoreSnapshot({...p,materials:r.value.materials})}
 else {if(r.value.process!==p.process)throw Error('Select the saved printer process first.');restoreSnapshot({...p,inputs:{...p.inputs,...r.value.settings}})}
 $('wb-record-name').value=r.name;libStatus('Saved record applied.');
}));
$('wb-record-remove').addEventListener('click',()=>operation(async()=>{
 const kind=category(),r=library?.[kind]?.[Number($('wb-record-list').value)];if(!r)throw Error('Select a saved record.');
 if(!window.confirm('Delete this saved record?'))return;
 const next=structuredClone(library);next[kind]=next[kind].filter(x=>x.name!==r.name);await persist(next);libStatus('Record deleted.');
}));
$('wb-vault-export').addEventListener('click',()=>operation(async()=>{if(!library)throw Error('Open the library first.');download('printcost-encrypted-library.json',await sealLibrary(library,passphrase),'application/json');libStatus('Encrypted backup exported.')}));
$('wb-vault-import').addEventListener('change',()=>operation(async()=>{
 const file=$('wb-vault-import').files[0],pw=$('wb-vault-password').value||passphrase;
 try{
 if(!file||file.size>1100000||!pw)throw Error('Enter the backup passphrase and select an encrypted JSON file.');
 const raw=await file.text(),next=await openLibrary(raw,pw);
 if(localStorage.getItem(vaultKey)&&!window.confirm('Replace your current encrypted library with this backup?'))return;
 localStorage.setItem(vaultKey,raw);library=next;passphrase=pw;$('wb-vault-password').value='';refreshLibrary();libStatus('Encrypted library restored.');
 }finally{$('wb-vault-import').value=''}
}));
window.addEventListener('pagehide',()=>{library=null;passphrase=null;$('wb-vault-password').value='';$('wb-library').hidden=true;$('wb-record-list').replaceChildren();$('wb-record-name').value=''});
function prepareBranding(){
 const business=$('wb-quote-business').value.trim(),customer=$('wb-quote-customer').value.trim(),number=$('wb-quote-number').value.trim(),valid=$('wb-quote-valid').value;
 set('wb-print-title',(business||'PrintCost Studio')+' · Customer estimate');
 set('wb-print-meta',[customer?'Customer reference: '+customer:'',number?'Quote: '+number:'',valid?'Valid until: '+valid:''].filter(Boolean).join(' | '));
 set('wb-print-notes',$('wb-quote-notes').value.trim());
}
$('wb-quote-logo').addEventListener('change',async()=>{
 const file=$('wb-quote-logo').files[0],img=$('wb-print-logo');
 if(logoUrl)URL.revokeObjectURL(logoUrl);logoUrl=null;img.hidden=true;img.removeAttribute('src');
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>1000000){message('Choose PNG, JPEG or WebP below 1 MB.');return}
 try{const bitmap=await createImageBitmap(file);if(bitmap.width>4096||bitmap.height>4096){bitmap.close();throw Error('Logo dimensions exceed 4096 px.')}bitmap.close();logoUrl=URL.createObjectURL(file);img.src=logoUrl;img.hidden=false;message('Logo ready for print.')}catch(e){message('Could not read logo: '+e.message)}
});
$('wb-quote-clear').addEventListener('click',()=>{for(const id of ['wb-quote-business','wb-quote-customer','wb-quote-number','wb-quote-valid','wb-quote-notes','wb-quote-logo'])$(id).value='';if(logoUrl)URL.revokeObjectURL(logoUrl);logoUrl=null;$('wb-print-logo').hidden=true;$('wb-print-logo').removeAttribute('src');prepareBranding();message('Session branding cleared.')});

function batchField(parent,label,type,value){const [wrap,el]=field(label,type,value);parent.append(wrap);return el}
function batchButton(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);parent.append(b);return b}
function addBatchJob(data={}){
 if(batchRows.length>=20)throw Error('Maximum 20 jobs.');
 const node=document.createElement('article');node.className='wb-batch-job';
 const fields=document.createElement('div');fields.className='wb-fields';node.append(fields);
 const name=batchField(fields,'Job label','text',data.name??'Job '+(batchRows.length+1));name.maxLength=80;
 const hours=batchField(fields,'Print hours per plate','number',data.hours??8),units=batchField(fields,'Saleable units per plate','number',data.units??1),quantity=batchField(fields,'Required quantity','number',data.quantity??1);
 const materials=document.createElement('div');node.append(materials);
 const row={node,name,hours,units,quantity,materials:[]};batchRows.push(row);
 function addMaterial(d={}){
  if(row.materials.length>=60){set('wb-batch-status','Maximum 60 material lines per job.');return}
  const div=document.createElement('div');div.className='wb-fields wb-batch-material';
  const amount=batchField(div,'Material grams per plate','number',d.amount??100),waste=batchField(div,'Extra waste grams','number',d.waste??0),price=batchField(div,'Price per kg','number',d.price??25);
  const item={amount,waste,price,node:div};row.materials.push(item);
  batchButton(div,'Remove material',()=>{if(row.materials.length===1)return;row.materials=row.materials.filter(x=>x!==item);div.remove();refreshBatch()});materials.append(div);
 }
 for(const d of data.materials??[{}])addMaterial(d);
 batchButton(node,'Add material to job',()=>{addMaterial({amount:0});refreshBatch()});
 batchButton(node,'Remove job',()=>{if(batchRows.length===1){set('wb-batch-status','Keep at least one job.');return}batchRows=batchRows.filter(x=>x!==row);node.remove();refreshBatch()});
 $('wb-batch-rows').append(node);
}
function refreshBatch(){
 if(!batchRows.length)return;
 const status=$('wb-batch-status');batchLast=null;
 try{
  if($('wb-process').value!=='fdm')throw Error('Mixed-order worksheet currently supports FDM. Switch to FDM to calculate.');
  const x=inputs(),jobs=batchRows.map(r=>({name:r.name.value.trim().slice(0,80)||'Job',hours:r.hours.valueAsNumber,units:r.units.valueAsNumber,quantity:r.quantity.valueAsNumber,materials:r.materials.map(m=>({amount:m.amount.valueAsNumber,waste:m.waste.valueAsNumber,price:m.price.valueAsNumber}))}));
  const result=quoteMixedOrder(x,jobs);batchLast={x,jobs,result};
  const table=$('wb-batch-results');table.replaceChildren();for(const line of result.lines){const tr=document.createElement('tr');for(const value of [jobs[line.index].name,line.runs.toFixed(2),money(line.production),money(line.unit),money(line.subtotal)]){const td=document.createElement('td');td.textContent=value;tr.append(td)}table.append(tr)}
  dl('wb-batch-summary',[['Total units',String(result.quantity)],['Sequential expected machine hours',result.hours.toFixed(2)],['Production cost',money(result.production)],['Order expenses',money(result.expenses)],['Item subtotal',money(result.itemSubtotal)],['Order gross before tax',money(result.gross)],['Transaction fees',money(result.fee)],['Estimated profit',money(result.profit)],['Estimated margin',result.margin===null?'—':result.margin.toFixed(2)+'%'],['Illustrative tax',money(result.tax)],['Customer total',money(result.total)]]);
  status.textContent='';
 }catch(e){$('wb-batch-results').replaceChildren();$('wb-batch-summary').replaceChildren();status.textContent=e.message}
 for(const id of ['wb-batch-export','wb-batch-print'])$(id).disabled=!batchLast;
}
function resetBatch(){batchRows=[];$('wb-batch-rows').replaceChildren();addBatchJob();refreshBatch()}
$('wb-batch').addEventListener('input',refreshBatch);
$('wb-batch-add').addEventListener('click',()=>{try{addBatchJob({materials:[{amount:0}]});refreshBatch()}catch(e){set('wb-batch-status',e.message)}});
$('wb-batch-reset').addEventListener('click',resetBatch);
$('wb-batch-import').addEventListener('click',()=>{
 try{
  if($('wb-process').value!=='fdm'||!imports.length||imports.length>20||imports.some(p=>p.error||p.seconds===null||(!p.grams&&!p.metres)))throw Error('Select 1–20 complete sliced plates first.');
  const data=imports.map(p=>({name:p.name.slice(0,80),hours:p.seconds/3600,units:1,quantity:1,materials:(p.grams??p.metres.map(m=>gramsFromLength(m,$('wb-diameter').valueAsNumber,$('wb-density').valueAsNumber))).map(amount=>({amount,waste:0,price:25}))}));
  batchRows=[];$('wb-batch-rows').replaceChildren();for(const j of data)addBatchJob(j);refreshBatch();
  set('wb-batch-status','Separate plates imported. Review quantities, saleable units and material prices before quoting.');
 }catch(e){set('wb-batch-status',e.message)}
});
function csvCell(value){let s=String(value??'');if(typeof value==='string'&&/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
$('wb-batch-export').addEventListener('click',()=>{if(!batchLast)return;const {jobs,result:r}=batchLast;const lines=[['Currency',$('wb-currency').value],['Job','Quantity','Runs','Production cost','Unit quote','Subtotal'],...r.lines.map(l=>[jobs[l.index].name,l.quantity,l.runs,l.production,l.unit,l.subtotal]),[],['Item subtotal',r.itemSubtotal],['Gross before tax',r.gross],['Customer total',r.total],['Estimated profit',r.profit]];download('printcost-mixed-order.csv',lines.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8')});
$('wb-batch-print').addEventListener('click',()=>{if(!batchLast)return;prepareBranding();set('wb-print-date',new Date().toLocaleDateString());const {jobs,x,result:r}=batchLast;dl('wb-print-values',[...r.lines.map(l=>[jobs[l.index].name,l.quantity+' × '+money(l.unit)+' = '+money(l.subtotal)]),['Item subtotal',money(r.itemSubtotal)],['Shipping',money(x.shippingRevenue)],['Subtotal before tax',money(r.gross)],['Illustrative tax',money(r.tax)],['Total',money(r.total)]]);window.print()});
resetBatch();
