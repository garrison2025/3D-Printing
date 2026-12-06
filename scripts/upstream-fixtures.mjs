/** Test-only public fixtures, pinned by Git blob ID. No downloaded assets are published or used by visitors. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseGcode,parse3mf,parseSTL} from '../src/lib/workbench-engine.mjs';
async function blob(repo,sha,bytes){
 const url='https://api.github.com/repos/'+repo+'/git/blobs/'+sha;
 const r=await fetch(url,{headers:{Accept:'application/vnd.github.raw+json','User-Agent':'PrintCostFixtureAudit'},signal:AbortSignal.timeout(30000)});
 assert.equal(r.status,200,url);
 let raw=Buffer.from(await r.arrayBuffer());
 if(raw[0]===123){const obj=JSON.parse(raw.toString('utf8'));assert.equal(obj.encoding,'base64');raw=Buffer.from(obj.content,'base64')}
 assert.equal(raw.length,bytes,'Pinned fixture length '+repo);
 const actual=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
 assert.equal(actual,sha,'Git blob content hash '+repo);
 return raw;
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
