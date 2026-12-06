/** Test-only, hash-verified public fixtures. Cached only in the CI runner, never served to visitors. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {parseGcode,parse3mf,parseSTL} from '../src/lib/workbench-engine.mjs';
const fixtures={
 '988db64d595dce165413ef33a95676728100e1e0':['a765244dc9b12d8c2c9927596cf2a393bf67ff04','resources/test_data/test_vase.gcode'],
 '1cb892b74db0cf6dcc50b7b8e5ee2d5057dff724':['a765244dc9b12d8c2c9927596cf2a393bf67ff04','tests/data/test_stl/ASCII/20mmbox-LF.stl'],
 '105f1b46413506d6363b3256e337efd709134ff1':['e15c976d7e52247d0c8ddf7d017bd940fe56456a','tests/fixtures/reference.gcode.3mf'],
 'de816b97a7154e1b75f15413a0092aa47c5bc59d':['e15c976d7e52247d0c8ddf7d017bd940fe56456a','tests/fixtures/e2e_cura_p1s/reference.gcode.3mf']
};
const cache=process.env.FIXTURE_CACHE_DIR;
function verify(raw,sha,bytes){
 assert.equal(raw.length,bytes,'Pinned fixture length '+sha);
 assert.equal(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),sha,'Git blob content hash');
 return raw;
}
async function blob(repo,sha,bytes){
 const local=cache?path.join(cache,sha):null;
 if(local)try{const raw=verify(await readFile(local),sha,bytes);console.log('Verified cached fixture '+sha);return raw}catch{}
 const [rev,file]=fixtures[sha];
 const rawUrl='https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+file;
 const api='https://api.github.com/repos/'+repo+'/git/blobs/'+sha;
 const token=process.env.GITHUB_TOKEN;
 const methods=[{url:rawUrl,headers:{}},{url:api,headers:{Accept:'application/vnd.github.raw+json',...(token?{Authorization:'Bearer '+token}:{})}},{url:rawUrl,headers:{}}];
 const errors=[];
 for(const {url,headers} of methods){
  try{
   const r=await fetch(url,{headers:{'User-Agent':'PrintCostFixtureAudit',...headers},redirect:'error',signal:AbortSignal.timeout(30000)});
   if(!r.ok)throw Error('HTTP '+r.status);
   let raw=Buffer.from(await r.arrayBuffer());
   if(raw[0]===123){const obj=JSON.parse(raw.toString('utf8'));assert.equal(obj.encoding,'base64');raw=Buffer.from(obj.content,'base64')}
   verify(raw,sha,bytes);
   if(local){await mkdir(cache,{recursive:true});await writeFile(local,raw)}
   console.log('Verified pinned fixture '+sha+' via '+new URL(url).hostname);
   return raw;
  }catch(e){errors.push(new URL(url).hostname+' '+e.message)}
 }
 throw Error('Unable to retrieve exact pinned fixture '+sha+': '+errors.join('; '));
}
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const prusa=await blob('prusa3d/PrusaSlicer','988db64d595dce165413ef33a95676728100e1e0',109623);
const g=parseGcode(prusa.toString('utf8'));assert.equal(g.seconds,1047);assert.equal(g.grams.reduce((a,b)=>a+b,0),1.76);
console.log('PASS real upstream PrusaSlicer 2.9.0-alpha1 G-code: 1047 s, 1.76 g, '+prusa.length+' bytes');
const stl=await blob('prusa3d/PrusaSlicer','1cb892b74db0cf6dcc50b7b8e5ee2d5057dff724',3196);
const m=parseSTL(ab(stl));assert.deepEqual(m.dimensions,[20,20,20]);assert.equal(m.closed,true);assert.ok(Math.abs(m.volumeMm3-8000)<1e-6);
console.log('PASS upstream STL box: dimensions 20×20×20 mm; volume 8000 mm³');
const archive=await blob('estampo/bambox','105f1b46413506d6363b3256e337efd709134ff1',81431);
const plates=await parse3mf(ab(archive));assert.ok(plates.length&&plates.every(p=>p.seconds>0&&p.grams.length>0&&p.grams.every(g=>Number.isFinite(g)&&g>=0)));
console.log('PASS actual pinned public sliced reference 3MF '+archive.length+' bytes, plates '+JSON.stringify(plates.map(p=>({seconds:p.seconds,grams:p.grams}))));
const cura=await blob('estampo/bambox','de816b97a7154e1b75f15413a0092aa47c5bc59d',81332);
const curaPlates=await parse3mf(ab(cura));assert.ok(curaPlates.length&&curaPlates.every(p=>p.seconds>0&&p.grams.length));
console.log('PASS actual Cura/P1S reference gcode.3mf '+cura.length+' bytes, plates '+JSON.stringify(curaPlates.map(p=>({seconds:p.seconds,grams:p.grams}))));
